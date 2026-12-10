# TickTick for Raycast (Windows)

Manage your open **TickTick** and **Dida365** tasks directly from Raycast on Windows. Create tasks with natural-language dates and quick-add tokens, capture one-line tasks from Root Search, view tasks grouped by due window, and reschedule, edit, prioritize, or complete them without leaving your keyboard.

## Overview

The extension includes four commands:

- **Create Task** — Interactive form with natural-language parsing, a live preview, list and priority pickers, notes, and Smart Title controls.
- **Quick Add Task** — Instant one-line task creation directly from Raycast Root Search (for example, `Pay rent fri 9am !high ~Home #bills`).
- **Complete Task** — Chronological list of open tasks designed for fast completion (**Enter** completes immediately; details pane hidden by default).
- **Search Tasks** — Full-text task browser across titles, lists, tags, and notes (details pane shown by default).

---

## Setup & Configuration

### 1. Register a TickTick (or Dida365) Developer App

1. Sign in to the TickTick Developer Portal (<https://developer.ticktick.com>) and open **Manage Apps** (for Dida365 accounts, create your app in the corresponding developer portal).
2. Create a new app and set its **OAuth Redirect URL** to:

   ```text
   https://raycast.com/redirect?packageName=Extension
   ```

3. Copy your app's **Client ID** and **Client Secret**.

### 2. Install into Raycast

Because this is a personal extension, install it locally into Raycast:

```powershell
npm install
npm run dev
```

Running `npm run dev` imports the extension into Raycast and keeps it installed even after you stop the development server.

> **Note for local linting:** If you run `npm run lint` (`ray lint`) locally, check the `"author"` field in `package.json` (currently set to `"noah_moffatt"`) and update it to your own Raycast username if yours differs.

### 3. Configure Extension Preferences

Open any TickTick command in Raycast (or open Extension Preferences with `Ctrl+Shift+,`) and configure the five available settings:

| Preference | Type | Default | Description |
| --- | --- | --- | --- |
| **TickTick Client ID** | Text | — | Client ID from **Manage Apps**. Optional if you provide a Manual Access Token. |
| **TickTick Client Secret** | Password | — | Client Secret from **Manage Apps**. Optional if you provide a Manual Access Token. |
| **Manual Access Token (optional)** | Password | — | Optional bearer token. When set, skips the browser OAuth flow and authenticates directly. |
| **Region** | Dropdown | `TickTick (ticktick.com)` | Choose between **TickTick (ticktick.com)** (global) and **Dida365 (dida365.com)** (China). Controls authentication, API, and browser task URLs. |
| **Reminders** | Checkbox | Enabled | **Add a reminder to tasks that have a date.** Timed tasks get a reminder at their due time; all-day tasks get a reminder at 9:00 AM on that day. |

#### Reminder Behavior on Edit and Reschedule

- When **Reminders** is enabled, new dated tasks receive the automatic reminder matching their date type (at the due time for timed tasks, or 9:00 AM for all-day tasks).
- If an existing task has custom reminders configured in TickTick, editing or rescheduling it to another date (or keeping its existing date) preserves those custom reminders.
- If an existing task only uses default reminders, changing between timed and all-day updates the reminder automatically to match.
- Clearing a task's date removes all reminders (including any custom reminders).

### 4. Connect Your Account

On first launch, Raycast opens your browser to approve access (`tasks:read` and `tasks:write`). Your OAuth tokens are saved in Raycast's secure storage and refreshed automatically when needed. If TickTick rejects an expired or revoked token, stored OAuth tokens are cleared so the next command launch prompts you to sign in again. Temporary rate limits or server errors are retried automatically.

#### Fallback: Manual Access Token

If the standard OAuth redirect is rejected or unavailable, you can generate an access token manually:

1. Temporarily set your developer app's OAuth redirect URL to `http://localhost`.
2. Open the authorization URL in your browser (replace `YOUR_ID` with your Client ID; use `dida365.com` instead of `ticktick.com` if your region is Dida365):

   ```text
   https://ticktick.com/oauth/authorize?scope=tasks:read%20tasks:write&client_id=YOUR_ID&state=x&redirect_uri=http://localhost&response_type=code
   ```

3. Approve access. Your browser will redirect to an `http://localhost/?code=...` URL (the page itself does not need to load). Copy the `code` value from the address bar.
4. Exchange the code for an access token in PowerShell:

   ```powershell
   $id = "YOUR_ID"
   $secret = "YOUR_SECRET"
   $code = "THE_CODE"
   $basic = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes("${id}:${secret}"))
   Invoke-RestMethod -Method Post -Uri "https://ticktick.com/oauth/token" `
     -Headers @{ Authorization = "Basic $basic" } `
     -Body @{
       code         = $code
       grant_type   = "authorization_code"
       scope        = "tasks:read tasks:write"
       redirect_uri = "http://localhost"
     }
   ```

5. Copy the returned `access_token` value and paste it into **Manual Access Token (optional)** in Extension Preferences.

---

## Commands

### Create Task

Opens a task creation form with live natural-language parsing:

- **Task** *(required)* — Enter the task title. When **Smart Title** is enabled, dates, times, `!priority`, `~list`, and `#tag` tokens are detected automatically as you type.
- **When** *(optional)* — Enter a natural-language date or time. Any valid date here **overrides** a date detected in the **Task** field. Type `none`, `no date`, `clear`, `remove`, or `someday` to leave the task undated even if the title mentions a date word.
- **Preview** — Live read-only summary showing the resolved **Title**, **When**, **List** (with a warning if a `~list` token does not match any open list), **Priority**, and **Tags**.
- **List** — Dropdown defaulting to **Inbox**, containing **Inbox** and all open lists. Automatically overridden if a matching `~list` token is present in the title.
- **Priority** — Choose **High**, **Medium**, **Low**, or **None** (defaults to **None**). Automatically overridden if a valid `!priority` token is present in the title.
- **Notes** — Optional multi-line description.
- **Smart Title** *(checkbox, enabled by default when creating)* — Enables detection of dates and `!priority`, `~list`, and `#tag` tokens in the **Task** field. Turn this off when a title includes literal date words you do not want parsed (such as `"Read The Sunday Times"`).
- **Keep the date words in the title** *(checkbox, disabled by default; visible only when **Smart Title** is enabled)* — Uses the date found in the **Task** field for scheduling without stripping those words from the saved title.

**On submit:**
- When launched directly, shows a confirmation HUD (`✅ Created: <title> [· <date>]`) and returns to Raycast Root Search.
- When opened via **New Task** (`Ctrl+N`) inside **Complete Task** or **Search Tasks**, shows a success toast with an **Open in TickTick** action, refreshes the task list, and returns to the list.

### Quick Add Task

Creates a task immediately in one line from Raycast Root Search without opening a form.

- **Argument:** `text` *(required, placeholder: `Pay rent fri 9am !high ~Home`)*
- Parses the title, natural-language date/time, `!priority`, `~list`, and `#tag` tokens.
- If the parsed title is empty (for example, only a date or tokens were entered), shows `❌ The task needs a title`.
- If a `~list` token does not match any open list, saves the task to **Inbox** and notes `→ Inbox (no list "<token>")` in the confirmation HUD.
- On success, displays a HUD summary (`✅ <title> [· <date>] [→ <list>]`).

### Complete Task

Lists all open tasks grouped chronologically so you can mark items done quickly.

- **Details pane:** Hidden by default (press `Ctrl+I` to show or hide).
- **Primary action (`Enter`):** Marks the selected task complete in TickTick and removes it immediately. If the completed task is recurring, the list automatically refreshes to show the next scheduled occurrence.

### Search Tasks

Browse and search open tasks across **Inbox** and all open lists.

- **Details pane:** Shown by default (press `Ctrl+I` to hide or show).
- **Search scope:** Matches against task titles, list names, `#tags`, and the first 60 words of task notes.
- Shares the same grouping, sorting, persistent filters, and task actions as **Complete Task**.

---

## Task List Organization, Filtering & Details

### Chronological Sections

Open tasks are grouped into six sections with the task count displayed next to each heading:

1. **Overdue** — Timed tasks whose due (or end) time has passed, and all-day tasks from before today.
2. **Today** — Tasks due today that are not yet overdue, plus multi-day ranges that started earlier and are still active today.
3. **Tomorrow** — Tasks starting tomorrow.
4. **Next 7 Days** — Tasks starting 2 to 7 days from today.
5. **Later** — Tasks starting 8 or more days from today.
6. **No Date** — Tasks with no start or due date.

### Sort Order

Within each section, tasks are ordered as follows:

1. Dated tasks before undated tasks.
2. All-day tasks before timed tasks on the same day.
3. Earlier start times first.
4. Higher priority first (**High** > **Medium** > **Low** > **None**).
5. TickTick's own sort order.

### Filter Dropdown

The top-right filter dropdown persists your selection per command between launches:

- **Views:** `All Tasks`, `Today & Overdue`, `Overdue`, `Next 7 Days`, `No Date`, `High Priority`
- **Lists:** `Inbox` and each open TickTick list

### Row Indicators & Details Pane

- **Priority circle:** Red (**High**), Orange (**Medium**), Blue (**Low**), Gray (**None**).
- **Date badge:** Red for **Overdue**, Green for **Today**, neutral for later dates; shows a calendar icon (or a repeat icon for recurring tasks).
- **Compact accessories** *(shown when the Details pane is hidden)*:
  - Checklist progress (`done/total`)
  - Notes indicator icon (hover to preview up to 200 characters)
  - `#tag` badges
  - List badge (with a tray icon for **Inbox**)
- **Details pane:** Displays the task title, notes (or `"No notes"` when the task has neither notes nor checklist items), checklist items with completion status (`☑` / `☐`) and `done/total` count, plus metadata for **List**, **Due** (full date/time or range), **Repeats** (recurrence rule when recurring), **Priority**, and **Tags**.
- **Empty state:** When no tasks match the active filter or search query, offers **New Task** (pre-filled with your current search text) and **Refresh**.

---

## Task Actions & Windows Shortcuts

Every task row in **Complete Task** and **Search Tasks** supports the following actions:

| Action | Shortcut | Behavior |
| --- | --- | --- |
| **Complete Task** | `Enter` | Completes the task in TickTick (re-fetches recurring tasks to display the next occurrence). |
| **Reschedule…** | `Ctrl+T` | Opens a form showing the task title, current date, a **New Date** natural-language input (supports clear-date keywords), and a live **Preview**. |
| **Quick Reschedule** | `Ctrl+Shift+T` | Opens a submenu with **Today**, **Tomorrow**, **This Weekend** (Saturday, or today if today is Saturday), **Next Week** (next Monday), and **Clear Date**. Preserves the time of day and duration of timed tasks; keeps untimed tasks as all-day. |
| **Edit Task** | `Ctrl+E` | Opens the task form pre-filled with the task's title, priority, notes, and existing tags. **Smart Title** starts off so literal titles are preserved; **List** cannot be changed when editing; leaving **When** blank keeps the current date. |
| **Set Priority** | `Ctrl+Shift+P` | Opens a submenu to set **High**, **Medium**, **Low**, or **None**. |
| **Show Details / Hide Details** | `Ctrl+I` | Toggles the right-hand Details pane. |
| **Open in TickTick** | `Ctrl+O` | Opens the task in your browser on `ticktick.com` or `dida365.com` (matching your **Region** preference). |
| **Copy Title** | `Ctrl+Shift+C` | Copies the task title to your clipboard. |
| **New Task** | `Ctrl+N` | Opens **Create Task** and refreshes the list when done. |
| **Refresh** | `Ctrl+R` | Reloads open tasks and lists from TickTick. |
| **Delete Task** | `Ctrl+D` | Asks for confirmation (`"Delete Task?"`) and permanently deletes the task from TickTick. |

---

## Natural-Language & Quick-Add Token Guide

### Quick-Add Tokens

Tokens must appear at the start of the text or after whitespace. Mid-word symbols (such as `a~b`) and trailing punctuation (such as `now!`) are left untouched in the title.

| Token | Meaning | Notes & Aliases |
| --- | --- | --- |
| **Priority** | Sets task priority | `!high`, `!h`, `!3` (High); `!medium`, `!med`, `!m`, `!2` (Medium); `!low`, `!l`, `!1` (Low); `!none`, `!0` (None). Case-insensitive; unknown `!` tokens stay in the title. |
| **List** | Assigns the task to a list | `~ListName`. Case-insensitive and ignores spaces, punctuation, and emoji. Matches exact name first, then prefix (e.g., `~side` → `Side Projects`), then substring. Unrecognized lists fall back to **Inbox** in **Quick Add Task** (noted in the HUD), or to whichever list is currently selected in the **List** dropdown in **Create Task** (which defaults to **Inbox**, with a warning in **Preview**). |
| **Tag** | Adds `#tag` labels | Multiple `#tag` tokens are supported. Purely numeric tokens such as `#1` (e.g., `Fix bug #1`) are kept in the title and not treated as tags. |

### Date & Time Shorthands

| You Type | Parsed Result | Notes |
| --- | --- | --- |
| `today`, `tod` | Today, all day | `tod` is **lowercase only** so names like `"Call Tod"` stay intact. |
| `tomorrow`, `tmr`, `tmrw`, `tmw`, `tmrrw`, `tomo` | Tomorrow, all day | Case-insensitive. |
| `eod` | Today at 5:00 PM | End of day. |
| `eow` | Friday, all day | End of week. |
| `next week` | Next Monday, all day | First Monday strictly after today. |
| `weekend`, `this weekend` | Saturday, all day | — |
| `midday` | 12:00 PM (noon) | Can be combined with a day (e.g., `fri midday`). |
| `fri`, `next monday`, `in 3 days`, `dec 20`, `12/24` | That date, all day | Past month/day dates roll forward to next year. |
| `in 2 hours`, `in 30 minutes` | Timed, relative to now | — |

### Time-of-Day Words

When no explicit clock time is provided:

| Word | Resolved Time |
| --- | --- |
| `morning` | 9:00 AM |
| `afternoon` | 2:00 PM |
| `evening`, `tonight` | 7:00 PM |
| `night` | 8:00 PM |

### Smart Time, Rolling & Title Cleanup Rules

- **Smart AM/PM guessing:** Hours `1`–`7` without `am`/`pm` (such as `at 5`) are treated as **PM** (`5:00 PM`). Hours `8`–`11` default to **AM**, and `12` without `am`/`pm` (`at 12`) defaults to **12:00 PM (noon)**.
- **Rolling past times:** A time entered without a day that has already passed today rolls forward to tomorrow (for example, typing `9am` at 10:30 AM schedules tomorrow at 9:00 AM).
- **Rolling past dates:** A month/day that has already passed this year rolls forward to next year.
- **Ignored words:** `now` and `right now` are ignored as dates so phrases like `"Fix bug now"` remain undated.
- **Split day and time phrases:** Separate day and time phrases in a title (such as `"Friday sync with design at 3pm"`) are combined into one timed due date (`Friday 3:00 PM`).
- **Preposition cleanup:** Dangling words immediately before a stripped date (`at`, `on`, `by`, `due`, `due on`, `due by`, `due at`, `from`, `for`, `before`, `until`, `starting`, `this`, `next`, `@`) are automatically cleaned from the title.

### 24-Hour (`hhmm`) Times

Valid 4-digit 24-hour times (`0000`–`2359`) preserve exact AM/PM (`0500` stays `5:00 AM`, `1830` becomes `6:30 PM`):

- **In the Task title:** Recognized only after a day word (`tomorrow 0915`, `fri 1800`, `12/24 0800`), after `at` or `@` (`at 1230`, `@1400`), with an `h`/`hr`/`hrs` suffix (`1300h`), or as the end of a range whose start also follows one of those rules (`tue 1300-1430`, `at 1300-1430`, `1300h-1430`). Bare 4-digit numbers such as `Pay 1500 tomorrow`, `Room 1205 tomorrow`, or `Workshop 1300-1430` remain in the title.
- **In the When or New Date field:** Any valid `hhmm` value (such as `1300` or `0930`) is recognized as a time.
- **After a month and day:** Plausible years (such as `dec 20 2027`) remain years, whereas non-year `hhmm` values (such as `dec 20 1830`) are parsed as a time.

### Date & Time Ranges

- **Timed ranges:** `tue 2pm to 3:30pm`, `tomorrow 9-10am`, `tue 1300-1430`, `tue 1300 to 1430` (bare `1300-1430` or `1300 to 1430` works in **When** / **New Date**). Sets both start and due times.
- **All-day multi-day ranges:** `dec 20 - dec 23` (spans start day through end day).

### Clear-Date Keywords

In the **When** field (when creating or editing) or the **New Date** field (when rescheduling), type any of the following to remove or omit the date:

- `none`
- `no date`
- `clear`
- `remove`
- `someday`

---

## Known Limitations

- **Open tasks only:** Only uncompleted tasks are fetched and displayed. Completed tasks cannot be viewed or uncompleted from Raycast.
- **Moving tasks between lists:** Editing an existing task cannot move it to a different list. Choose the target list when creating the task, or move it inside TickTick.
- **Clearing due dates:** When you clear a task's date, the extension requests TickTick to remove both start and due dates. If TickTick retains the date on the server anyway, the extension displays a `"TickTick kept the date"` notice so you can clear it in TickTick directly.
- **All-day multi-day ranges:** All-day ranges are sent using standard calendar exclusive end-date formatting, which may display slightly differently depending on your TickTick client settings.
- **Archived lists & Inbox access:** Archived or closed lists are excluded from Raycast, and Inbox loading relies on undocumented TickTick Open API behavior.
