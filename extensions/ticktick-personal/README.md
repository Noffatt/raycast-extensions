# TickTick for Raycast (personal, Windows)

Create, complete and search TickTick tasks from Raycast, with natural-language dates and times.

| Command | What it does |
| --- | --- |
| **Create Task** | Form with a live preview of the parsed title, date, list, priority and tags. |
| **Quick Add Task** | One line from the root search, e.g. `Pay rent fri 9am !high ~Home #bills`. Created instantly. |
| **Complete Task** | Open tasks grouped Overdue → Today → Tomorrow → Next 7 Days → Later → No Date. **Enter** completes. |
| **Search Tasks** | Search titles, notes, lists and tags, with a details pane and filters. |

Every task row also has: Reschedule (natural language), Quick Reschedule (Today / Tomorrow / This Weekend / Next Week / Clear), Edit, Set Priority, Open in TickTick, Copy Title, New Task, Refresh, and Delete.

## Setup

1. **Register a TickTick app.** Go to <https://developer.ticktick.com>, open **Manage Apps**, and create an app.
   Set its **OAuth redirect URL** to exactly:
   ```
   https://raycast.com/redirect?packageName=Extension
   ```
   Copy the **Client ID** and **Client Secret**.
2. **Set your Raycast username.** In `package.json`, replace `"author": "your-raycast-username"` with your Raycast handle. `npm run lint` checks this against raycast.com.
3. **Install and run:**
   ```powershell
   npm install
   npm run dev
   ```
   This imports the extension into Raycast and hot-reloads it while it runs.
4. **Configure.** Open any TickTick command in Raycast. It asks for preferences (or press `Ctrl+Shift+,`). Paste the Client ID and Client Secret.
5. **Connect.** The first launch opens TickTick in your browser to approve access. The token is stored in Raycast's secure storage.

After `npm run dev` has imported it once, the extension stays installed after you stop the dev server.

### Fallback: Manual Access Token

If the OAuth redirect doesn't work (for example, TickTick rejects the redirect URL), get a token by hand and paste it into **Manual Access Token**:

1. Temporarily set the app's redirect URL to `http://localhost` and open
   `https://ticktick.com/oauth/authorize?scope=tasks:read%20tasks:write&client_id=YOUR_ID&state=x&redirect_uri=http://localhost&response_type=code`
2. Approve access, then copy `code=...` from the URL the browser lands on (the page itself won't load, which is fine).
3. Exchange the code:
   ```powershell
   $id = "YOUR_ID"; $secret = "YOUR_SECRET"; $code = "THE_CODE"
   $basic = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes("${id}:${secret}"))
   Invoke-RestMethod -Method Post -Uri https://ticktick.com/oauth/token `
     -Headers @{ Authorization = "Basic $basic" } `
     -Body @{ code = $code; grant_type = "authorization_code"; scope = "tasks:read tasks:write"; redirect_uri = "http://localhost" }
   ```
   Paste the `access_token` into the preference. It lasts about 180 days.

## Natural-language cheat sheet

Dates go in the title (Create Task / Quick Add) or in the **When** field (which wins if both have one).

| You type | Result |
| --- | --- |
| `today`, `tod`, `tomorrow`, `tmr`, `tmrw` | that day, all day |
| `fri`, `next monday`, `in 3 days`, `dec 20`, `12/24` | all day; past dates roll forward |
| `next week` | next Monday, all day |
| `weekend` / `this weekend` | Saturday, all day |
| `eow` | Friday, all day |
| `eod` | today 5:00 PM |
| `3pm`, `tomorrow 9:15am`, `fri at noon` | timed (a time already past today means tomorrow) |
| `at 5` | 5:00 PM (1–7 without am/pm count as PM) |
| `1300`, `tomorrow 0915`, `fri 1800`, `at 1745`, `@1400`, `1300h` | 24-hour time (`0500` stays 5 AM) |
| `tue 1300-1430`, `1300 to 1430` | 24-hour range |
| `tomorrow morning` / `afternoon` / `evening`, `tonight` | 9 AM / 2 PM / 7 PM / 7 PM |
| `in 2 hours`, `in 30 minutes` | timed, relative to now |
| `tue 2pm to 3:30pm`, `tomorrow 9-10am` | timed range (start + due) |
| `dec 20 - dec 23` | all-day multi-day range |
| `none`, `clear`, `no date` | removes the date (When / Reschedule fields) |

Tokens, as in TickTick's own quick add:

- `!high`, `!med`, `!low`, `!none` (or `!3`, `!2`, `!1`, `!0`) set the priority.
- `~Work` puts the task in a list. Matching ignores case, spaces and emoji, and prefixes work too: `~side` finds "Side Projects".
- `#tag` adds a tag. `#1` is left alone.

In a title, a bare 4-digit number only counts as a time next to a day word, after `at`/`@`, or with an `h` suffix, so `Pay 1500 tomorrow` keeps "1500" in the title. The **When** field accepts any valid `hhmm`. After a month and day, a plausible year stays a year (`dec 20 2027`), while anything else is a time (`dec 20 1830`).

Turn off **Smart Title** in the form when a title contains words you don't want read as a date (e.g. "Read The Sunday Times").

## Development

```powershell
npm test           # Vitest: 94 tests for date parsing, serialization, grouping (TZ pinned to America/New_York)
npm run typecheck  # tsc --noEmit
npm run lint       # ray lint: manifest, icon, ESLint, Prettier
npm run build      # ray build
```

Layout:

```
src/
  api/          auth.ts (OAuth PKCE + refresh + 401 reset), client.ts (fetch, retries, concurrency),
                endpoints.ts (projects, inbox, task CRUD/complete), preferences.ts, types.ts
  hooks/        useTasks.ts (cached tasks + optimistic complete/update/delete), useProjects.ts
  utils/        natural-date.ts (chrono-node + shorthands + TickTick formatting), task-helpers.ts
  components/   TaskForm, RescheduleForm, TaskList, TaskListItem, TaskDetail, display
  *.tsx         the four commands
```

## Known limitations

- **Only open tasks.** The Open API returns uncompleted tasks per list, so completed tasks aren't shown and completing can't be undone from Raycast.
- **Moving between lists** isn't offered in Edit. Pick the list when you create the task.
- **Clearing a date** sends `null` dates. If TickTick keeps the date anyway, you'll see a "TickTick kept the date" toast.
- **All-day ranges** are sent with an exclusive end date (iCalendar style). If a multi-day task shows one day too long in TickTick, change `toTickTickDateFields` in `natural-date.ts`.
- **Inbox** is loaded via `/project/inbox/data`, which works but isn't in TickTick's documentation.
