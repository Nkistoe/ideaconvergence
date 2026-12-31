import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { configPaths, ensureDirectories, isMacOS } from "../config.ts";
import type { ProviderId } from "@shared/types";

/**
 * Credential storage.
 *
 * On macOS we prefer the system Keychain (`security` CLI) so secrets never sit
 * in a plain file. On other platforms — where the app is used for development
 * against the same local backend — we fall back to a `0600` file inside the
 * Omni Dev home directory.
 *
 * Secrets are never returned over the API; only `mask()` output is sent.
 */

const KEYCHAIN_SERVICE = "omni-dev";

export interface CredentialRecord {
  apiKey?: string;
  baseUrl?: string;
  defaultModel?: string;
  /** Extra vendor-specific fields, e.g. Manus workspace ids. */
  extra?: Record<string, string>;
}

type Store = Record<string, CredentialRecord>;

let cache: Store | null = null;

function filePath(): string {
  return configPaths().secrets;
}

function readFileStore(): Store {
  try {
    const raw = fs.readFileSync(filePath(), "utf8");
    return JSON.parse(raw) as Store;
  } catch {
    return {};
  }
}

function writeFileStore(store: Store): void {
  ensureDirectories();
  const p = filePath();
  fs.writeFileSync(p, JSON.stringify(store, null, 2), { mode: 0o600 });
  try {
    fs.chmodSync(p, 0o600);
  } catch {
    /* best effort on filesystems without POSIX modes */
  }
  cache = store;
}

export function keychainAvailable(): boolean {
  if (!isMacOS()) return false;
  try {
    execFileSync("security", ["-h"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

function keychainAccount(providerId: ProviderId): string {
  return `provider.${providerId}`;
}

function keychainRead(providerId: ProviderId): CredentialRecord | null {
  if (!keychainAvailable()) return null;
  try {
    const out = execFileSync(
      "security",
      ["find-generic-password", "-s", KEYCHAIN_SERVICE, "-a", keychainAccount(providerId), "-w"],
      { encoding: "utf8" },
    );
    return JSON.parse(out.trim()) as CredentialRecord;
  } catch {
    return null;
  }
}

function keychainWrite(providerId: ProviderId, record: CredentialRecord): boolean {
  if (!keychainAvailable()) return false;
  try {
    execFileSync(
      "security",
      [
        "add-generic-password",
        "-U",
        "-s",
        KEYCHAIN_SERVICE,
        "-a",
        keychainAccount(providerId),
        "-w",
        JSON.stringify(record),
      ],
      { stdio: "ignore" },
    );
    return true;
  } catch {
    return false;
  }
}

function keychainDelete(providerId: ProviderId): void {
  if (!keychainAvailable()) return;
  try {
    execFileSync(
      "security",
      ["delete-generic-password", "-s", KEYCHAIN_SERVICE, "-a", keychainAccount(providerId)],
      { stdio: "ignore" },
    );
  } catch {
    /* already absent */
  }
}

function all(): Store {
  if (cache) return cache;
  cache = readFileStore();
  return cache;
}

export function getCredential(providerId: ProviderId): CredentialRecord | null {
  const fromKeychain = keychainRead(providerId);
  if (fromKeychain) return fromKeychain;
  return all()[providerId] ?? null;
}

export function isConfigured(providerId: ProviderId): boolean {
  const rec = getCredential(providerId);
  return Boolean(rec && (rec.apiKey || rec.extra?.accessToken));
}

export function setCredential(providerId: ProviderId, record: CredentialRecord): void {
  if (keychainWrite(providerId, record)) {
    // Remove the file copy so the Keychain remains the single source of truth.
    const store = readFileStore();
    if (store[providerId]) {
      delete store[providerId];
      writeFileStore(store);
    }
    return;
  }
  const store = readFileStore();
  store[providerId] = record;
  writeFileStore(store);
}

export function deleteCredential(providerId: ProviderId): void {
  keychainDelete(providerId);
  const store = readFileStore();
  if (store[providerId]) {
    delete store[providerId];
    writeFileStore(store);
  }
}

export function credentialStorageKind(): "keychain" | "file" {
  return keychainAvailable() ? "keychain" : "file";
}

/** Produce a display-safe fingerprint of a secret. */
export function mask(secret?: string): string | undefined {
  if (!secret) return undefined;
  if (secret.length <= 8) return "•".repeat(secret.length);
  return `${secret.slice(0, 4)}…${secret.slice(-4)}`;
}
