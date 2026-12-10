import { useCachedPromise } from "@raycast/utils";
import { getProjectsWithInbox } from "../api/endpoints";

/** Inbox + all open lists, cached between launches. */
export function useProjects() {
  return useCachedPromise(getProjectsWithInbox, [], {
    keepPreviousData: true,
    failureToastOptions: { title: "Couldn't load TickTick lists" },
  });
}
