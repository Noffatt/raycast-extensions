import * as chrono from "chrono-node";

/**
 * Natural-language date/time engine for TickTick.
 *
 * Pure module (no Raycast imports) so it can be unit tested with Vitest.
 */

export type Priority = 0 | 1 | 3 | 5;

export interface ParsedDate {
  /** Start instant. For all-day dates this is local midnight. */
  start: Date;
  /** Optional end instant for ranges ("2pm to 3:30pm", "Dec 20 - Dec 23"). Inclusive for all-day ranges. */
  end?: Date;
  isAllDay: boolean;
  /** The text that was recognised as a date, as typed by the user. */
  text: string;
}

export interface ParsedTaskInput {
  /** Title with date phrase and tokens removed. */
  title: string;
  date?: ParsedDate;
  /** From `!high`, `!med`, `!low`, `!none` (or `!3`/`!2`/`!1`/`!0`). */
  priority?: Priority;
  /** From `~ListName`. Resolve against real projects with {@link findProjectByToken}. */
  listToken?: string;
  /** From `#tag`. */
  tags: string[];
}

export interface ParseOptions {
  /** Reference "now". Defaults to the current time. */
  ref?: Date;
  /** Remove the recognised date phrase from the title (default true). */
  stripDate?: boolean;
  /** Look for a date in the text at all (default true). */
  parseDate?: boolean;
}

// ---------------------------------------------------------------------------
// Shorthands
// ---------------------------------------------------------------------------

interface Shorthand {
  pattern: RegExp;
  replace: (ref: Date) => string;
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function spelledDate(d: Date): string {
  return `${MONTHS[d.getMonth()]} ${d.getDate()} ${d.getFullYear()}`;
}

/** The first Monday strictly after `ref`'s calendar day. */
function nextMonday(ref: Date): Date {
  const d = startOfDay(ref);
  const daysAhead = (8 - d.getDay()) % 7 || 7;
  d.setDate(d.getDate() + daysAhead);
  return d;
}

const SHORTHANDS: Shorthand[] = [
  // lowercase-only so the name "Tod" in "Call Tod" is left alone
  { pattern: /\btod\b/g, replace: () => "today" },
  { pattern: /\b(?:tmrw|tmr|tmw|tmrrw|tomo)\b/gi, replace: () => "tomorrow" },
  { pattern: /\beod\b/gi, replace: () => "today at 5pm" },
  { pattern: /\beow\b/gi, replace: () => "friday" },
  { pattern: /\bnext week\b/gi, replace: (ref) => `on ${spelledDate(nextMonday(ref))}` },
  { pattern: /\b(?:this )?weekend\b/gi, replace: () => "saturday" },
  { pattern: /\bmidday\b/gi, replace: () => "noon" },
];

interface Normalized {
  text: string;
  /** Original start index for each normalized character. */
  startMap: number[];
  /** Original (exclusive) end index for each normalized character. */
  endMap: number[];
}

type Hit = { start: number; end: number; replacement: string };

// 24-hour "hhmm" times: 0930, 1300, 2359 (optionally "1300h" / "1300hrs").
const HHMM = /(?<![\d:/.])([01]\d|2[0-3])([0-5]\d)(h(?:rs?)?\b)?(?![\d:/]|\.\d)/gi;
const DAY_WORD_BEFORE =
  /\b(?:today|tod|tonight|tomorrow|tmrw|tmr|tmw|tmrrw|tomo|mon|monday|tue|tues|tuesday|wed|wednesday|thu|thur|thurs|thursday|fri|friday|sat|saturday|sun|sunday|weekend|\d{1,2}\/\d{1,2})\s*$/i;
const MONTH_DAY_BEFORE =
  /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:st|nd|rd|th)?,?\s*$/i;
const RANGE_JOINER = /^\s*(?:-|–|to|until|till)\s*$/i;

