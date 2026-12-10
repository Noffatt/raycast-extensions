import { withAccessToken } from "@raycast/utils";
import { provider } from "./api/auth";
import { TaskList } from "./components/TaskList";

function SearchTasks() {
  return <TaskList mode="search" />;
}

export default withAccessToken(provider)(SearchTasks);
