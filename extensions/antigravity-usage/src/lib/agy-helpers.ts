import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { UsageErrorInfo } from "./types";

function expandHome(inputPath: string): string {
  if (inputPath.startsWith("~/") || inputPath.startsWith("~\\")) {
    return path.join(os.homedir(), inputPath.slice(2));
  }
  return inputPath;
}

function expandWindowsEnvVars(inputPath: string): string {
  return inputPath.replace(/%([^%]+)%/g, (match, name: string) => process.env[name] ?? match);
}

export function resolveAgyCandidates(customPath?: string): string[] {
  const trimmed = customPath?.trim();
  if (trimmed) {
    return [expandHome(expandWindowsEnvVars(trimmed))];
  }

  const candidates: string[] = [];
  const home = os.homedir();

  if (process.platform === "win32") {
    const localAppData = process.env.LOCALAPPDATA || path.join(home, "AppData", "Local");
    const knownWindowsPaths = [
      path.join(localAppData, "agy", "bin", "agy.exe"),
      path.join(localAppData, "agy", "bin", "agy.cmd"),
      path.join(home, ".local", "bin", "agy.exe"),
    ];
    for (const candidate of knownWindowsPaths) {
      if (fs.existsSync(candidate)) {
        candidates.push(candidate);
      }
    }
    candidates.push("agy.exe", "agy");
  } else {
    const knownUnixPaths = [path.join(home, ".local", "bin", "agy"), "/opt/homebrew/bin/agy", "/usr/local/bin/agy"];
    for (const candidate of knownUnixPaths) {
      if (fs.existsSync(candidate)) {
        candidates.push(candidate);
      }
    }
    candidates.push("agy");
  }

  return Array.from(new Set(candidates));
}

export function buildExecEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  const home = os.homedir();
  const pathSep = process.platform === "win32" ? ";" : ":";
  const pathKey = Object.keys(env).find((key) => key.toLowerCase() === "path") ?? "PATH";
  const currentPath = env[pathKey] ?? "";

  const extraDirs =
    process.platform === "win32"
      ? [
          path.join(process.env.LOCALAPPDATA || path.join(home, "AppData", "Local"), "agy", "bin"),
          path.join(home, ".local", "bin"),
        ]
      : [path.join(home, ".local", "bin"), "/opt/homebrew/bin", "/usr/local/bin"];

  const parts = currentPath.split(pathSep).filter(Boolean);
  for (const dir of extraDirs) {
    if (!parts.some((existing) => existing.toLowerCase() === dir.toLowerCase())) {
      parts.unshift(dir);
    }
  }
  env[pathKey] = parts.join(pathSep);
  // Prevent `agy` from spawning a detached `--bg-updater` process, which flashes a console window on Windows.
  env.AGY_CLI_DISABLE_AUTO_UPDATE = "1";
  return env;
}

export function isNotFoundError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = (err as NodeJS.ErrnoException).code;
  return code === "ENOENT";
}

export function classifyUsageError(err: unknown): UsageErrorInfo {
  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof err === "string"
        ? err
        : "Unknown error while querying Antigravity usage.";

  const stderr =
    err && typeof err === "object" && "stderr" in err && typeof (err as { stderr?: unknown }).stderr === "string"
      ? (err as { stderr: string }).stderr.trim()
      : "";

  const combined = `${rawMessage}\n${stderr}`.trim();
  const lower = combined.toLowerCase();

  if (
    isNotFoundError(err) ||
    lower.includes("not found") ||
    lower.includes("enoent") ||
    lower.includes("not recognized")
  ) {
    return {
      kind: "not-installed",
      title: "Antigravity CLI Not Found",
      subtitle: "Install `agy` CLI or set its path in Extension Settings.",
      detail: combined,
    };
  }

  if (
    lower.includes("authentication required") ||
    lower.includes("not signed in") ||
    lower.includes("sign in") ||
    lower.includes("login")
  ) {
    return {
      kind: "auth-required",
      title: "Sign In Required",
      subtitle: "Run `agy` in a terminal to sign in, then reload.",
      detail: combined,
    };
  }

  if (lower.includes("api key") || lower.includes("aistudio")) {
    return {
      kind: "api-key-mode",
      title: "Unavailable With API Key",
      subtitle: "Check Gemini API key usage in Google AI Studio.",
      detail: combined,
    };
  }

  if (lower.includes("timed out") || (err && typeof err === "object" && (err as { killed?: boolean }).killed)) {
    return {
      kind: "timeout",
      title: "Usage Refresh Timed Out",
      subtitle: "Antigravity CLI took too long to respond. Try reloading.",
      detail: combined,
    };
  }

  return {
    kind: "unknown",
    title: "Couldn't Load Usage",
    subtitle: combined.split(/\r?\n/)[0].slice(0, 120) || "Check `agy usage --json` in a terminal.",
    detail: combined,
  };
}