/** "1300" → "1:00pm", "0930" → "9:30am", "0000" → "12:00am" (explicit meridiem = no PM guessing). */
function hhmmTo12h(hh: number, mm: string): string {
  const meridiem = hh < 12 ? "am" : "pm";
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12}:${mm}${meridiem}`;
}

/**
 * Find 24-hour "hhmm" times. In a title, a bare 4-digit number only counts as a time when the context says so
 * ("at 1300", "@1300", "1300h", "tomorrow 1300", "fri 0930", or the end of a range like "1300-1430"), so
 * "Pay 1500 tomorrow" and "dec 20 2026" are left alone. With `wholeIsDate` (the When field) any valid hhmm counts.
 */
function findHhmm(input: string, ref: Date, wholeIsDate: boolean): Hit[] {
  const hits: Hit[] = [];
  let lastEnd = -1;
  for (const m of input.matchAll(new RegExp(HHMM.source, HHMM.flags))) {
    const start = m.index!;
    const end = start + m[0].length;
    const before = input.slice(0, start);
    // After "dec 20", a plausible year ("dec 20 2027") stays a year; anything else ("dec 20 1830") is a time.
    const asYear = Number(m[1] + m[2]);
    if (!m[3] && MONTH_DAY_BEFORE.test(before) && asYear >= ref.getFullYear() - 1 && asYear <= ref.getFullYear() + 10)
      continue;
    const isTime =
      !!m[3] ||
      wholeIsDate ||
      /(?:\bat|@)\s*$/i.test(before) ||
      DAY_WORD_BEFORE.test(before) ||
      (lastEnd >= 0 && RANGE_JOINER.test(input.slice(lastEnd, start)));
    if (!isTime) continue;
    hits.push({ start, end, replacement: hhmmTo12h(Number(m[1]), m[2]) });
    lastEnd = end;
  }
  return hits;
}

function normalize(input: string, ref: Date, wholeIsDate = false): Normalized {
  const hits: Hit[] = findHhmm(input, ref, wholeIsDate);
  for (const s of SHORTHANDS) {
    for (const m of input.matchAll(new RegExp(s.pattern.source, s.pattern.flags))) {
      hits.push({ start: m.index!, end: m.index! + m[0].length, replacement: s.replace(ref) });
    }
  }
  hits.sort((a, b) => a.start - b.start);

  let text = "";
  const startMap: number[] = [];
  const endMap: number[] = [];
  let cursor = 0;
  for (const hit of hits) {
    if (hit.start < cursor) continue; // overlapping, keep the first
    for (let i = cursor; i < hit.start; i++) {
      text += input[i];
      startMap.push(i);
      endMap.push(i + 1);
    }
    for (const ch of hit.replacement) {
      text += ch;
      startMap.push(hit.start);
      endMap.push(hit.end);
    }
    cursor = hit.end;
  }
  for (let i = cursor; i < input.length; i++) {
    text += input[i];
    startMap.push(i);
    endMap.push(i + 1);
  }
  return { text, startMap, endMap };
}

// ---------------------------------------------------------------------------
// Date helpers
// ---------------------------------------------------------------------------

export function startOfDay(d: Date): Date {
  const r = new Date(d);
  r.setHours(0, 0, 0, 0);
  return r;
}

export function addDays(d: Date, days: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + days);
  return r;
}

export function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

const TIME_OF_DAY: Array<[RegExp, number]> = [
  [/\bmorning\b/i, 9],
  [/\bafternoon\b/i, 14],
  [/\b(?:evening|tonight)\b/i, 19],
  [/\bnight\b/i, 20],
];

const EXPLICIT_CLOCK = /\d\s*(?::\d{2})?\s*(?:a|p)\.?m\b|\d{1,2}:\d{2}|\bat\s+\d|\b(?:noon|midnight)\b/i;

type Components = chrono.ParsedComponents;

function dayIsExplicit(c: Components): boolean {
  return c.isCertain("day") || c.isCertain("weekday");
}

function resolveDate(start: Components, end: Components | null, text: string, ref: Date): ParsedDate {
  let timed = start.isCertain("hour");
  let startDate = start.date();

  // "tomorrow morning" → 9:00, "tonight" → 19:00 (unless a clock time was also given)
  if (!EXPLICIT_CLOCK.test(text)) {
    for (const [pattern, hour] of TIME_OF_DAY) {
      if (pattern.test(text)) {
        startDate.setHours(hour, 0, 0, 0);
        timed = true;
        break;
      }
    }
  } else if (timed && !start.isCertain("meridiem")) {
    // "at 5" almost always means 5 PM for a task. 1–7 without am/pm → PM.
    const h = startDate.getHours();
    if (h >= 1 && h <= 7) {
      startDate = new Date(startDate.getTime() + 12 * 3600_000);
      // chrono may have rolled "at 5" to tomorrow 5 AM; 5 PM today might still be ahead.
      if (!dayIsExplicit(start)) {
        const earlier = addDays(startDate, -1);
        if (earlier.getTime() > ref.getTime()) startDate = earlier;
      }
    }
  }

  if (timed && !dayIsExplicit(start) && startDate.getTime() <= ref.getTime()) {
    // A time with no day that's already passed means tomorrow.
    startDate = addDays(startDate, 1);
  }

  if (!timed) startDate = startOfDay(startDate);

  let endDate: Date | undefined;
  if (end) {
    endDate = end.date();
    if (timed) {
      if (!end.isCertain("hour")) endDate = undefined;
      else {
        // Keep the end on the start's day unless a day was given explicitly ("Fri 2pm - Sat 1am").
        if (!dayIsExplicit(end)) {
          endDate.setFullYear(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
          if (!end.isCertain("meridiem") && endDate.getTime() <= startDate.getTime()) {
            endDate = new Date(endDate.getTime() + 12 * 3600_000);
          }
        }
        if (endDate && endDate.getTime() <= startDate.getTime()) endDate = addDays(endDate, 1);
      }
    } else {
      endDate = startOfDay(endDate);
      if (endDate.getTime() <= startDate.getTime()) endDate = undefined;
    }
  }

  return { start: startDate, end: endDate, isAllDay: !timed, text };
}

interface Match {
  date: ParsedDate;
  /** Spans in the original input to strip from the title. */
  spans: Array<[number, number]>;
}

function findDate(input: string, ref: Date, wholeIsDate = false): Match | undefined {
  if (!input.trim()) return undefined;
  const norm = normalize(input, ref, wholeIsDate);
  // "Fix bug now" should not create a task due this instant.
  const results = chrono
    .parse(norm.text, ref, { forwardDate: true })
    .filter((r) => !/^(?:right\s+)?now$/i.test(r.text.trim()));
  if (results.length === 0) return undefined;

  const toOriginal = (r: chrono.ParsedResult): [number, number] => [
    norm.startMap[r.index],
    norm.endMap[r.index + r.text.length - 1],
  ];
  const originalText = (span: [number, number]) => input.slice(span[0], span[1]);

  const first = results[0];
  const second = results[1];

  // "Friday … at 3pm" or "3pm … on Friday": chrono may return two separate results.
  if (second && !first.end && !second.end) {
    const dateOnly = (c: Components) => dayIsExplicit(c) && !c.isCertain("hour");
    const timeOnly = (c: Components) => c.isCertain("hour") && !dayIsExplicit(c);
    let dateR: chrono.ParsedResult | undefined;
    let timeR: chrono.ParsedResult | undefined;
    if (dateOnly(first.start) && timeOnly(second.start)) [dateR, timeR] = [first, second];
    else if (timeOnly(first.start) && dateOnly(second.start)) [dateR, timeR] = [second, first];
    if (dateR && timeR) {
      const merged = chrono.parse(`${dateR.text} at ${timeR.text.replace(/^\s*at\s+/i, "")}`, ref, {
        forwardDate: true,
      })[0];
      if (merged && merged.start.isCertain("hour")) {
        const spans = [toOriginal(first), toOriginal(second)];
        return {
          date: resolveDate(merged.start, null, spans.map(originalText).join(" "), ref),
          spans,
        };
      }
    }
  }

  const span = toOriginal(first);
  return { date: resolveDate(first.start, first.end ?? null, originalText(span), ref), spans: [span] };
}

// ---------------------------------------------------------------------------
// Tokens: !priority ~list #tag
// ---------------------------------------------------------------------------

const PRIORITY_TOKENS: Record<string, Priority> = {
  high: 5,
  h: 5,
  "3": 5,
  medium: 3,
  med: 3,
  m: 3,
  "2": 3,
  low: 1,
  l: 1,
  "1": 1,
  none: 0,
  "0": 0,
};

const TOKEN_RE = /(^|\s)([!~#])([^\s!~#]+)/gu;

function extractTokens(input: string) {
  let priority: Priority | undefined;
  let listToken: string | undefined;
  const tags: string[] = [];
  // Replace tokens with spaces of equal length so indices stay stable.
  const blanked = input.replace(TOKEN_RE, (whole, lead: string, sigil: string, value: string) => {
    if (sigil === "!") {
      const p = PRIORITY_TOKENS[value.toLowerCase()];
      if (p === undefined) return whole;
      priority = p;
    } else if (sigil === "~") {
      listToken = value;
    } else {
      if (/^\d+$/.test(value)) return whole; // "#1" is not a tag
      tags.push(value);
    }
    return lead + " ".repeat(whole.length - lead.length);
  });
  return { blanked, priority, listToken, tags };
}

// ---------------------------------------------------------------------------
// Title cleanup
// ---------------------------------------------------------------------------

const DANGLING_BEFORE = /(?:^|\s)(?:at|on|by|due(?:\s+(?:on|by|at))?|from|for|before|until|starting|this|next|@)\s*$/i;

function removeSpans(text: string, spans: Array<[number, number]>): string {
  let out = text;
  for (const [s, e] of [...spans].sort((a, b) => b[0] - a[0])) {
    let before = out.slice(0, s);
    const after = out.slice(e);
    before = before.replace(DANGLING_BEFORE, "");
    out = `${before} ${after}`;
  }
  return out;
}

export function tidyTitle(text: string): string {
  return text
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/^[\s,;:\-–—]+|[\s,;:\-–—]+$/g, "")
    .trim();
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/** Parse a whole "When" field such as "next fri 3pm" or "in 2 hours". */
export function parseWhen(input: string, ref: Date = new Date()): ParsedDate | undefined {
  return findDate(input, ref, true)?.date;
}

/** Words that mean "remove the date" in a reschedule field. */
export function isClearDateKeyword(input: string): boolean {
  return /^\s*(?:none|no date|clear|remove|someday)\s*$/i.test(input);
}

/** Parse a single line of quick-add text: "Pay rent next Friday at 9am !high ~Home #bills". */
export function parseTaskInput(input: string, options: ParseOptions = {}): ParsedTaskInput {
  const ref = options.ref ?? new Date();
  const { blanked, priority, listToken, tags } = extractTokens(input);

  let date: ParsedDate | undefined;
  let titleSource = blanked;
  if (options.parseDate !== false) {
    const match = findDate(blanked, ref);
    if (match) {
      date = match.date;
      if (options.stripDate !== false) titleSource = removeSpans(blanked, match.spans);
    }
  }

  return { title: tidyTitle(titleSource), date, priority, listToken, tags };
}

// ---------------------------------------------------------------------------
// TickTick serialization
// ---------------------------------------------------------------------------

const pad = (n: number, len = 2) => String(Math.abs(n)).padStart(len, "0");

/** Format as TickTick expects: `yyyy-MM-dd'T'HH:mm:ss±HHMM` (no colon in the offset). */
export function formatTickTickDate(d: Date): string {
  const offset = -d.getTimezoneOffset();
  const sign = offset >= 0 ? "+" : "-";
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}` +
    `${sign}${pad(Math.floor(Math.abs(offset) / 60))}${pad(Math.abs(offset) % 60)}`
  );
}

