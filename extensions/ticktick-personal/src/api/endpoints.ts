import { mapLimit, request, TickTickError } from "./client";
import type { CreateTaskInput, Project, ProjectData, Task, TasksSnapshot } from "./types";

export const INBOX_ID = "inbox";

export function isInboxId(projectId: string | undefined): boolean {
  return !!projectId && projectId.toLowerCase().startsWith("inbox");
}

export async function getProjects(): Promise<Project[]> {
  const projects = (await request<Project[]>("/project")) ?? [];
  return projects.filter((p) => !p.closed);
}

export function getProjectData(projectId: string): Promise<ProjectData> {
  return request<ProjectData>(`/project/${encodeURIComponent(projectId)}/data`);
}

/** Projects including an Inbox entry first (the Open API's /project list omits it). */
export async function getProjectsWithInbox(): Promise<Project[]> {
  const projects = await getProjects();
  return [{ id: INBOX_ID, name: "Inbox", isInbox: true }, ...projects];
}

/** Fetch every open task across the Inbox and all lists. */
export async function getAllTasks(): Promise<TasksSnapshot> {
  const projects = await getProjects();
  const targets = [INBOX_ID, ...projects.map((p) => p.id)];

  const results = await mapLimit(targets, 4, async (id) => {
    try {
      return await getProjectData(id);
    } catch (error) {
      if (error instanceof TickTickError && error.status === 401) throw error;
      console.error(`Failed to load project ${id}`, error);
      return undefined;
    }
  });

  const inboxData = results[0];
  const inboxId = inboxData?.project?.id ?? inboxData?.tasks?.[0]?.projectId ?? INBOX_ID;
  const inbox: Project = { id: inboxId, name: "Inbox", isInbox: true };

  const tasks = results.flatMap((r) => r?.tasks ?? []).filter((t) => t.status !== 2);
  return { projects: [inbox, ...projects], tasks };
}

export function createTask(input: CreateTaskInput): Promise<Task> {
  const body: CreateTaskInput = { ...input };
  if (!body.projectId || isInboxId(body.projectId)) delete body.projectId; // no projectId → Inbox
  return request<Task>("/task", { method: "POST", body: JSON.stringify(body) });
}

/** Update a task. Send the full task object; TickTick requires `id` and `projectId`. */
export function updateTask(task: Task): Promise<Task> {
  return request<Task>(`/task/${encodeURIComponent(task.id)}`, { method: "POST", body: JSON.stringify(task) });
}

export async function completeTask(task: Pick<Task, "id" | "projectId">): Promise<void> {
  await request<void>(`/project/${encodeURIComponent(task.projectId)}/task/${encodeURIComponent(task.id)}/complete`, {
    method: "POST",
  });
}

export async function deleteTask(task: Pick<Task, "id" | "projectId">): Promise<void> {
  await request<void>(`/project/${encodeURIComponent(task.projectId)}/task/${encodeURIComponent(task.id)}`, {
    method: "DELETE",
  });
}
