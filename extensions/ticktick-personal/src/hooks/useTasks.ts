import { Alert, confirmAlert, Icon, showToast, Toast } from "@raycast/api";
import { useCachedPromise } from "@raycast/utils";
import { useMemo } from "react";
import { completeTask, deleteTask, getAllTasks, isInboxId, updateTask } from "../api/endpoints";
import type { Project, Task, TasksSnapshot } from "../api/types";

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function useTasks() {
  const { data, isLoading, revalidate, mutate } = useCachedPromise(getAllTasks, [], {
    keepPreviousData: true,
    failureToastOptions: { title: "Couldn't load TickTick tasks" },
  });

  const projects = useMemo(() => data?.projects ?? [], [data]);
  const tasks = useMemo(() => data?.tasks ?? [], [data]);
  const projectById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  function projectOf(task: Pick<Task, "projectId">): Project | undefined {
    if (isInboxId(task.projectId)) return projects.find((p) => p.isInbox);
    return projectById.get(task.projectId);
  }

  const replaceTask = (task: Task) => (d: TasksSnapshot | undefined) =>
    d && { ...d, tasks: d.tasks.map((t) => (t.id === task.id ? task : t)) };
  const dropTask = (task: Task) => (d: TasksSnapshot | undefined) =>
    d && { ...d, tasks: d.tasks.filter((t) => t.id !== task.id) };

  async function complete(task: Task) {
    const toast = await showToast({ style: Toast.Style.Animated, title: "Completing…", message: task.title });
    try {
      await mutate(completeTask(task), {
        optimisticUpdate: dropTask(task),
        // a repeating task spawns its next occurrence, so re-fetch to show it
        shouldRevalidateAfter: !!task.repeatFlag,
      });
      toast.style = Toast.Style.Success;
      toast.title = "Completed";
    } catch (error) {
      toast.style = Toast.Style.Failure;
      toast.title = "Couldn't complete task";
      toast.message = errorMessage(error);
    }
  }

  /** Save a modified task. Returns the server's version, or undefined on failure. */
  async function update(next: Task, successTitle = "Task updated"): Promise<Task | undefined> {
    const toast = await showToast({ style: Toast.Style.Animated, title: "Saving…", message: next.title });
    try {
      const saved = await mutate(updateTask(next), {
        optimisticUpdate: replaceTask(next),
        shouldRevalidateAfter: false,
      });
      const result: Task = { ...next, ...saved };
      await mutate(Promise.resolve(), { optimisticUpdate: replaceTask(result), shouldRevalidateAfter: false });
      if (next.dueDate === null && saved?.dueDate) {
        toast.style = Toast.Style.Failure;
        toast.title = "TickTick kept the date";
        toast.message = "The Open API did not clear the due date. Clear it in the TickTick app instead.";
      } else {
        toast.style = Toast.Style.Success;
        toast.title = successTitle;
      }
      return result;
    } catch (error) {
      toast.style = Toast.Style.Failure;
      toast.title = "Couldn't save task";
      toast.message = errorMessage(error);
      return undefined;
    }
  }

  async function remove(task: Task) {
    const confirmed = await confirmAlert({
      title: "Delete Task?",
      message: `"${task.title}" will be deleted from TickTick.`,
      icon: Icon.Trash,
      primaryAction: { title: "Delete", style: Alert.ActionStyle.Destructive },
    });
    if (!confirmed) return;
    const toast = await showToast({ style: Toast.Style.Animated, title: "Deleting…", message: task.title });
    try {
      await mutate(deleteTask(task), { optimisticUpdate: dropTask(task), shouldRevalidateAfter: false });
      toast.style = Toast.Style.Success;
      toast.title = "Deleted";
    } catch (error) {
      toast.style = Toast.Style.Failure;
      toast.title = "Couldn't delete task";
      toast.message = errorMessage(error);
    }
  }

  return { projects, tasks, isLoading, revalidate, projectOf, complete, update, remove };
}

export type TasksController = ReturnType<typeof useTasks>;
