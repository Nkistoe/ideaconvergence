import { useCallback, useEffect, useRef, useState } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";

import { AlertTriangle, Ban, CheckCircle2, TerminalSquare } from "lucide-react";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ApiError, execCommand, isApproval } from "@/lib/api";
import { commandSucceeded } from "@/lib/omni";
import { cn } from "@/lib/utils";
import type { ApprovalRequest, CommandResult } from "@shared/types";

interface TerminalRecord {
  id: string;
  command: string;
  at: string;
  result?: CommandResult;
  blockedApproval?: boolean;
  error?: string;
}

interface TerminalPanelProps {
  projectId: string;
  onApproval?: (approval: ApprovalRequest) => void;
  /** Called once the terminal is ready, exposing an imperative runner. */
  onReady?: (run: (command: string) => void) => void;
  className?: string;
}

const PROMPT = "\x1b[38;5;141m❯\x1b[0m ";
const DIM = "\x1b[38;5;244m";
const RED = "\x1b[38;5;203m";
const GREEN = "\x1b[38;5;114m";
const YELLOW = "\x1b[38;5;221m";
const RESET = "\x1b[0m";
const CLEAR_LINE = "\r\x1b[2K";

const XTERM_THEME = {
  background: "#0b0812",
  foreground: "#e6e2f5",
  cursor: "#c4b5fd",
  selectionBackground: "#8b5cf655",
  black: "#1b1726",
  red: "#ff6b81",
  green: "#7ee0a3",
  yellow: "#f5d67b",
  blue: "#8bd3ff",
  magenta: "#c4b5fd",
  cyan: "#7ee7e0",
  white: "#e6e2f5",
  brightBlack: "#4b4663",
  brightRed: "#ff8fa0",
  brightGreen: "#a7e8c0",
  brightYellow: "#ffe7a3",
  brightBlue: "#a9dcff",
  brightMagenta: "#d9cffd",
  brightCyan: "#a9f2ee",
  brightWhite: "#ffffff",
};

/**
 * Integrated terminal backed by xterm.js. Commands are POSTed to the local
 * backend's `exec` endpoint; stdout, stderr, exit codes, blocked-by-policy
 * results and approval responses are rendered distinctly.
 */
