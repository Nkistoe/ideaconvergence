//
//  OmniDevApp.swift
//  Omni Dev — native macOS launcher
//
//  ┌───────────────────────────────────────────────────────────────────────┐
//  │  NOT COMPILED. NOT TESTED.                                            │
//  │  This file has never been built or run. The repository was developed  │
//  │  on Linux, where no macOS toolchain (Xcode, swiftc, codesign,         │
//  │  productbuild) exists. Every claim below about macOS behaviour is a   │
//  │  code-review statement, not a test result. See                       │
//  │  docs/COMPATIBILITY_MATRIX.md and packaging/macos/README.md.          │
//  └───────────────────────────────────────────────────────────────────────┘
//
//  Design constraints (macOS 10.13 "High Sierra" is the minimum target):
//    * AppKit only — NO SwiftUI anywhere (SwiftUI requires 10.15+).
//    * No `@main`, no async/await, no concurrency features newer than 10.13.
//    * Only APIs available on 10.13: NSApplication, NSWindow, WKWebView,
//      Process (the throwing `run()` / `executableURL` are 10.13+), NSMenu,
//      URLSession, and the Security framework.
//
//  The launcher: builds the menu bar by hand, opens a WKWebView window, starts
//  the bundled single-file backend (`omni-dev-server.mjs`) with a bundled or
//  system Node runtime, waits for `GET /api/health` to answer, then loads the
//  app. On quit it terminates the backend.
//

import Cocoa
import WebKit
import Security

// MARK: - Constants

private let kBackendHost = "127.0.0.1"
private let kBackendPort = 4317
private let kHealthURL = URL(string: "http://127.0.0.1:4317/api/health")!
private let kAppURL = URL(string: "http://127.0.0.1:4317")!
private let kMaxStartupAttempts = 60
private let kStartupPollInterval: TimeInterval = 0.25
private let kMinWindowSize = NSSize(width: 1280, height: 800)

// MARK: - Keychain helper

/// Native Keychain access for provider credentials.
///
/// On macOS the backend detects `darwin` and shells out to the `security`
/// command-line tool (see server/src/security/secrets.ts). This enum is the
/// API-ready wrapper that lets the project move from shelling out to direct
/// Keychain access: `store`/`read`/`delete` mirror what a future native
/// credential path needs, using `kSecClassGenericPassword` and
/// `kSecAttrAccessibleAfterFirstUnlock` so secrets are readable after the user
/// logs in (and by background work) without being tied to the device lock state.
enum OmniKeychain {
    /// Insert or replace the secret for `service`/`account`. Idempotent.
    @discardableResult
    static func store(service: String, account: String, secret: String) throws -> Bool {
        guard let data = secret.data(using: .utf8) else { return false }

        let baseQuery: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
        ]

        // Delete any prior item so SecItemAdd below cannot fail with a
        // duplicate-item error.
        SecItemDelete(baseQuery as CFDictionary)

        var attributes = baseQuery
        attributes[kSecValueData as String] = data
        attributes[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock

        let status = SecItemAdd(attributes as CFDictionary, nil)
        if status == errSecSuccess { return true }

        throw NSError(
            domain: NSOSStatusErrorDomain,
            code: Int(status),
            userInfo: [NSLocalizedDescriptionKey: "Keychain store failed (OSStatus \(status))"]
        )
    }

    /// Read the secret for `service`/`account`, or `nil` when absent.
    static func read(service: String, account: String) -> String? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne,
        ]

        var result: AnyObject?
        let status = SecItemCopyMatching(query as CFDictionary, &result)
        guard status == errSecSuccess,
              let data = result as? Data,
              let secret = String(data: data, encoding: .utf8) else {
            return nil
        }
        return secret
    }

    /// Remove the secret for `service`/`account`.
    @discardableResult
    static func delete(service: String, account: String) -> Bool {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
        ]
        let status = SecItemDelete(query as CFDictionary)
        return status == errSecSuccess || status == errSecItemNotFound
    }
}

// MARK: - App delegate

