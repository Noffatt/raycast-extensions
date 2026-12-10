import { describe, expect, it } from "vitest";
import {
  describeDate,
  findProjectByToken,
  formatTickTickDate,
  fromTickTickFields,
  isClearDateKeyword,
  parseTaskInput,
  parseTickTickDate,
  parseWhen,
  toTickTickDateFields,
  type ParsedDate,
} from "./natural-date";

// Thursday, December 10 2026, 10:30 AM in America/New_York (set in vitest.config.ts)
const REF = new Date(2026, 11, 10, 10, 30, 0);

/** Local "YYYY-MM-DD HH:mm" for readable assertions. */
function fmt(d: Date | undefined): string {
  if (!d) return "undefined";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function when(text: string): ParsedDate {
  const r = parseWhen(text, REF);
  if (!r) throw new Error(`"${text}" did not parse`);
  return r;
}

describe("environment", () => {
  it("runs in America/New_York", () => {
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe("America/New_York");
    expect(REF.getTimezoneOffset()).toBe(300);
  });
});

describe("parseWhen: all-day dates", () => {
  it.each([
    ["today", "2026-12-10 00:00"],
    ["tomorrow", "2026-12-11 00:00"],
    ["tmr", "2026-12-11 00:00"],
    ["tmrw", "2026-12-11 00:00"],
    ["tod", "2026-12-10 00:00"],
    ["friday", "2026-12-11 00:00"],
    ["fri", "2026-12-11 00:00"],
    ["monday", "2026-12-14 00:00"],
    ["wednesday", "2026-12-16 00:00"],
    ["next week", "2026-12-14 00:00"],
    ["weekend", "2026-12-12 00:00"],
    ["eow", "2026-12-11 00:00"],
    ["in 3 days", "2026-12-13 00:00"],
    ["dec 20", "2026-12-20 00:00"],
    ["December 25th", "2026-12-25 00:00"],
    ["jan 5", "2027-01-05 00:00"],
    ["12/24", "2026-12-24 00:00"],
  ])("%s → %s (all day)", (text, expected) => {
    const r = when(text);
    expect(fmt(r.start)).toBe(expected);
    expect(r.isAllDay).toBe(true);
  });

  it("a past month/day rolls forward to next year", () => {
    expect(fmt(when("march 3").start)).toBe("2027-03-03 00:00");
  });
});

describe("parseWhen: timed", () => {
  it.each([
    ["tomorrow at 3pm", "2026-12-11 15:00"],
    ["tomorrow 3pm", "2026-12-11 15:00"],
    ["tmr 9:15am", "2026-12-11 09:15"],
    ["fri 9:30am", "2026-12-11 09:30"],
    ["next monday at noon", "2026-12-14 12:00"],
    ["today 4pm", "2026-12-10 16:00"],
    ["3pm", "2026-12-10 15:00"],
    ["9am", "2026-12-11 09:00"], // already past today → tomorrow
    ["at 5", "2026-12-10 17:00"], // ambiguous 1–7 → PM
    ["at 9", "2026-12-11 09:00"], // 9 → AM, already past → tomorrow
    ["eod", "2026-12-10 17:00"],
    ["tonight", "2026-12-10 19:00"],
    ["tomorrow morning", "2026-12-11 09:00"],
    ["tomorrow afternoon", "2026-12-11 14:00"],
    ["friday evening", "2026-12-11 19:00"],
    ["tomorrow morning at 7:30am", "2026-12-11 07:30"],
    ["in 2 hours", "2026-12-10 12:30"],
    ["in 30 minutes", "2026-12-10 11:00"],
    ["dec 20 at 6pm", "2026-12-20 18:00"],
  ])("%s → %s", (text, expected) => {
    const r = when(text);
    expect(fmt(r.start)).toBe(expected);
    expect(r.isAllDay).toBe(false);
  });
});

describe("24-hour hhmm times", () => {
  it.each([
    ["1300", "2026-12-10 13:00"],
    ["0930", "2026-12-11 09:30"], // past today → tomorrow
    ["0500", "2026-12-11 05:00"], // stays AM (no PM guessing for 24h input)
    ["2359", "2026-12-10 23:59"],
    ["0000", "2026-12-11 00:00"],
    ["1200", "2026-12-10 12:00"],
    ["tomorrow 1300", "2026-12-11 13:00"],
    ["fri 0930", "2026-12-11 09:30"],
    ["at 1745", "2026-12-10 17:45"],
    ["@1300", "2026-12-10 13:00"],
    ["1300h", "2026-12-10 13:00"],
    ["1300 tomorrow", "2026-12-11 13:00"],
    ["dec 20 1830", "2026-12-20 18:30"],
    ["12/24 0800", "2026-12-24 08:00"],
  ])("When field: %s → %s", (text, expected) => {
    const r = when(text);
    expect(fmt(r.start)).toBe(expected);
    expect(r.isAllDay).toBe(false);
  });

  it("parses a 24-hour range", () => {
    const r = when("tue 1300-1430");
    expect(fmt(r.start)).toBe("2026-12-15 13:00");
    expect(fmt(r.end)).toBe("2026-12-15 14:30");
  });

  it.each([
    ["Standup tomorrow 0915", "Standup", "2026-12-11 09:15"],
    ["Lunch with Sam at 1230", "Lunch with Sam", "2026-12-10 12:30"],
    ["Gym fri 1800 !high", "Gym", "2026-12-11 18:00"],
    ["Call dentist @1400", "Call dentist", "2026-12-10 14:00"],
    ["Review 1300h", "Review", "2026-12-10 13:00"],
    ["Workshop tue 1300 to 1430", "Workshop", "2026-12-15 13:00"],
  ])("title: %j → %j at %s", (input, title, date) => {
    const r = parseTaskInput(input, { ref: REF });
    expect(r.title).toBe(title);
    expect(fmt(r.date?.start)).toBe(date);
    expect(r.date?.isAllDay).toBe(false);
  });

  it.each([
    ["Pay 1500 tomorrow", "Pay 1500", "2026-12-11 00:00"],
    ["Room 1205 tomorrow", "Room 1205", "2026-12-11 00:00"],
    ["Buy 2000 shares", "Buy 2000 shares", "undefined"],
  ])("title keeps bare numbers: %j → %j", (input, title, date) => {
    const r = parseTaskInput(input, { ref: REF });
    expect(r.title).toBe(title);
    expect(fmt(r.date?.start)).toBe(date);
  });

  it("treats a 4-digit number after month+day as a year", () => {
    const r = when("dec 20 2027");
    expect(fmt(r.start)).toBe("2027-12-20 00:00");
    expect(r.isAllDay).toBe(true);
  });

  it("ignores invalid times", () => {
    expect(parseWhen("2460", REF)).toBeUndefined();
    expect(parseWhen("1375", REF)).toBeUndefined();
  });
});

describe("parseWhen: ranges", () => {
  it("time range on one day", () => {
    const r = when("tue 2pm to 3:30pm");
    expect(fmt(r.start)).toBe("2026-12-15 14:00");
    expect(fmt(r.end)).toBe("2026-12-15 15:30");
    expect(r.isAllDay).toBe(false);
  });

  it("short range without meridiem on the end", () => {
    const r = when("tomorrow 9-10am");
    expect(fmt(r.start)).toBe("2026-12-11 09:00");
    expect(fmt(r.end)).toBe("2026-12-11 10:00");
  });

  it("all-day multi-day range", () => {
    const r = when("dec 20 - dec 23");
    expect(r.isAllDay).toBe(true);
    expect(fmt(r.start)).toBe("2026-12-20 00:00");
    expect(fmt(r.end)).toBe("2026-12-23 00:00");
  });
});

describe("parseWhen: rejects non-dates", () => {
  it.each(["", "   ", "buy milk", "hello world"])("%j → undefined", (text) => {
    expect(parseWhen(text, REF)).toBeUndefined();
  });
});

describe("parseTaskInput: title extraction", () => {
  it.each([
    ["Pay rent next Friday at 9am", "Pay rent", "2026-12-18 09:00"],
    ["Pay rent fri 9am", "Pay rent", "2026-12-11 09:00"],
    ["Call mom tomorrow at 5", "Call mom", "2026-12-11 17:00"],
    ["Submit report by friday", "Submit report", "2026-12-11 00:00"],
    ["Dentist on dec 20 at 6pm", "Dentist", "2026-12-20 18:00"],
    ["Prepare slides for tomorrow", "Prepare slides", "2026-12-11 00:00"],
    ["tomorrow 3pm review PR", "review PR", "2026-12-11 15:00"],
    ["Email Sam, eod", "Email Sam", "2026-12-10 17:00"],
    ["Book flights next week", "Book flights", "2026-12-14 00:00"],
    ["Call Tod tmr", "Call Tod", "2026-12-11 00:00"],
    ["Standup tomorrow 9-9:15am", "Standup", "2026-12-11 09:00"],
  ])("%j → title %j at %s", (input, title, date) => {
    const r = parseTaskInput(input, { ref: REF });
    expect(r.title).toBe(title);
    expect(fmt(r.date?.start)).toBe(date);
  });

  it("merges a separate day and time: 'friday … at 3pm'", () => {
    const r = parseTaskInput("Friday sync with design at 3pm", { ref: REF });
    expect(fmt(r.date?.start)).toBe("2026-12-11 15:00");
    expect(r.date?.isAllDay).toBe(false);
    expect(r.title).toBe("sync with design");
  });

  it("keeps the title intact when stripDate is false", () => {
    const r = parseTaskInput("Pay rent tomorrow", { ref: REF, stripDate: false });
    expect(r.title).toBe("Pay rent tomorrow");
    expect(fmt(r.date?.start)).toBe("2026-12-11 00:00");
  });

  it("does not look for a date when parseDate is false", () => {
    const r = parseTaskInput("Read The Sunday Times", { ref: REF, parseDate: false });
    expect(r.title).toBe("Read The Sunday Times");
    expect(r.date).toBeUndefined();
  });

  it("returns no date for plain titles", () => {
    const r = parseTaskInput("Buy milk", { ref: REF });
    expect(r.title).toBe("Buy milk");
    expect(r.date).toBeUndefined();
  });
});

describe("parseTaskInput: tokens", () => {
  it("extracts priority, list and tags", () => {
    const r = parseTaskInput("Pay rent fri 9am !high ~Home #bills #money", { ref: REF });
    expect(r.title).toBe("Pay rent");
    expect(r.priority).toBe(5);
    expect(r.listToken).toBe("Home");
    expect(r.tags).toEqual(["bills", "money"]);
    expect(fmt(r.date?.start)).toBe("2026-12-11 09:00");
  });

  it.each([
    ["!high", 5],
    ["!h", 5],
    ["!3", 5],
    ["!med", 3],
    ["!medium", 3],
    ["!low", 1],
    ["!1", 1],
    ["!none", 0],
  ])("%s → priority %i", (token, priority) => {
    expect(parseTaskInput(`Task ${token}`, { ref: REF }).priority).toBe(priority);
  });

  it("leaves unknown ! words, #numbers and mid-word symbols alone", () => {
    const r = parseTaskInput("Fix bug #1 now! email a~b", { ref: REF });
    expect(r.priority).toBeUndefined();
    expect(r.tags).toEqual([]);
    expect(r.title).toBe("Fix bug #1 now! email a~b");
  });
});

describe("TickTick serialization", () => {
  it("formats with a colon-less offset", () => {
    expect(formatTickTickDate(new Date(2026, 11, 11, 15, 0, 0))).toBe("2026-12-11T15:00:00-0500");
    expect(formatTickTickDate(new Date(2026, 6, 4, 9, 5, 7))).toBe("2026-07-04T09:05:07-0400"); // DST
  });

  it("parses TickTick timestamps", () => {
    expect(parseTickTickDate("2026-12-11T20:00:00.000+0000")?.toISOString()).toBe("2026-12-11T20:00:00.000Z");
    expect(parseTickTickDate("2026-12-11T15:00:00-0500")?.toISOString()).toBe("2026-12-11T20:00:00.000Z");
    expect(parseTickTickDate(undefined)).toBeUndefined();
    expect(parseTickTickDate("garbage")).toBeUndefined();
  });

  it("builds fields for a timed task", () => {
    expect(toTickTickDateFields(when("tomorrow 3pm"), "America/New_York")).toEqual({
      startDate: "2026-12-11T15:00:00-0500",
      dueDate: "2026-12-11T15:00:00-0500",
      isAllDay: false,
      timeZone: "America/New_York",
    });
  });

  it("builds fields for an all-day task", () => {
    expect(toTickTickDateFields(when("friday"), "America/New_York")).toEqual({
      startDate: "2026-12-11T00:00:00-0500",
      dueDate: "2026-12-11T00:00:00-0500",
      isAllDay: true,
      timeZone: "America/New_York",
    });
  });

  it("builds fields for a timed range", () => {
    const f = toTickTickDateFields(when("tue 2pm to 3:30pm"));
    expect(f.startDate).toBe("2026-12-15T14:00:00-0500");
    expect(f.dueDate).toBe("2026-12-15T15:30:00-0500");
  });

  it("round-trips an all-day range (exclusive end)", () => {
    const f = toTickTickDateFields(when("dec 20 - dec 23"));
    expect(f.dueDate).toBe("2026-12-24T00:00:00-0500");
    const back = fromTickTickFields(f);
    expect(fmt(back?.start)).toBe("2026-12-20 00:00");
    expect(fmt(back?.end)).toBe("2026-12-23 00:00");
  });

  it("reads a single all-day task back without an end", () => {
    const back = fromTickTickFields({
      startDate: "2026-12-11T05:00:00.000+0000",
      dueDate: "2026-12-11T05:00:00.000+0000",
      isAllDay: true,
    });
    expect(fmt(back?.start)).toBe("2026-12-11 00:00");
    expect(back?.end).toBeUndefined();
  });
});

describe("describeDate", () => {
  it("labels relative days", () => {
    expect(describeDate(when("tomorrow 3pm"), REF, "en-US")).toBe("Tomorrow, Fri Dec 11 · 3:00 PM");
    expect(describeDate(when("today"), REF, "en-US")).toBe("Today, Thu Dec 10 (all day)");
    expect(describeDate(when("tue 2pm to 3:30pm"), REF, "en-US")).toBe("Tue, Dec 15 · 2:00 PM – 3:30 PM");
    expect(describeDate(when("jan 5"), REF, "en-US")).toBe("Tue, Jan 5, 2027 (all day)");
  });
});

describe("helpers", () => {
  it("recognises clear-date keywords", () => {
    expect(isClearDateKeyword("none")).toBe(true);
    expect(isClearDateKeyword(" No Date ")).toBe(true);
    expect(isClearDateKeyword("tomorrow")).toBe(false);
  });

  it("matches list tokens to projects", () => {
    const projects = [{ name: "🏠 Home" }, { name: "Side Projects" }, { name: "Work" }];
    expect(findProjectByToken("home", projects)?.name).toBe("🏠 Home");
    expect(findProjectByToken("side-projects", projects)?.name).toBe("Side Projects");
    expect(findProjectByToken("sidep", projects)?.name).toBe("Side Projects");
    expect(findProjectByToken("wor", projects)?.name).toBe("Work");
    expect(findProjectByToken("nope", projects)).toBeUndefined();
  });
});