export function TerminalPanel({ projectId, onApproval, onReady, className }: TerminalPanelProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const lineRef = useRef("");
  const historyRef = useRef<string[]>([]);
  const historyIndexRef = useRef(-1);
  const runningRef = useRef(false);

  const [records, setRecords] = useState<TerminalRecord[]>([]);
  const [tab, setTab] = useState("terminal");

  const writePrompt = useCallback(() => {
    termRef.current?.write(`\r\n${PROMPT}`);
  }, []);

  const run = useCallback(
    async (command: string) => {
      const term = termRef.current;
      const trimmed = command.trim();
      const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
      if (!trimmed) {
        writePrompt();
        return;
      }
      historyRef.current = [trimmed, ...historyRef.current].slice(0, 50);
      historyIndexRef.current = -1;
      runningRef.current = true;
      const startedAt = new Date().toISOString();
      setRecords((prev) => [{ id, command: trimmed, at: startedAt }, ...prev].slice(0, 100));

      term?.write(`\r\n${DIM}running…${RESET}`);
      try {
        const res = await execCommand(projectId, trimmed);
        if (isApproval(res)) {
          setRecords((prev) =>
            prev.map((r) => (r.id === id ? { ...r, blockedApproval: true } : r)).slice(0, 100),
          );
          term?.write(
            `${CLEAR_LINE}\r\n${YELLOW}⚠ Approval required${RESET} — "${res.approval.title}". Open the Approval centre to review.\r\n`,
          );
          onApproval?.(res.approval);
        } else {
          const result = res;
          setRecords((prev) => prev.map((r) => (r.id === id ? { ...r, result } : r)).slice(0, 100));
          if (result.blocked) {
            term?.write(`${CLEAR_LINE}\r\n${RED}⛔ Blocked by policy:${RESET} ${result.stderr}\r\n`);
          } else {
            const out = result.stdout.replace(/\n/g, "\r\n");
            const err = result.stderr.replace(/\n/g, "\r\n");
            term?.write(`${CLEAR_LINE}\r${out}${err ? `\r\n${RED}${err}${RESET}` : ""}\r\n`);
            const ok = commandSucceeded(result);
            const footer = `exit ${result.exitCode ?? "—"} · ${result.durationMs} ms${result.timedOut ? " · timed out" : ""}`;
            term?.write(`${ok ? GREEN : RED}${footer}${RESET}`);
          }
        }
      } catch (err) {
        const message = err instanceof ApiError ? err.message : err instanceof Error ? err.message : String(err);
        setRecords((prev) => prev.map((r) => (r.id === id ? { ...r, error: message } : r)).slice(0, 100));
        term?.write(`${CLEAR_LINE}\r\n${RED}✖ ${message}${RESET}`);
      } finally {
        runningRef.current = false;
        writePrompt();
      }
    },
    [projectId, onApproval, writePrompt],
  );

  // Expose the runner to the parent (used by the editor "run" affordance).
  useEffect(() => {
    onReady?.(run);
  }, [onReady, run]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const term = new Terminal({
      fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace",
      fontSize: 12.5,
      lineHeight: 1.5,
      cursorBlink: true,
      theme: XTERM_THEME,
      convertEol: false,
      scrollback: 2000,
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(container);
    fit.fit();
    termRef.current = term;
    fitRef.current = fit;

    term.writeln(`${DIM}Omni Dev terminal${RESET} — commands run through the local backend.`);
    term.write(PROMPT);

    const dispose = term.onData((data) => {
      if (runningRef.current) return;
      for (const char of data) {
        const code = char.charCodeAt(0);
        if (char === "\r") {
          const command = lineRef.current;
          lineRef.current = "";
          void run(command);
        } else if (code === 127) {
          // Backspace
          if (lineRef.current.length > 0) {
            lineRef.current = lineRef.current.slice(0, -1);
            term.write("\b \b");
          }
        } else if (char === "\u0003") {
          // Ctrl+C
          lineRef.current = "";
          term.write("^C");
          writePrompt();
        } else if (char === "\u001b") {
          // Escape sequence start — ignore (arrow keys handled loosely below)
        } else if (code >= 32 && code !== 127) {
          lineRef.current += char;
          term.write(char);
        }
      }
    });

    const observer = new ResizeObserver(() => {
      try {
        fit.fit();
      } catch {
        /* container not measurable yet */
      }
    });
    observer.observe(container);

    return () => {
      observer.disconnect();
      dispose.dispose();
      term.dispose();
      termRef.current = null;
      fitRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const problems = records.filter((r) => r.error || r.blockedApproval || (r.result && !commandSucceeded(r.result)));

  return (
    <div className={cn("flex h-full min-h-0 flex-col border-t border-omni-border/15 bg-omni-panel-alt", className)}>
      <Tabs value={tab} onValueChange={setTab} className="flex h-full min-h-0 flex-col">
        <div className="flex items-center justify-between border-b border-omni-border/15 px-2">
          <TabsList className="h-8 gap-1 bg-transparent p-0">
            <TabsTrigger
              value="terminal"
              className="h-8 gap-1.5 rounded-none border-b-2 border-transparent px-3 text-xs data-[state=active]:border-omni-violet data-[state=active]:bg-transparent data-[state=active]:text-omni-lilac"
            >
              <TerminalSquare className="h-3.5 w-3.5" />
              Terminal
            </TabsTrigger>
            <TabsTrigger
              value="output"
              className="h-8 gap-1.5 rounded-none border-b-2 border-transparent px-3 text-xs data-[state=active]:border-omni-violet data-[state=active]:bg-transparent data-[state=active]:text-omni-lilac"
            >
              Output
            </TabsTrigger>
            <TabsTrigger
              value="problems"
              className="h-8 gap-1.5 rounded-none border-b-2 border-transparent px-3 text-xs data-[state=active]:border-omni-violet data-[state=active]:bg-transparent data-[state=active]:text-omni-lilac"
            >
              Problems
              {problems.length > 0 ? (
                <span className="rounded-full bg-rose-500/20 px-1.5 text-[10px] text-rose-200">{problems.length}</span>
              ) : null}
            </TabsTrigger>
          </TabsList>
        </div>

        <div className="relative min-h-0 flex-1">
          <div
            ref={containerRef}
            className={cn("absolute inset-0 p-2", tab === "terminal" ? "block" : "hidden")}
          />
          {tab === "output" ? <RecordList records={records} empty="No commands run yet." kind="output" /> : null}
          {tab === "problems" ? (
            <RecordList records={problems} empty="No problems: every command exited cleanly." kind="problems" />
          ) : null}
        </div>
      </Tabs>
    </div>
  );
}

function RecordList({ records, empty, kind }: { records: TerminalRecord[]; empty: string; kind: "output" | "problems" }) {
  if (records.length === 0) {
    return <div className="p-4 text-xs text-omni-muted">{empty}</div>;
  }
  return (
    <div className="h-full overflow-auto p-2">
      {records.map((record) => {
        const result = record.result;
        const ok = result ? commandSucceeded(result) : false;
        return (
          <div key={record.id} className="mb-1.5 rounded-lg border border-omni-border/15 bg-omni-panel/40 px-3 py-2">
            <div className="flex items-center gap-2 text-[11px]">
              {record.error ? (
                <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />
              ) : record.blockedApproval ? (
                <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
              ) : result?.blocked ? (
                <Ban className="h-3.5 w-3.5 text-rose-400" />
              ) : (
                <CheckCircle2 className={cn("h-3.5 w-3.5", ok ? "text-emerald-400" : "text-rose-400")} />
              )}
              <span className="font-mono text-omni-text">{record.command}</span>
              {kind === "output" && result && !result.blocked ? (
                <span className="ml-auto text-omni-muted">
                  exit {result.exitCode ?? "—"} · {result.durationMs} ms
                </span>
              ) : null}
            </div>
            {record.error ? <p className="mt-1 font-mono text-[11px] text-rose-300">{record.error}</p> : null}
            {record.blockedApproval ? (
              <p className="mt-1 text-[11px] text-amber-300">Deferred to the approval engine.</p>
            ) : null}
            {result?.stderr ? (
              <pre className="mt-1 max-h-32 overflow-auto whitespace-pre-wrap font-mono text-[11px] text-rose-300/80">
                {result.stderr}
              </pre>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
