import { Color, Icon, type Image, type List } from "@raycast/api";
import type { Project, Task } from "../api/types";
import { PRIORITY_LABELS, type Priority } from "../api/types";
import { describeDate, shortDateLabel } from "../utils/natural-date";
import { bucketOf, taskDate } from "../utils/task-helpers";

export const PRIORITY_COLORS: Record<Priority, Color> = {
  0: Color.SecondaryText,
  1: Color.Blue,
  3: Color.Orange,
  5: Color.Red,
};

export function asPriority(value: number | undefined): Priority {
  return value === 1 || value === 3 || value === 5 ? value : 0;
}

export function priorityIcon(priority: number | undefined): Image.ImageLike {
  const p = asPriority(priority);
  return { source: Icon.Circle, tintColor: PRIORITY_COLORS[p] };
}

export function priorityLabel(priority: number | undefined): string {
  return PRIORITY_LABELS[asPriority(priority)];
}

export function dateAccessory(task: Task, now: Date): List.Item.Accessory | undefined {
  const date = taskDate(task);
  if (!date) return undefined;
  const bucket = bucketOf(task, now);
  const color = bucket === "overdue" ? Color.Red : bucket === "today" ? Color.Green : undefined;
  return {
    text: { value: shortDateLabel(date, now), color },
    icon: task.repeatFlag ? Icon.Repeat : Icon.Calendar,
    tooltip: describeDate(date, now),
  };
}

export function projectAccessory(project: Project | undefined): List.Item.Accessory {
  return {
    tag: { value: project?.name ?? "Unknown list", color: project?.color || Color.SecondaryText },
    icon: project?.isInbox ? Icon.Tray : undefined,
  };
}
