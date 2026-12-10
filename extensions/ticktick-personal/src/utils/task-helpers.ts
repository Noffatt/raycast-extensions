import type { Task } from "../api/types";
import { addDays, fromTickTickFields, startOfDay, toTickTickDateFields, type ParsedDate } from "./natural-date";

export const TIMED_REMINDER = "TRIGGER:PT0S"; // at the due time
export const ALL_DAY_REMINDER = "TRIGGER:P0DT9H0M0S"; // 9:00 AM on the day

export type Bucket = "overdue" | "today" | "tomorrow" | "upcoming" | "later" | "nodate";

export const BUCKET_TITLES: Record<Bucket, string> = {
  overdue: "Overdue",
  today: "Today",
  tomorrow: "Tomorrow",
  upcoming: "Next 7 Days",
  later: "Later",
  nodate: "No Date",
};

export const BUCKET_ORDER: Bucket[] = ["overdue", "today", "tomorrow", "upcoming", "later", "nodate"];

export function taskDate(task: Task): ParsedDate | undefined {
  return fromTickTickFields(task);
}

/** The moment a task becomes overdue: due time for timed tasks, end of the day for all-day tasks. */
function deadline(date: ParsedDate): Date {
  const last = date.end ?? date.start;
  return date.isAllDay ? addDays(startOfDay(last), 1) : last;
}

export function bucketOf(task: Task, now: Date = new Date()): Bucket {
  const date = taskDate(task);
  if (!date) return "nodate";
  if (deadline(date).getTime() <= now.getTime()) return "overdue";
  const today = startOfDay(now).getTime();
  const day = startOfDay(date.start).getTime();
  // A multi-day range that started earlier and is still running counts as today.
  if (day <= today) return "today";
  if (day === addDays(new Date(today), 1).getTime()) return "tomorrow";
  if (day < addDays(new Date(today), 8).getTime()) return "upcoming";
  return "later";
}

/** Sort by date (no date last), then priority (high first), then TickTick's own order. */
export function compareTasks(a: Task, b: Task): number {
  const da = taskDate(a);
  const db = taskDate(b);
  if (da && db) {
    // all-day tasks sort before timed tasks on the same day
    const ka = da.isAllDay ? startOfDay(da.start).getTime() - 1 : da.start.getTime();
    const kb = db.isAllDay ? startOfDay(db.start).getTime() - 1 : db.start.getTime();
    if (ka !== kb) return ka - kb;
  } else if (da || db) {
    return da ? -1 : 1;
  }
  const pa = a.priority ?? 0;
  const pb = b.priority ?? 0;
  if (pa !== pb) return pb - pa;
  return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
}

export function groupTasks(tasks: Task[], now: Date = new Date()): Array<{ bucket: Bucket; tasks: Task[] }> {
  const groups = new Map<Bucket, Task[]>();
  for (const task of [...tasks].sort(compareTasks)) {
    const b = bucketOf(task, now);
    groups.set(b, [...(groups.get(b) ?? []), task]);
  }
  return BUCKET_ORDER.filter((b) => groups.has(b)).map((bucket) => ({ bucket, tasks: groups.get(bucket)! }));
}

export function defaultReminders(isAllDay: boolean, enabled: boolean): string[] {
  if (!enabled) return [];
  return [isAllDay ? ALL_DAY_REMINDER : TIMED_REMINDER];
}

/** Date + reminder fields for creating a task. */
export function dateFieldsForCreate(parsed: ParsedDate | undefined, addReminder: boolean) {
  if (!parsed) return {};
  return { ...toTickTickDateFields(parsed), reminders: defaultReminders(parsed.isAllDay, addReminder) };
}

/**
 * Return a copy of `task` rescheduled to `parsed` (or with its date cleared when `parsed` is null).
 * Custom reminders are kept; reminders this extension adds by default follow the new date type.
 */
export function withDate(task: Task, parsed: ParsedDate | null, addReminder: boolean): Task {
  const existing = task.reminders ?? [];
  const onlyDefaults = existing.every((r) => r === TIMED_REMINDER || r === ALL_DAY_REMINDER);
  if (!parsed) {
    return { ...task, startDate: null, dueDate: null, isAllDay: false, reminders: [] };
  }
  return {
    ...task,
    ...toTickTickDateFields(parsed),
    reminders: onlyDefaults ? defaultReminders(parsed.isAllDay, addReminder) : existing,
  };
}

/**
 * Move a task to another day, keeping its time of day (and duration) if it's a timed task.
 * Untimed tasks become all-day on that day.
 */
export function moveToDay(task: Task, day: Date): ParsedDate {
  const current = taskDate(task);
  const target = startOfDay(day);
  if (!current || current.isAllDay) return { start: target, isAllDay: true, text: "" };
  const start = new Date(target);
  start.setHours(current.start.getHours(), current.start.getMinutes(), 0, 0);
  const end = current.end ? new Date(start.getTime() + (current.end.getTime() - current.start.getTime())) : undefined;
  return { start, end, isAllDay: false, text: "" };
}

export function taskUrl(webBase: string, task: Pick<Task, "id" | "projectId">): string {
  return `${webBase}/#p/${task.projectId}/tasks/${task.id}`;
}

/** Plain-text notes for a task (TickTick uses `content`, checklist tasks may use `desc`). */
export function taskNotes(task: Task): string {
  return (task.content || task.desc || "").trim();
}
