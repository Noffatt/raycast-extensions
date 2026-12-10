import type { Priority } from "../utils/natural-date";

export type { Priority };

export const PRIORITY_LABELS: Record<Priority, string> = {
  0: "None",
  1: "Low",
  3: "Medium",
  5: "High",
};

export interface Project {
  id: string;
  name: string;
  color?: string;
  closed?: boolean;
  groupId?: string;
  viewMode?: string;
  kind?: string;
  sortOrder?: number;
  /** Set by this extension for the Inbox pseudo-project. */
  isInbox?: boolean;
}

export interface ChecklistItem {
  id: string;
  title: string;
  /** 0 = normal, 1 = completed */
  status: number;
  sortOrder?: number;
  startDate?: string;
  isAllDay?: boolean;
  timeZone?: string;
  completedTime?: string;
}

export interface Task {
  id: string;
  projectId: string;
  title: string;
  content?: string;
  desc?: string;
  isAllDay?: boolean;
  startDate?: string | null;
  dueDate?: string | null;
  timeZone?: string;
  reminders?: string[];
  repeatFlag?: string;
  priority?: number;
  /** 0 = normal, 2 = completed */
  status?: number;
  completedTime?: string;
  sortOrder?: number;
  items?: ChecklistItem[];
  tags?: string[];
  kind?: string;
}

export interface ProjectData {
  project?: Project;
  tasks?: Task[];
}

export interface CreateTaskInput {
  title: string;
  projectId?: string;
  content?: string;
  priority?: Priority;
  startDate?: string;
  dueDate?: string;
  isAllDay?: boolean;
  timeZone?: string;
  reminders?: string[];
  tags?: string[];
}

export interface TasksSnapshot {
  projects: Project[];
  tasks: Task[];
}
