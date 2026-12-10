import { Action, ActionPanel, Form, Icon, useNavigation } from "@raycast/api";
import { useState } from "react";
import { getPrefs } from "../api/preferences";
import type { Task } from "../api/types";
import type { TasksController } from "../hooks/useTasks";
import { describeDate, isClearDateKeyword, parseWhen } from "../utils/natural-date";
import { taskDate, withDate } from "../utils/task-helpers";

export function RescheduleForm({ task, controller }: { task: Task; controller: TasksController }) {
  const { pop } = useNavigation();
  const [when, setWhen] = useState("");
  const [error, setError] = useState<string | undefined>();

  const current = taskDate(task);
  const clearing = isClearDateKeyword(when);
  const parsed = when.trim() && !clearing ? parseWhen(when) : undefined;
  const invalid = !!when.trim() && !clearing && !parsed;

  const preview = clearing
    ? "No date (will be cleared)"
    : parsed
      ? describeDate(parsed)
      : when.trim()
        ? "—"
        : "Type a date or time…";

  async function handleSubmit() {
    if (!when.trim()) {
      setError("Type when this task should be due");
      return;
    }
    if (invalid) return;
    const next = withDate(task, clearing ? null : parsed!, getPrefs().addReminder !== false);
    const saved = await controller.update(next, clearing ? "Date cleared" : `Rescheduled to ${preview}`);
    if (saved) pop();
  }

  return (
    <Form
      navigationTitle="Reschedule Task"
      actions={
        <ActionPanel>
          <Action.SubmitForm title="Reschedule" icon={Icon.Calendar} onSubmit={handleSubmit} />
        </ActionPanel>
      }
    >
      <Form.Description title="Task" text={task.title} />
      <Form.Description title="Currently" text={current ? describeDate(current) : "No date"} />
      <Form.TextField
        id="when"
        title="New Date"
        placeholder='e.g. tomorrow 9am, next mon, in 3 days, fri 2-3pm, or "none"'
        value={when}
        autoFocus
        error={error ?? (invalid ? "Couldn't understand that date" : undefined)}
        onChange={(v) => {
          setWhen(v);
          setError(undefined);
        }}
      />
      <Form.Description title="Preview" text={preview} />
    </Form>
  );
}
