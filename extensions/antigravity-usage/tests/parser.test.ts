import assert from "node:assert/strict";
import test from "node:test";
import {
  formatGaugeSubtitle,
  formatPercent,
  formatResetCountdown,
  formatUsageSummaryText,
  getDisplayFraction,
  getQuotaColorKey,
  parseAgyUsageOutput,
  selectBuckets,
} from "../src/lib/parser.ts";

const SAMPLE_AGY_OUTPUT = JSON.stringify({
  conversation_id: "",
  status: "SUCCESS",
  response:
    "Gemini Models\tWeekly Limit Remaining\t96%\t2026-12-12T22:24:42Z\nGemini Models\tFive Hour Limit Remaining\t92%\t2026-12-10T20:14:41Z\nClaude and GPT models\tWeekly Limit Remaining\t100%\t\nClaude and GPT models\tFive Hour Limit Remaining\t100%\t\n",
  duration_seconds: 0,
  num_turns: 0,
  usage: {
    input_tokens: 0,
    output_tokens: 0,
    thinking_tokens: 0,
    cache_read_tokens: 0,
    total_tokens: 0,
  },
  command: {
    name: "usage",
    data: {
      description: "Within each group, models share a weekly limit and a 5-hour limit.",
      groups: [
        {
          name: "Gemini Models",
          description: "Models within this group: Gemini 4 Neon, Gemini 4 Carbon",
          buckets: [
            {
              id: "gemini-weekly",
              name: "Weekly Limit Remaining",
              description: "You have used some of your weekly limit, it will fully refresh in 2 days, 6 hours.",
              window: "weekly",
              remaining_fraction: 0.9602612257003784,
              reset_time: "2026-12-12T22:24:42Z",
            },
            {
              id: "gemini-5h",
              name: "Five Hour Limit Remaining",
              description: "You have used some of your 5-hour limit, it will fully refresh in 4 hours, 17 minutes.",
              window: "5h",
              remaining_fraction: 0.9184566736221313,
              reset_time: "2026-12-10T20:14:41Z",
            },
          ],
        },
        {
          name: "Claude and GPT models",
          description: "Models within this group: Claude Opus 5.5, Claude Sonnet 5.5",
          buckets: [
            {
              id: "3p-weekly",
              name: "Weekly Limit Remaining",
              window: "weekly",
              remaining_fraction: 1,
            },
            {
              id: "3p-5h",
              name: "Five Hour Limit Remaining",
              window: "5h",
              remaining_fraction: 1,
            },
          ],
        },
      ],
    },
  },
});

test("parseAgyUsageOutput parses real agy usage JSON payload", () => {
  const now = new Date("2026-12-10T15:57:00Z");
  const snapshot = parseAgyUsageOutput(SAMPLE_AGY_OUTPUT, now);

  assert.equal(snapshot.groups.length, 2);
  assert.equal(snapshot.buckets.length, 4);

  const gemini5h = snapshot.buckets.find((b) => b.id === "gemini-5h");
  assert.ok(gemini5h);
  assert.equal(gemini5h.shortTitle, "Gemini 5h");
  assert.equal(gemini5h.isThirdParty, false);
  assert.equal(formatPercent(gemini5h.remainingFraction), "92%");
  assert.equal(formatPercent(getDisplayFraction(gemini5h, "used")), "8%");
  assert.equal(formatGaugeSubtitle(gemini5h, now), "Resets 4h 17m");

  const claudeWeekly = snapshot.buckets.find((b) => b.id === "3p-weekly");
  assert.ok(claudeWeekly);
  assert.equal(claudeWeekly.shortTitle, "Claude/GPT Weekly");
  assert.equal(claudeWeekly.isThirdParty, true);
  assert.equal(formatGaugeSubtitle(claudeWeekly, now), "Unused");
  assert.equal(formatGaugeSubtitle(claudeWeekly, now, "remaining"), "Full");
});

test("selectBuckets orders lowest remaining first and filters third-party", () => {
  const snapshot = parseAgyUsageOutput(SAMPLE_AGY_OUTPUT);

  const mostUsed = selectBuckets(snapshot.buckets, { showThirdParty: true, sortOrder: "most-used" });
  assert.deepEqual(
    mostUsed.map((b) => b.id),
    ["gemini-5h", "gemini-weekly", "3p-5h", "3p-weekly"],
  );

  const geminiOnly = selectBuckets(snapshot.buckets, { showThirdParty: false, sortOrder: "default" });
  assert.deepEqual(
    geminiOnly.map((b) => b.id),
    ["gemini-5h", "gemini-weekly"],
  );
});

test("formatResetCountdown and color thresholds behave properly", () => {
  const now = new Date("2026-12-10T15:57:00Z");
  assert.equal(formatResetCountdown("2026-12-12T22:24:42Z", now), "2d 6h");
  assert.equal(formatResetCountdown("2026-12-10T16:20:00Z", now), "23m");
  assert.equal(formatResetCountdown("2026-12-10T15:57:30Z", now), "<1m");
  assert.equal(formatResetCountdown("2026-12-10T15:00:00Z", now), "now");

  assert.equal(getQuotaColorKey(0.92), "green");
  assert.equal(getQuotaColorKey(0.4), "yellow");
  assert.equal(getQuotaColorKey(0.15), "orange");
  assert.equal(getQuotaColorKey(0.05), "red");
});

test("parseAgyUsageOutput falls back to tab-separated response if command.data is missing", () => {
  const fallback = JSON.stringify({
    status: "SUCCESS",
    response: "Gemini Models\tFive Hour Limit Remaining\t75%\t2026-12-10T20:14:41Z\n",
  });
  const snapshot = parseAgyUsageOutput(fallback);
  assert.equal(snapshot.buckets.length, 1);
  assert.equal(snapshot.buckets[0].shortTitle, "Gemini 5h");
  assert.equal(formatPercent(snapshot.buckets[0].remainingFraction), "75%");
});

test("parseAgyUsageOutput surfaces CLI error envelope", () => {
  const errPayload = JSON.stringify({
    status: "ERROR",
    error: "authentication required",
  });
  assert.throws(() => parseAgyUsageOutput(errPayload), /authentication required/);
});

test("formatUsageSummaryText produces clean clipboard output", () => {
  const now = new Date("2026-12-10T15:57:00Z");
  const snapshot = parseAgyUsageOutput(SAMPLE_AGY_OUTPUT, now);
  const usedText = formatUsageSummaryText(snapshot, "used", now);
  assert.match(usedText, /Gemini Models - 5h: 8% used \(resets in 4h 17m\)/);
  assert.match(usedText, /Claude and GPT models - Weekly: 0% used/);

  const remainingText = formatUsageSummaryText(snapshot, "remaining", now);
  assert.match(remainingText, /Gemini Models - 5h: 92% remaining \(resets in 4h 17m\)/);
  assert.match(remainingText, /Claude and GPT models - Weekly: 100% remaining/);
});