/** Parse a TickTick timestamp such as `2026-12-11T14:00:00.000+0000`. */
export function parseTickTickDate(value: string | undefined | null): Date | undefined {
  if (!value) return undefined;
  const d = new Date(value.replace(/([+-]\d{2})(\d{2})$/, "$1:$2"));
  return Number.isNaN(d.getTime()) ? undefined : d;
}

export function localTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export interface TickTickDateFields {
  startDate: string;
  dueDate: string;
  isAllDay: boolean;
  timeZone: string;
}

/**
 * Convert a parsed date to TickTick task fields.
 * All-day ranges use an exclusive end (the day after the last day), iCalendar-style.
 */
export function toTickTickDateFields(parsed: ParsedDate, timeZone: string = localTimeZone()): TickTickDateFields {
  let due = parsed.end ?? parsed.start;
  if (parsed.isAllDay && parsed.end) due = addDays(parsed.end, 1);
  return {
    startDate: formatTickTickDate(parsed.start),
    dueDate: formatTickTickDate(due),
    isAllDay: parsed.isAllDay,
    timeZone,
  };
}

/** Build a ParsedDate back from a TickTick task's fields (for display / grouping). */
export function fromTickTickFields(task: {
  startDate?: string | null;
  dueDate?: string | null;
  isAllDay?: boolean;
}): ParsedDate | undefined {
  const start = parseTickTickDate(task.startDate) ?? parseTickTickDate(task.dueDate);
  if (!start) return undefined;
  let end = parseTickTickDate(task.dueDate);
  const isAllDay = !!task.isAllDay;
  if (end && isAllDay) {
    end = addDays(end, -1);
    if (end.getTime() <= start.getTime()) end = undefined;
  } else if (end && end.getTime() <= start.getTime()) {
    end = undefined;
  }
  return { start: isAllDay ? startOfDay(start) : start, end, isAllDay, text: "" };
}

