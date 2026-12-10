import {
  Action,
  ActionPanel,
  Form,
  Icon,
  open,
  popToRoot,
  showHUD,
  showToast,
  Toast,
  useNavigation,
} from "@raycast/api";
import { useMemo, useState } from "react";
import { createTask, INBOX_ID } from "../api/endpoints";
import { getPrefs, hosts } from "../api/preferences";
import { PRIORITY_LABELS, type Priority, type Task } from "../api/types";
import type { TasksController } from "../hooks/useTasks";
import { useProjects } from "../hooks/useProjects";
import {
  describeDate,
  findProjectByToken,
  isClearDateKeyword,
  parseTaskInput,
  parseWhen,
  type ParsedDate,
} from "../utils/natural-date";
import { dateFieldsForCreate, taskDate, taskNotes, taskUrl, withDate } from "../utils/task-helpers";
import { asPriority } from "./display";

type Props =
  | { mode: "create"; initialTitle?: string; initialProjectId?: string; onCreated?: (task: Task) => void }
  | { mode: "edit"; task: Task; controller: TasksController };

const WHEN_PLACEHOLDER = "e.g. tomorrow 3pm, next fri, in 2 hours, dec 20 9-10am, eod";

export function TaskForm(props: Props) {
  const isEdit = props.mode === "edit";
  const existing = isEdit ? props.task : undefined;
  const { pop } = useNavigation();
  const { data: projects = [], isLoading: projectsLoading } = useProjects();

  const [title, setTitle] = useState(existing?.title ?? (props.mode === "create" ? (props.initialTitle ?? "") : ""));
  const [when, setWhen] = useState("");
  const [notes, setNotes] = useState(existing ? taskNotes(existing) : "");
  const [projectId, setProjectId] = useState(
    props.mode === "create" ? (props.initialProjectId ?? INBOX_ID) : (existing?.projectId ?? INBOX_ID),
  );
  const [priority, setPriority] = useState<string>(String(asPriority(existing?.priority)));
  const [smart, setSmart] = useState(!isEdit);
  const [keepDateText, setKeepDateText] = useState(false);
  const [titleError, setTitleError] = useState<string | undefined>();

  // --- live parsing ---------------------------------------------------------
  const parsedTitle = useMemo(
    () => (smart ? parseTaskInput(title, { stripDate: !keepDateText }) : { title: title.trim(), tags: [] as string[] }),
    [title, smart, keepDateText],
  );

  /** undefined = no input, null = clear date, "invalid" = couldn't parse */
  const parsedWhen = useMemo((): ParsedDate | null | "invalid" | undefined => {
    if (!when.trim()) return undefined;
    if (isClearDateKeyword(when)) return null;
    return parseWhen(when) ?? "invalid";
  }, [when]);

  const listToken = "listToken" in parsedTitle ? parsedTitle.listToken : undefined;
  const tokenProject = listToken ? findProjectByToken(listToken, projects) : undefined;
  const effectiveProjectId = tokenProject?.id ?? projectId;

  const tokenPriority = "priority" in parsedTitle ? parsedTitle.priority : undefined;
  const effectivePriority: Priority = tokenPriority ?? asPriority(Number(priority));

  const titleDate = "date" in parsedTitle ? parsedTitle.date : undefined;
  // The "When" field wins over a date found in the title. In edit mode, nothing typed = keep the current date.
  const dateChoice: ParsedDate | null | undefined =
    parsedWhen === "invalid" ? undefined : parsedWhen !== undefined ? parsedWhen : titleDate;
  const displayDate = dateChoice === undefined && existing ? taskDate(existing) : (dateChoice ?? undefined);

  const tags = useMemo(() => {
    const all = [...(existing?.tags ?? []), ...parsedTitle.tags];
    return [...new Set(all.map((t) => t.toLowerCase()))];
  }, [existing, parsedTitle.tags]);

  const finalTitle = parsedTitle.title || (smart ? title.trim() : "");

  const previewLines = [
    `Title:   ${finalTitle || "—"}`,
    `When:   ${displayDate ? describeDate(displayDate) : dateChoice === null ? "No date (will be cleared)" : "No date"}`,
  ];
  if (!isEdit) {
    const listName = projects.find((p) => p.id === effectiveProjectId)?.name ?? "Inbox";
    previewLines.push(
      `List:      ${listName}${listToken && !tokenProject ? `   (no list matches "~${listToken}")` : ""}`,
    );
  }
  previewLines.push(
    `Priority: ${PRIORITY_LABELS[effectivePriority]}${tags.length ? `   Tags: ${tags.map((t) => `#${t}`).join(" ")}` : ""}`,
  );

  // --- submit -----------------------------------------------------------------
  async function handleSubmit() {
    if (!finalTitle) {
      setTitleError("A title is required");
      return;
    }
    if (parsedWhen === "invalid") return;

    const addReminder = getPrefs().addReminder !== false;

    if (props.mode === "edit") {
      let next: Task = {
        ...props.task,
        title: finalTitle,
        content: notes,
        priority: effectivePriority,
        tags,
      };
      if (dateChoice !== undefined) next = withDate(next, dateChoice, addReminder);
      const saved = await props.controller.update(next);
      if (saved) pop();
      return;
    }

    const toast = await showToast({ style: Toast.Style.Animated, title: "Creating task…" });
    try {
      const created = await createTask({
        title: finalTitle,
        projectId: effectiveProjectId,
        content: notes.trim() || undefined,
        priority: effectivePriority,
        tags: tags.length ? tags : undefined,
        ...dateFieldsForCreate(dateChoice ?? undefined, addReminder),
      });
      const summary = `${finalTitle}${dateChoice ? ` · ${describeDate(dateChoice)}` : ""}`;
      if (props.onCreated) {
        toast.style = Toast.Style.Success;
        toast.title = "Task created";
        toast.message = summary;
        toast.primaryAction = {
          title: "Open in TickTick",
          onAction: () => open(taskUrl(hosts().webBase, created)),
        };
        props.onCreated(created);
        pop();
      } else {
        await toast.hide();
        await showHUD(`✅ Created: ${summary}`);
        await popToRoot({ clearSearchBar: true });
      }
    } catch (error) {
      toast.style = Toast.Style.Failure;
      toast.title = "Couldn't create task";
      toast.message = error instanceof Error ? error.message : String(error);
    }
  }

  return (
    <Form
      isLoading={projectsLoading}
      navigationTitle={isEdit ? "Edit Task" : "Create Task"}
      actions={
        <ActionPanel>
          <Action.SubmitForm
            title={isEdit ? "Save Task" : "Create Task"}
            icon={isEdit ? Icon.Checkmark : Icon.Plus}
            onSubmit={handleSubmit}
          />
        </ActionPanel>
      }
    >
      <Form.TextField
        id="title"
        title="Task"
        placeholder={smart ? "Pay rent next Friday at 9am !high ~Home #bills" : "Task title"}
        value={title}
        error={titleError}
        autoFocus
        onChange={(v) => {
          setTitle(v);
          if (titleError) setTitleError(undefined);
        }}
      />
      <Form.TextField
        id="when"
        title="When"
        placeholder={isEdit ? `Leave empty to keep. ${WHEN_PLACEHOLDER}, or "none"` : WHEN_PLACEHOLDER}
        value={when}
        error={parsedWhen === "invalid" ? "Couldn't understand that date" : undefined}
        onChange={setWhen}
        info='Natural language. Overrides any date typed in the title. Type "none" to remove the date.'
      />
      <Form.Description title="Preview" text={previewLines.join("\n")} />
      <Form.Separator />
      {!isEdit && (
        <Form.Dropdown
          id="projectId"
          title="List"
          value={projectId}
          onChange={setProjectId}
          info={tokenProject ? `Overridden by ~${listToken} in the title` : undefined}
        >
          {(projects.length ? projects : [{ id: INBOX_ID, name: "Inbox", isInbox: true }]).map((p) => (
            <Form.Dropdown.Item key={p.id} value={p.id} title={p.name} icon={p.isInbox ? Icon.Tray : Icon.List} />
          ))}
        </Form.Dropdown>
      )}
      <Form.Dropdown
        id="priority"
        title="Priority"
        value={priority}
        onChange={setPriority}
        info={tokenPriority !== undefined ? "Overridden by a !priority token in the title" : undefined}
      >
        {([5, 3, 1, 0] as Priority[]).map((p) => (
          <Form.Dropdown.Item key={p} value={String(p)} title={PRIORITY_LABELS[p]} />
        ))}
      </Form.Dropdown>
      <Form.TextArea id="notes" title="Notes" placeholder="Optional details" value={notes} onChange={setNotes} />
      <Form.Separator />
      <Form.Checkbox
        id="smart"
        title="Smart Title"
        label="Detect dates, !priority, ~list and #tags in the title"
        value={smart}
        onChange={setSmart}
      />
      {smart && (
        <Form.Checkbox
          id="keepDateText"
          label="Keep the date words in the title"
          value={keepDateText}
          onChange={setKeepDateText}
        />
      )}
    </Form>
  );
}
