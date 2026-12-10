import { Action, ActionPanel, Icon, Keyboard, List } from "@raycast/api";
import { useMemo, useState } from "react";
import type { Project, Task } from "../api/types";
import { useTasks, type TasksController } from "../hooks/useTasks";
import { BUCKET_TITLES, bucketOf, groupTasks } from "../utils/task-helpers";
import { TaskForm } from "./TaskForm";
import { TaskListItem } from "./TaskListItem";

type Filter = "all" | "due" | "overdue" | "week" | "nodate" | "high" | `project:${string}`;

function matches(task: Task, filter: Filter, controller: TasksController, now: Date): boolean {
  if (filter === "all") return true;
  if (filter === "high") return (task.priority ?? 0) >= 5;
  if (filter.startsWith("project:")) return controller.projectOf(task)?.id === filter.slice("project:".length);
  const bucket = bucketOf(task, now);
  switch (filter) {
    case "due":
      return bucket === "overdue" || bucket === "today";
    case "overdue":
      return bucket === "overdue";
    case "week":
      return bucket !== "later" && bucket !== "nodate";
    case "nodate":
      return bucket === "nodate";
  }
  return true;
}

function FilterDropdown({
  projects,
  onChange,
  storageKey,
}: {
  projects: Project[];
  onChange: (f: Filter) => void;
  storageKey: string;
}) {
  return (
    <List.Dropdown tooltip="Filter Tasks" storeValue id={storageKey} onChange={(v) => onChange(v as Filter)}>
      <List.Dropdown.Section title="Views">
        <List.Dropdown.Item title="All Tasks" value="all" icon={Icon.List} />
        <List.Dropdown.Item title="Today & Overdue" value="due" icon={Icon.Sun} />
        <List.Dropdown.Item title="Overdue" value="overdue" icon={Icon.ExclamationMark} />
        <List.Dropdown.Item title="Next 7 Days" value="week" icon={Icon.Calendar} />
        <List.Dropdown.Item title="No Date" value="nodate" icon={Icon.Tray} />
        <List.Dropdown.Item title="High Priority" value="high" icon={Icon.Flag} />
      </List.Dropdown.Section>
      <List.Dropdown.Section title="Lists">
        {projects.map((p) => (
          <List.Dropdown.Item
            key={p.id}
            title={p.name}
            value={`project:${p.id}`}
            icon={p.isInbox ? Icon.Tray : { source: Icon.Dot, tintColor: p.color || undefined }}
          />
        ))}
      </List.Dropdown.Section>
    </List.Dropdown>
  );
}

export function TaskList({ mode }: { mode: "complete" | "search" }) {
  const controller = useTasks();
  const [filter, setFilter] = useState<Filter>("all");
  const [showDetail, setShowDetail] = useState(mode === "search");
  const [searchText, setSearchText] = useState("");
  const now = useMemo(() => new Date(), [controller.tasks]);

  const visible = controller.tasks.filter((t) => matches(t, filter, controller, now));
  const groups = groupTasks(visible, now);

  return (
    <List
      isLoading={controller.isLoading}
      isShowingDetail={showDetail && visible.length > 0}
      onSearchTextChange={setSearchText}
      searchBarPlaceholder={mode === "complete" ? "Pick a task to complete…" : "Search titles, notes, lists, #tags…"}
      searchBarAccessory={
        <FilterDropdown projects={controller.projects} onChange={setFilter} storageKey={`ticktick-filter-${mode}`} />
      }
    >
      {groups.map(({ bucket, tasks }) => (
        <List.Section key={bucket} title={BUCKET_TITLES[bucket]} subtitle={String(tasks.length)}>
          {tasks.map((task) => (
            <TaskListItem
              key={task.id}
              task={task}
              controller={controller}
              now={now}
              isShowingDetail={showDetail}
              onToggleDetail={() => setShowDetail((v) => !v)}
            />
          ))}
        </List.Section>
      ))}
      <List.EmptyView
        icon={Icon.CheckCircle}
        title={controller.isLoading ? "Loading tasks…" : "Nothing here"}
        description={controller.isLoading ? undefined : "No open tasks match. Press Enter to create one."}
        actions={
          <ActionPanel>
            <Action.Push
              title="New Task"
              icon={Icon.Plus}
              target={<TaskForm mode="create" initialTitle={searchText} onCreated={() => controller.revalidate()} />}
            />
            <Action
              title="Refresh"
              icon={Icon.ArrowClockwise}
              shortcut={Keyboard.Shortcut.Common.Refresh}
              onAction={controller.revalidate}
            />
          </ActionPanel>
        }
      />
    </List>
  );
}