// ---------------------------------------------------------------------------
// Human-readable descriptions
// ---------------------------------------------------------------------------

function dayLabel(d: Date, ref: Date, locale?: string): string {
  const today = startOfDay(ref);
  const diff = Math.round((startOfDay(d).getTime() - today.getTime()) / 86_400_000);
  const weekday = d.toLocaleDateString(locale, { weekday: "short" });
  const monthDay = d.toLocaleDateString(locale, {
    month: "short",
    day: "numeric",
    ...(d.getFullYear() !== ref.getFullYear() ? { year: "numeric" } : {}),
  });
  if (diff === 0) return `Today, ${weekday} ${monthDay}`;
  if (diff === 1) return `Tomorrow, ${weekday} ${monthDay}`;
  if (diff === -1) return `Yesterday, ${weekday} ${monthDay}`;
  return `${weekday}, ${monthDay}`;
}

function timeLabel(d: Date, locale?: string): string {
  return d.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" });
}

/** e.g. "Tomorrow, Fri Dec 11 · 3:00 PM – 4:00 PM" or "Mon, Dec 21 (all day)". */
export function describeDate(parsed: ParsedDate, ref: Date = new Date(), locale?: string): string {
  if (parsed.isAllDay) {
    const base = dayLabel(parsed.start, ref, locale);
    if (parsed.end) return `${base} → ${dayLabel(parsed.end, ref, locale)} (all day)`;
    return `${base} (all day)`;
  }
  const base = `${dayLabel(parsed.start, ref, locale)} · ${timeLabel(parsed.start, locale)}`;
  if (!parsed.end) return base;
  if (isSameDay(parsed.start, parsed.end)) return `${base} – ${timeLabel(parsed.end, locale)}`;
  return `${base} → ${dayLabel(parsed.end, ref, locale)} · ${timeLabel(parsed.end, locale)}`;
}

