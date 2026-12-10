import { getPreferenceValues } from "@raycast/api";

export interface ExtensionPreferences {
  clientId?: string;
  clientSecret?: string;
  accessToken?: string;
  region?: "ticktick" | "dida365";
  addReminder?: boolean;
}

export function getPrefs(): ExtensionPreferences {
  return getPreferenceValues<ExtensionPreferences>();
}

export function hosts() {
  const domain = getPrefs().region === "dida365" ? "dida365.com" : "ticktick.com";
  return {
    oauthBase: `https://${domain}/oauth`,
    apiBase: `https://api.${domain}/open/v1`,
    webBase: `https://${domain}/webapp`,
  };
}
