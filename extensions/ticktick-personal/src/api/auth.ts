import { OAuth } from "@raycast/api";
import { getAccessToken } from "@raycast/utils";
import { getPrefs, hosts } from "./preferences";

const SCOPE = "tasks:read tasks:write";

export const oauthClient = new OAuth.PKCEClient({
  redirectMethod: OAuth.RedirectMethod.Web,
  providerName: "TickTick",
  providerIcon: "extension-icon.png",
  description: "Connect your TickTick account so Raycast can create, complete and search your tasks.",
});

function credentials() {
  const { clientId, clientSecret } = getPrefs();
  if (!clientId?.trim() || !clientSecret?.trim()) {
    throw new Error(
      "TickTick isn't configured. Open the extension preferences and add your Client ID and Client Secret " +
        "(from developer.ticktick.com), or paste a Manual Access Token.",
    );
  }
  return { clientId: clientId.trim(), clientSecret: clientSecret.trim() };
}

async function requestToken(params: Record<string, string>): Promise<OAuth.TokenResponse> {
  const { clientId, clientSecret } = credentials();
  const response = await fetch(`${hosts().oauthBase}/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
    },
    body: new URLSearchParams(params),
  });
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`TickTick token request failed (${response.status}): ${body.slice(0, 300)}`);
  }
  const json = (await response.json()) as OAuth.TokenResponse;
  if (!json.access_token) throw new Error("TickTick did not return an access token.");
  return json;
}

/** OAuth flow used by `withAccessToken`. Returns a cached token when one is stored and valid. */
export async function authorize(): Promise<string> {
  const stored = await oauthClient.getTokens();
  if (stored?.accessToken && !stored.isExpired()) return stored.accessToken;

  if (stored?.refreshToken) {
    try {
      const refreshed = await requestToken({ grant_type: "refresh_token", refresh_token: stored.refreshToken });
      await oauthClient.setTokens({ ...refreshed, refresh_token: refreshed.refresh_token ?? stored.refreshToken });
      return refreshed.access_token;
    } catch (error) {
      console.error("Token refresh failed, starting a new sign-in", error);
    }
  }

  const { clientId } = credentials();
  const request = await oauthClient.authorizationRequest({
    endpoint: `${hosts().oauthBase}/authorize`,
    clientId,
    scope: SCOPE,
  });
  const { authorizationCode } = await oauthClient.authorize(request);
  const tokens = await requestToken({
    grant_type: "authorization_code",
    code: authorizationCode,
    redirect_uri: request.redirectURI,
    scope: SCOPE,
    code_verifier: request.codeVerifier,
  });
  await oauthClient.setTokens(tokens);
  return tokens.access_token;
}

export const provider = {
  authorize,
  get personalAccessToken() {
    return getPrefs().accessToken?.trim() || undefined;
  },
};

/** Clear a stored OAuth token after a 401 so the next launch signs in again. */
export async function resetAuth(): Promise<void> {
  try {
    if (getAccessToken().type === "oauth") await oauthClient.removeTokens();
  } catch {
    await oauthClient.removeTokens();
  }
}
