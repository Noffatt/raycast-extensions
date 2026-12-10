import { type LaunchProps, showHUD, showToast, Toast } from "@raycast/api";
import { showFailureToast, withAccessToken } from "@raycast/utils";
import { provider } from "./api/auth";
import { createTask, getProjectsWithInbox } from "./api/endpoints";
import { getPrefs } from "./api/preferences";
import { describeDate, findProjectByToken, parseTaskInput } from "./utils/natural-date";
import { dateFieldsForCreate } from "./utils/task-helpers";

type Props = LaunchProps<{ arguments: { text: string } }>;

async function quickAdd(props: Props) {
  const input = parseTaskInput(props.arguments.text ?? "");
  if (!input.title) {
    await showHUD("❌ The task needs a title");
    return;
  }

  await showToast({ style: Toast.Style.Animated, title: "Adding task…", message: input.title });
  try {
    let projectId: string | undefined;
    let listNote = "";
    if (input.listToken) {
      const project = findProjectByToken(input.listToken, await getProjectsWithInbox());
      if (project) {
        projectId = project.id;
        listNote = ` → ${project.name}`;
      } else {
        listNote = ` → Inbox (no list "${input.listToken}")`;
      }
    }

    await createTask({
      title: input.title,
      projectId,
      priority: input.priority,
      tags: input.tags.length ? input.tags : undefined,
      ...dateFieldsForCreate(input.date, getPrefs().addReminder !== false),
    });

    const when = input.date ? ` · ${describeDate(input.date)}` : "";
    await showHUD(`✅ ${input.title}${when}${listNote}`);
  } catch (error) {
    await showFailureToast(error, { title: "Couldn't add task" });
  }
}

export default withAccessToken<Props>(provider)(quickAdd);
