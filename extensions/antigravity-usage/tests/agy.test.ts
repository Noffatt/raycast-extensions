import assert from "node:assert/strict";
import test from "node:test";
import { buildExecEnv, classifyUsageError, resolveAgyCandidates } from "../src/lib/agy-helpers.ts";

test("resolveAgyCandidates respects custom path and expands env vars", () => {
  const prev = process.env.TEST_AGY_DIR;
  process.env.TEST_AGY_DIR = "C:\\CustomTools";
  try {
    const candidates = resolveAgyCandidates("%TEST_AGY_DIR%\\agy.exe");
    assert.deepEqual(candidates, ["C:\\CustomTools\\agy.exe"]);
  } finally {
    if (prev === undefined) {
      delete process.env.TEST_AGY_DIR;
    } else {
      process.env.TEST_AGY_DIR = prev;
    }
  }
});

test("resolveAgyCandidates includes fallback agy command when no custom path is set", () => {
  const candidates = resolveAgyCandidates();
  assert.ok(candidates.includes("agy"));
});

test("classifyUsageError distinguishes not-installed, auth, api-key, and timeout errors", () => {
  const enoent = Object.assign(new Error("spawn agy ENOENT"), { code: "ENOENT" });
  assert.equal(classifyUsageError(enoent).kind, "not-installed");

  assert.equal(classifyUsageError(new Error("authentication required")).kind, "auth-required");
  assert.equal(classifyUsageError(new Error("not available with Gemini API key, check aistudio")).kind, "api-key-mode");

  const timedOut = Object.assign(new Error("Command timed out"), { killed: true });
  assert.equal(classifyUsageError(timedOut).kind, "timeout");
});

test("buildExecEnv disables agy CLI auto-updater to avoid flashing a console window", () => {
  const env = buildExecEnv();
  assert.equal(env.AGY_CLI_DISABLE_AUTO_UPDATE, "1");
});
