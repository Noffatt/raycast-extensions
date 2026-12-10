import { withAccessToken } from "@raycast/utils";
import { provider } from "./api/auth";
import { TaskForm } from "./components/TaskForm";

function CreateTask() {
  return <TaskForm mode="create" />;
}

export default withAccessToken(provider)(CreateTask);
