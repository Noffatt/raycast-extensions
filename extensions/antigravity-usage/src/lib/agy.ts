import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { buildExecEnv, classifyUsageError, isNotFoundError, resolveAgyCandidates } from "./agy-helpers";
import { parseAgyUsageOutput } from "./parser";
import type { UsageSnapshot } from "./types";

export { classifyUsageError, resolveAgyCandidates };

const execFileAsync = promisify(execFile);
const CLI_TIMEOUT_MS = 20_000;

async function runAgyCommand(binary: string, args: string[]): Promise<{ stdout: string; stderr: string }> {
  const isWindowsBatch = process.platform === "win32" && /\.(cmd|bat)$/i.test(binary);
  const env = buildExecEnv();

  if (isWindowsBatch) {
    return execFileAsync(process.env.ComSpec || "cmd.exe", ["/d", "/s", "/c", binary, ...args], {
      timeout: CLI_TIMEOUT_MS,
      windowsHide: true,
      maxBuffer: 2 * 1024 * 1024,
      env,
    });
  }

  return execFileAsync(binary, args, {
    timeout: CLI_TIMEOUT_MS,
    windowsHide: true,
    maxBuffer: 2 * 1024 * 1024,
    env,
  });
}

export async function fetchAntigravityUsage(customPath?: string): Promise<UsageSnapshot> {
  const candidates = resolveAgyCandidates(customPath);
  let lastNotFoundError: unknown;

  for (const binary of candidates) {
    try {
      const { stdout } = await runAgyCommand(binary, ["usage", "--json"]);
      return parseAgyUsageOutput(stdout);
    } catch (err) {
      if (isNotFoundError(err)) {
        lastNotFoundError = err;
        continue;
      }
      // If the CLI exited non-zero but wrote a JSON error envelope to stdout, parse it to surface the exact message.
      const stdout =
        err && typeof err === "object" && "stdout" in err && typeof (err as { stdout?: unknown }).stdout === "string"
          ? (err as { stdout: string }).stdout.trim()
          : "";
      if (stdout.startsWith("{")) {
        return parseAgyUsageOutput(stdout);
      }
      throw err;
    }
  }

  throw lastNotFoundError ?? new Error("ENOENT: Could not locate the `agy` CLI executable.");
}
