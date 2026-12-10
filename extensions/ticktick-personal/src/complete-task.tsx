import { withAccessToken } from "@raycast/utils";
import { provider } from "./api/auth";
import { TaskList } from "./components/TaskList";

function CompleteTask() {
  return <TaskList mode="complete" />;
}

export default withAccessToken(provider)(CompleteTask);
