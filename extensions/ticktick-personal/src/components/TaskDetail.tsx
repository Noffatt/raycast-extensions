import { Color, List } from "@raycast/api";
import type { Project, Task } from "../api/types";
import { describeDate } from "../utils/natural-date";
import { taskDate, taskNotes } from "../utils/task-helpers";
import { asPriority, PRIORITY_COLORS, priorityLabel } from "./display";

function escapeMarkdown(text: string): string {
  return text.replace(/([\\`*_[\]#])/g, "\\$1");
}

export function TaskDetail({ task, project, now }: { task: Task; project: Project | undefined; now: Date }) {
  const date = taskDate(task);
  const notes = taskNotes(task);
  const items = [...(task.items ?? [])].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

  const markdown = [
    `## ${escapeMarkdown(task.title)}`,
    notes || (items.length ? "" : "_No notes_"),
    items.length
      ? `**Checklist (${items.filter((i) => i.status === 1).length}/${items.length})**\n\n` +
        items.map((i) => `- ${i.status === 1 ? "☑" : "☐"} ${escapeMarkdown(i.title)}`).join("\n")
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  return (
    <List.Item.Detail
      markdown={markdown}
      metadata={
        <List.Item.Detail.Metadata>
          <List.Item.Detail.Metadata.TagList title="List">
            <List.Item.Detail.Metadata.TagList.Item
              text={project?.name ?? "Unknown list"}
              color={project?.color || Color.SecondaryText}
            />
          </List.Item.Detail.Metadata.TagList>
          <List.Item.Detail.Metadata.Label title="Due" text={date ? describeDate(date, now) : "No date"} />
          {task.repeatFlag ? (
            <List.Item.Detail.Metadata.Label title="Repeats" text={task.repeatFlag.replace(/^RRULE:/, "")} />
          ) : null}
          <List.Item.Detail.Metadata.TagList title="Priority">
            <List.Item.Detail.Metadata.TagList.Item
              text={priorityLabel(task.priority)}
              color={PRIORITY_COLORS[asPriority(task.priority)]}
            />
          </List.Item.Detail.Metadata.TagList>
          {task.tags?.length ? (
            <List.Item.Detail.Metadata.TagList title="Tags">
              {task.tags.map((tag) => (
                <List.Item.Detail.Metadata.TagList.Item key={tag} text={`#${tag}`} />
              ))}
            </List.Item.Detail.Metadata.TagList>
          ) : null}
        </List.Item.Detail.Metadata>
      }
    />
  );
}