final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate {

    private var window: NSWindow!
    private var webView: WKWebView!
    private var backendProcess: Process?
    private var backendLogHandle: FileHandle?
    private var startupAttempt = 0

    /// ~/Library/Application Support/Omni Dev
    private let appSupportDirectory: URL = {
        let fm = FileManager.default
        let base = fm.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? URL(fileURLWithPath: NSHomeDirectory()).appendingPathComponent("Library/Application Support")
        return base.appendingPathComponent("Omni Dev", isDirectory: true)
    }()

    /// ~/OmniDevProjects
    private let projectsDirectory = URL(fileURLWithPath: NSHomeDirectory())
        .appendingPathComponent("OmniDevProjects", isDirectory: true)

    private var backendLogURL: URL {
        return appSupportDirectory.appendingPathComponent("backend.log", isDirectory: false)
    }

    // MARK: Lifecycle

    func applicationDidFinishLaunching(_ notification: Notification) {
        buildMainMenu()
        createWindow()
        showSplash()
        startBackend()
        startHealthPolling()
    }

    func applicationWillTerminate(_ notification: Notification) {
        stopBackend()
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        return true
    }

    // MARK: Menu bar

    private func buildMainMenu() {
        let mainMenu = NSMenu()

        // App menu ------------------------------------------------------
        let appMenuItem = NSMenuItem()
        mainMenu.addItem(appMenuItem)
        let appMenu = NSMenu(title: "Omni Dev")

        let aboutItem = NSMenuItem(
            title: "About Omni Dev",
            action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)),
            keyEquivalent: "")
        aboutItem.target = nil
        appMenu.addItem(aboutItem)
        appMenu.addItem(NSMenuItem.separator())

        let hideItem = NSMenuItem(title: "Hide Omni Dev", action: Selector(("hide:")), keyEquivalent: "h")
        hideItem.target = nil
        appMenu.addItem(hideItem)
        appMenu.addItem(NSMenuItem.separator())

        let quitItem = NSMenuItem(
            title: "Quit Omni Dev",
            action: #selector(NSApplication.terminate(_:)),
            keyEquivalent: "q")
        quitItem.target = nil
        appMenu.addItem(quitItem)
        appMenuItem.submenu = appMenu

        // Edit menu -----------------------------------------------------
        let editMenuItem = NSMenuItem()
        mainMenu.addItem(editMenuItem)
        let editMenu = NSMenu(title: "Edit")
        editMenu.addItem(NSMenuItem(title: "Undo", action: Selector(("undo:")), keyEquivalent: "z"))
        editMenu.addItem(NSMenuItem(title: "Redo", action: Selector(("redo:")), keyEquivalent: "Z"))
        editMenu.addItem(NSMenuItem.separator())
        editMenu.addItem(NSMenuItem(title: "Cut", action: Selector(("cut:")), keyEquivalent: "x"))
        editMenu.addItem(NSMenuItem(title: "Copy", action: Selector(("copy:")), keyEquivalent: "c"))
        editMenu.addItem(NSMenuItem(title: "Paste", action: Selector(("paste:")), keyEquivalent: "v"))
        editMenu.addItem(NSMenuItem(title: "Select All", action: Selector(("selectAll:")), keyEquivalent: "a"))
        editMenuItem.submenu = editMenu

        // View menu -----------------------------------------------------
        let viewMenuItem = NSMenuItem()
        mainMenu.addItem(viewMenuItem)
        let viewMenu = NSMenu(title: "View")
        let reloadItem = NSMenuItem(title: "Reload", action: #selector(reloadWebView(_:)), keyEquivalent: "r")
        reloadItem.target = self
        viewMenu.addItem(reloadItem)
        viewMenuItem.submenu = viewMenu

        // Window menu ---------------------------------------------------
        let windowMenuItem = NSMenuItem()
        mainMenu.addItem(windowMenuItem)
        let windowMenu = NSMenu(title: "Window")
        windowMenu.addItem(NSMenuItem(title: "Minimize", action: Selector(("performMiniaturize:")), keyEquivalent: "m"))
        windowMenu.addItem(NSMenuItem(title: "Zoom", action: Selector(("performZoom:")), keyEquivalent: ""))
        windowMenu.addItem(NSMenuItem.separator())
        windowMenu.addItem(NSMenuItem(title: "Bring All to Front", action: Selector(("arrangeInFront:")), keyEquivalent: ""))
        windowMenuItem.submenu = windowMenu

        NSApp.mainMenu = mainMenu
        NSApp.windowsMenu = windowMenu
    }

    @objc private func reloadWebView(_ sender: Any?) {
        webView.reload()
    }

    // MARK: Window

    private func createWindow() {
        let rect = NSRect(x: 0, y: 0, width: kMinWindowSize.width, height: kMinWindowSize.height)
        let styleMask: NSWindow.StyleMask = [.titled, .closable, .miniaturizable, .resizable]
        let window = NSWindow(contentRect: rect, styleMask: styleMask, backing: .buffered, defer: false)
        window.title = "Omni Dev"
        window.minSize = kMinWindowSize
        window.setFrameAutosaveName("OmniDevMainWindow")

        let configuration = WKWebViewConfiguration()
        let webView = WKWebView(frame: window.contentView?.bounds ?? rect, configuration: configuration)
        webView.autoresizingMask = [.width, .height]
        webView.navigationDelegate = self
        window.contentView?.addSubview(webView)

        self.window = window
        self.webView = webView

        window.center()
        window.makeKeyAndOrderFront(nil)
    }

    // MARK: Splash / error pages

    private func showSplash() {
        let html = """
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="utf-8">
            <style>
              html, body { height: 100%; margin: 0; }
              body {
                display: flex; flex-direction: column; align-items: center;
                justify-content: center; gap: 14px;
                background: #0b0e14; color: #e6e9f0;
                font-family: -apple-system, Helvetica, Arial, sans-serif;
              }
              .wordmark { font-size: 40px; font-weight: 700; letter-spacing: 2px; }
              .sub { font-size: 14px; color: #8b93a7; }
              .dot { animation: pulse 1.2s ease-in-out infinite; }
              @keyframes pulse { 0%,100% { opacity: .25 } 50% { opacity: 1 } }
            </style>
          </head>
          <body>
            <div class="wordmark">OMNI<span class="dot">•</span>DEV</div>
            <div class="sub">Starting local workspace…</div>
          </body>
        </html>
        """
        webView.loadHTMLString(html, baseURL: nil)
    }

    private func showErrorPage(title: String, detail: String) {
        let logPath = backendLogURL.path
        let html = """
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="utf-8">
            <style>
              html, body { height: 100%; margin: 0; }
              body {
                display: flex; flex-direction: column; align-items: center;
                justify-content: center; gap: 12px; text-align: center; padding: 40px;
                background: #0b0e14; color: #e6e9f0;
                font-family: -apple-system, Helvetica, Arial, sans-serif;
              }
              h1 { font-size: 22px; color: #ff6b6b; }
              p { max-width: 640px; color: #b6bdcf; }
              code { background: #171b26; padding: 2px 6px; border-radius: 4px; color: #ffd479; }
            </style>
          </head>
          <body>
            <h1>\(title)</h1>
            <p>\(detail)</p>
            <p>The backend log may explain what happened:<br><code>\(logPath)</code></p>
          </body>
        </html>
        """
        webView.loadHTMLString(html, baseURL: nil)
    }

    // MARK: Backend process

    private func startBackend() {
        let fm = FileManager.default

        try? fm.createDirectory(at: appSupportDirectory, withIntermediateDirectories: true, attributes: nil)
        try? fm.createDirectory(at: projectsDirectory, withIntermediateDirectories: true, attributes: nil)

        guard let resourceURL = Bundle.main.resourceURL else {
            showErrorPage(title: "Bundle is broken", detail: "Could not locate the app's Resources directory.")
            return
        }

        let backendScript = resourceURL.appendingPathComponent("backend/omni-dev-server.mjs")
        guard fm.fileExists(atPath: backendScript.path) else {
            showErrorPage(
                title: "Backend is missing",
                detail: "Expected the bundled backend at \(backendScript.path), but it is not present.")
            return
        }

        guard let runtime = resolveNodeRuntime(resourceURL: resourceURL) else {
            showErrorPage(
                title: "No Node runtime found",
                detail: "Omni Dev could not find a Node.js runtime (bundled, /usr/local, Homebrew, or on PATH).")
            return
        }

        let task = Process()
        task.executableURL = URL(fileURLWithPath: runtime.executable)
        task.arguments = runtime.prefixArguments + [backendScript.path]
        task.currentDirectoryURL = appSupportDirectory

        var environment = ProcessInfo.processInfo.environment
        environment["OMNI_DEV_PORT"] = String(kBackendPort)
        environment["OMNI_DEV_HOME"] = appSupportDirectory.path
        environment["OMNI_DEV_WORKSPACE"] = projectsDirectory.path
        task.environment = environment

        // Capture stdout + stderr into a rolling log file for diagnosis.
        if !fm.fileExists(atPath: backendLogURL.path) {
            fm.createFile(atPath: backendLogURL.path, contents: nil, attributes: nil)
        }
        if let handle = try? FileHandle(forWritingTo: backendLogURL) {
            handle.seekToEndOfFile()
            backendLogHandle = handle
            task.standardOutput = handle
            task.standardError = handle
        }

        task.terminationHandler = { [weak self] proc in
            DispatchQueue.main.async {
                guard let self = self else { return }
                // A backend that dies before we ever loaded the UI is fatal.
                if proc.terminationStatus != 0, self.startupAttempt < kMaxStartupAttempts {
                    self.showErrorPage(
                        title: "The local backend exited",
                        detail: "omni-dev-server.mjs terminated with status \(proc.terminationStatus).")
                }
            }
        }

        do {
            try task.run()
            backendProcess = task
        } catch {
            showErrorPage(
                title: "Could not start the backend",
                detail: "Launching \(runtime.executable) failed: \(error.localizedDescription)")
        }
    }

    private func stopBackend() {
        guard let process = backendProcess, process.isRunning else {
            try? backendLogHandle?.close()
            return
        }
        process.terminate()
        // Give it a moment to shut down cleanly, then force it.
        let deadline = Date().addingTimeInterval(2.0)
        while process.isRunning && Date() < deadline {
            usleep(100_000) // 100 ms
        }
        if process.isRunning {
            kill(process.processIdentifier, SIGKILL)
        }
        try? backendLogHandle?.close()
    }

    /// Prefer the bundled runtime, then common system locations, then PATH.
    /// Returns the executable plus any argument prefix needed to launch it.
    private func resolveNodeRuntime(resourceURL: URL) -> (executable: String, prefixArguments: [String])? {
        let fm = FileManager.default
        let candidates = [
            resourceURL.appendingPathComponent("runtime/bin/node").path,
            "/usr/local/bin/node",
            "/opt/homebrew/bin/node",
        ]
        for candidate in candidates where fm.isExecutableFile(atPath: candidate) {
            return (candidate, [])
        }
        // Fall back to `node` resolved through PATH via /usr/bin/env.
        if fm.isExecutableFile(atPath: "/usr/bin/env") {
            return ("/usr/bin/env", ["node"])
        }
        return nil
    }

    // MARK: Health polling

    private func startHealthPolling() {
        startupAttempt += 1

        var request = URLRequest(url: kHealthURL)
        request.cachePolicy = .reloadIgnoringLocalCacheData
        request.timeoutInterval = 1.0

        let dataTask = URLSession.shared.dataTask(with: request) { [weak self] data, response, _ in
            guard let self = self else { return }
            DispatchQueue.main.async {
                let ok = (response as? HTTPURLResponse)?.statusCode == 200 && data != nil
                if ok {
                    self.loadApplication()
                    return
                }
                if self.startupAttempt >= kMaxStartupAttempts {
                    self.showErrorPage(
                        title: "The backend did not start in time",
                        detail: "No healthy response from \(kHealthURL.absoluteString) after "
                            + "\(kMaxStartupAttempts) attempts.")
                    return
                }
                DispatchQueue.main.asyncAfter(deadline: .now() + kStartupPollInterval) {
                    self.startHealthPolling()
                }
            }
        }
        dataTask.resume()
    }

    private func loadApplication() {
        webView.load(URLRequest(url: kAppURL))
    }
}

// MARK: - Entry point
//
// Deliberately not `@main`: this is a hand-written AppKit bootstrap compatible
// with macOS 10.13. This single file is compiled with swiftc as the main file,
// so top-level statements are permitted.

let application = NSApplication.shared
let delegate = AppDelegate()
application.delegate = delegate
application.setActivationPolicy(.regular)
application.activate(ignoringOtherApps: true)
application.run()
