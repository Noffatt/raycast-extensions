import { Action, ActionPanel, Icon, Keyboard, List } from "@raycast/api";
import { getPrefs, hosts } from "../api/preferences";
import { PRIORITY_LABELS, type Priority, type Task } from "../api/types";
import type { TasksController } from "../hooks/useTasks";
import { addDays, startOfDay } from "../utils/natural-date";
import { moveToDay, taskNotes, taskUrl, withDate } from "../utils/task-helpers";
import { dateAccessory, priorityIcon, PRIORITY_COLORS, projectAccessory } from "./display";
import { RescheduleForm } from "./RescheduleForm";
import { TaskDetail } from "./TaskDetail";
import { TaskForm } from "./TaskForm";

interface Props {
  task: Task;
  controller: TasksController;
  now: Date;
  isShowingDetail: boolean;
  onToggleDetail: () => void;
}

function nextWeekday(now: Date, weekday: number): Date {
  const d = startOfDay(now);
  const ahead = (weekday - d.getDay() + 7) % 7 || 7;
  return addDays(d, ahead);
}

export function TaskListItem({ task, controller, now, isShowingDetail, onToggleDetail }: Props) {
  const project = controller.projectOf(task);
  const notes = taskNotes(task);
  const addReminder = getPrefs().addReminder !== false;

  const quickDays: Array<{ title: string; day: Date; icon: Icon }> = [
    { title: "Today", day: now, icon: Icon.Sun },
    { title: "Tomorrow", day: addDays(now, 1), icon: Icon.Sunrise },
    { title: "This Weekend", day: now.getDay() === 6 ? now : nextWeekday(now, 6), icon: Icon.Mountain },
    { title: "Next Week", day: nextWeekday(now, 1), icon: Icon.Calendar },
  ];

  const accessories: List.Item.Accessory[] = [];
  if (!isShowingDetail) {
    if (task.items?.length) {
      const done = task.items.filter((i) => i.status === 1).length;
      accessories.push({ icon: Icon.BulletPoints, text: `${done}/${task.items.length}`, tooltip: "Checklist" });
    }
    if (notes) accessories.push({ icon: Icon.Text, tooltip: notes.slice(0, 200) });
    for (const tag of task.tags ?? []) accessories.push({ tag: `#${tag}` });
    accessories.push(projectAccessory(project));
  }
  const date = dateAccessory(task, now);
  if (date) accessories.push(date);

  return (
    <List.Item
      id={task.id}
      title={task.title || "(untitled)"}
      icon={priorityIcon(task.priority)}
      keywords={[project?.name ?? "", ...(task.tags ?? []), ...notes.split(/\s+/).slice(0, 60)].filter(Boolean)}
      accessories={accessories}
      detail={<TaskDetail task={task} project={project} now={now} />}
      actions={
        <ActionPanel title={task.title}>
          <ActionPanel.Section>
            <Action title="Complete Task" icon={Icon.CheckCircle} onAction={() => controller.complete(task)} />
            <Action.Push
              title="Reschedule…"
              icon={Icon.Calendar}
              shortcut={{ modifiers: ["ctrl"], key: "t" }}
              target={<RescheduleForm task={task} controller={controller} />}
            />
            <ActionPanel.Submenu
              title="Quick Reschedule"
              icon={Icon.Clock}
              shortcut={{ modifiers: ["ctrl", "shift"], key: "t" }}
            >
              {quickDays.map(({ title, day, icon }) => (
                <Action
                  key={title}
                  title={title}
                  icon={icon}
                  onAction={() =>
                    controller.update(
                      withDate(task, moveToDay(task, day), addReminder),
                      `Moved to ${title.toLowerCase()}`,
                    )
                  }
                />
              ))}
              <Action
                title="Clear Date"
                icon={Icon.XMarkCircle}
                onAction={() => controller.update(withDate(task, null, addReminder), "Date cleared")}
              />
            </ActionPanel.Submenu>
            <Action.Push
              title="Edit Task"
              icon={Icon.Pencil}
              shortcut={Keyboard.Shortcut.Common.Edit}
              target={<TaskForm mode="edit" task={task} controller={controller} />}
            />
            <ActionPanel.Submenu
              title="Set Priority"
              icon={Icon.Exclamationmark}
              shortcut={{ modifiers: ["ctrl", "shift"], key: "p" }}
            >
              {([5, 3, 1, 0] as Priority[]).map((p) => (
                <Action
                  key={p}
                  title={PRIORITY_LABELS[p]}
                  icon={{ source: Icon.Circle, tintColor: PRIORITY_COLORS[p] }}
                  onAction={() => controller.update({ ...task, priority: p }, `Priority: ${PRIORITY_LABELS[p]}`)}
                />
              ))}
            </ActionPanel.Submenu>
          </ActionPanel.Section>
          <ActionPanel.Section>
            <Action
              title={isShowingDetail ? "Hide Details" : "Show Details"}
              icon={Icon.Sidebar}
              shortcut={{ modifiers: ["ctrl"], key: "i" }}
              onAction={onToggleDetail}
            />
            <Action.OpenInBrowser
              title="Open in TickTick"
              url={taskUrl(hosts().webBase, task)}
              shortcut={Keyboard.Shortcut.Common.Open}
            />
            <Action.CopyToClipboard title="Copy Title" content={task.title} shortcut={Keyboard.Shortcut.Common.Copy} />
            <Action.Push
              title="New Task"
              icon={Icon.Plus}
              shortcut={Keyboard.Shortcut.Common.New}
              target={<TaskForm mode="create" onCreated={() => controller.revalidate()} />}
            />
            <Action
              title="Refresh"
              icon={Icon.ArrowClockwise}
              shortcut={Keyboard.Shortcut.Common.Refresh}
              onAction={controller.revalidate}
            />
          </ActionPanel.Section>
          <ActionPanel.Section>
            <Action
              title="Delete Task"
              icon={Icon.Trash}
              style={Action.Style.Destructive}
              shortcut={Keyboard.Shortcut.Common.Remove}
              onAction={() => controller.remove(task)}
            />
          </ActionPanel.Section>
        </ActionPanel>
      }
    />
  );
}
