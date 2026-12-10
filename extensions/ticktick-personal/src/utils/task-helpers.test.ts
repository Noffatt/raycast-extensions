import { describe, expect, it } from "vitest";
import type { Task } from "../api/types";
import { parseWhen } from "./natural-date";
import { ALL_DAY_REMINDER, bucketOf, groupTasks, moveToDay, TIMED_REMINDER, withDate } from "./task-helpers";

const NOW = new Date(2026, 11, 10, 10, 30, 0); // Thu Dec 10 2026, 10:30 AM (America/New_York)

const task = (id: string, extra: Partial<Task> = {}): Task => ({ id, projectId: "p1", title: id, ...extra });

describe("bucketOf", () => {
  it.each([
    [
      "timed earlier today → overdue",
      { dueDate: "2026-12-10T09:00:00-0500", startDate: "2026-12-10T09:00:00-0500" },
      "overdue",
    ],
    [
      "timed later today → today",
      { dueDate: "2026-12-10T15:00:00-0500", startDate: "2026-12-10T15:00:00-0500" },
      "today",
    ],
    ["all-day today → today (not overdue)", { dueDate: "2026-12-10T00:00:00-0500", isAllDay: true }, "today"],
    ["all-day yesterday → overdue", { dueDate: "2026-12-09T00:00:00-0500", isAllDay: true }, "overdue"],
    ["tomorrow", { dueDate: "2026-12-11T00:00:00-0500", isAllDay: true }, "tomorrow"],
    ["in 5 days", { dueDate: "2026-12-15T12:00:00-0500" }, "upcoming"],
    ["in 3 weeks", { dueDate: "2026-12-31T12:00:00-0500" }, "later"],
    ["no date", {}, "nodate"],
  ] as Array<[string, Partial<Task>, string]>)("%s", (_, fields, expected) => {
    expect(bucketOf(task("t", fields), NOW)).toBe(expected);
  });
});

describe("groupTasks", () => {
  it("orders sections and sorts by date then priority", () => {
    const groups = groupTasks(
      [
        task("nodate"),
        task("today-low", { dueDate: "2026-12-10T16:00:00-0500", priority: 1 }),
        task("today-high", { dueDate: "2026-12-10T16:00:00-0500", priority: 5 }),
        task("overdue", { dueDate: "2026-12-08T00:00:00-0500", isAllDay: true }),
      ],
      NOW,
    );
    expect(groups.map((g) => g.bucket)).toEqual(["overdue", "today", "nodate"]);
    expect(groups[1].tasks.map((t) => t.id)).toEqual(["today-high", "today-low"]);
  });
});

describe("moveToDay", () => {
  it("keeps the time and duration of timed tasks", () => {
    const t = task("a", { startDate: "2026-12-10T15:00:00-0500", dueDate: "2026-12-10T16:30:00-0500" });
    const moved = moveToDay(t, new Date(2026, 11, 14));
    expect(moved.isAllDay).toBe(false);
    expect(moved.start.getHours()).toBe(15);
    expect(moved.start.getDate()).toBe(14);
    expect(moved.end?.getHours()).toBe(16);
    expect(moved.end?.getMinutes()).toBe(30);
  });

  it("makes undated tasks all-day", () => {
    const moved = moveToDay(task("a"), new Date(2026, 11, 14, 13, 0));
    expect(moved.isAllDay).toBe(true);
    expect(moved.start.getHours()).toBe(0);
  });
});

describe("withDate", () => {
  it("adds a default reminder that follows the date type", () => {
    const timed = withDate(task("a"), parseWhen("tomorrow 3pm", NOW)!, true);
    expect(timed.reminders).toEqual([TIMED_REMINDER]);
    expect(timed.isAllDay).toBe(false);
    const allDay = withDate(timed, parseWhen("friday", NOW)!, true);
    expect(allDay.reminders).toEqual([ALL_DAY_REMINDER]);
    expect(allDay.isAllDay).toBe(true);
  });

  it("keeps custom reminders", () => {
    const t = withDate(task("a", { reminders: ["TRIGGER:-PT30M"] }), parseWhen("tomorrow 3pm", NOW)!, true);
    expect(t.reminders).toEqual(["TRIGGER:-PT30M"]);
  });

  it("clears the date", () => {
    const t = withDate(task("a", { dueDate: "x", startDate: "x", reminders: [TIMED_REMINDER] }), null, true);
    expect(t.dueDate).toBeNull();
    expect(t.startDate).toBeNull();
    expect(t.reminders).toEqual([]);
  });
});
