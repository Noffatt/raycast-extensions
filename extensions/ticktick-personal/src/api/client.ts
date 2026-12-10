import { getAccessToken } from "@raycast/utils";
import { resetAuth } from "./auth";
import { hosts } from "./preferences";

export class TickTickError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "TickTickError";
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Authenticated request to the TickTick Open API, with retries for 429 / 5xx. */
export async function request<T>(path: string, init: RequestInit = {}, attempt = 0): Promise<T> {
  const { token } = getAccessToken();
  let response: Response;
  try {
    response = await fetch(`${hosts().apiBase}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        Accept: "application/json",
        ...init.headers,
      },
    });
  } catch (error) {
    throw new TickTickError(`Couldn't reach TickTick. Check your connection. (${(error as Error).message})`);
  }

  if (response.status === 401) {
    await resetAuth();
    throw new TickTickError(
      "TickTick rejected the access token. Run the command again to reconnect (or update your Manual Access Token).",
      401,
    );
  }

  if ((response.status === 429 || response.status >= 500) && attempt < 2) {
    await sleep(1000 * 2 ** attempt);
    return request<T>(path, init, attempt + 1);
  }

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    const hint = response.status === 429 ? " (rate limited, try again in a minute)" : "";
    throw new TickTickError(`TickTick API error ${response.status}${hint}: ${body.slice(0, 200)}`, response.status);
  }

  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

/** Run `fn` over `items` with at most `limit` in flight (keeps us well under TickTick's rate limit). */
export async function mapLimit<I, O>(items: I[], limit: number, fn: (item: I) => Promise<O>): Promise<O[]> {
  const results: O[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await fn(items[index]);
    }
  });
  await Promise.all(workers);
  return results;
}