/** Short label for list accessories: "Today 3:00 PM", "Tomorrow", "Mon, Dec 21". */
export function shortDateLabel(parsed: ParsedDate, ref: Date = new Date(), locale?: string): string {
  const diff = Math.round((startOfDay(parsed.start).getTime() - startOfDay(ref).getTime()) / 86_400_000);
  let day: string;
  if (diff === 0) day = "Today";
  else if (diff === 1) day = "Tomorrow";
  else if (diff === -1) day = "Yesterday";
  else if (diff > 1 && diff < 7) day = parsed.start.toLocaleDateString(locale, { weekday: "long" });
  else
    day = parsed.start.toLocaleDateString(locale, {
      month: "short",
      day: "numeric",
      ...(parsed.start.getFullYear() !== ref.getFullYear() ? { year: "numeric" } : {}),
    });
  return parsed.isAllDay ? day : `${day} ${timeLabel(parsed.start, locale)}`;
}

// ---------------------------------------------------------------------------
// List (project) token matching
// ---------------------------------------------------------------------------

const normalizeName = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

/** Match `~sideprojects` / `~side-projects` / `~side` against project names (exact, then prefix). */
export function findProjectByToken<T extends { name: string }>(token: string, projects: T[]): T | undefined {
  const needle = normalizeName(token);
  if (!needle) return undefined;
  return (
    projects.find((p) => normalizeName(p.name) === needle) ??
    projects.find((p) => normalizeName(p.name).startsWith(needle)) ??
    projects.find((p) => normalizeName(p.name).includes(needle))
  );
}
