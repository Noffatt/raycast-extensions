# Antigravity Usage

Monitor your **Google Antigravity** model quotas directly from **Raycast** on **macOS** and **Windows**.

Antigravity Usage pairs an at-a-glance **Root Search Widget** with a detailed **Antigravity Usage** command so you can keep track of your 5-hour and weekly (or daily, when reported) usage windows across Gemini and Claude/GPT model groups without switching to a terminal.

All quota checks run locally through the official Google Antigravity CLI (`agy usage --json`) and do not consume AI model tokens or make direct external API calls from the extension.

---

## Requirements

- **Raycast** on **macOS** or **Windows** with Root Search Widgets support.
- **Google Antigravity CLI (`agy`)**, installed locally and signed in with your Antigravity account.
  - **Account sign-in required:** Gemini API key mode is not supported for quota monitoring. If you authenticate with a Gemini API key, check your usage in Google AI Studio instead.

---

## CLI Discovery & Extension Preferences

In most setups, Antigravity Usage finds the `agy` executable automatically.

### Automatic Discovery

When **Antigravity CLI Path** is left blank, the extension checks common installation locations before falling back to your system `PATH`:

- **Windows:**
  1. `%LOCALAPPDATA%\agy\bin\agy.exe`
  2. `%LOCALAPPDATA%\agy\bin\agy.cmd`
  3. `%USERPROFILE%\.local\bin\agy.exe`
  4. `agy.exe` and `agy` on `PATH` (with `%LOCALAPPDATA%\agy\bin` and `%USERPROFILE%\.local\bin` included)
- **macOS:**
  1. `~/.local/bin/agy`
  2. `/opt/homebrew/bin/agy`
  3. `/usr/local/bin/agy`
  4. `agy` on `PATH` (with those directories included)

### Custom CLI Path (`Antigravity CLI Path`)

If `agy` is installed in a non-standard directory, set **Antigravity CLI Path** in Raycast's extension preferences (placeholder: `Auto-detect (e.g. %LOCALAPPDATA%\agy\bin\agy.exe)`):

- Leading `~/` or `~\` expands to your home directory.
- Windows environment variables such as `%LOCALAPPDATA%` or `%USERPROFILE%` are expanded automatically.
- Supports standard executables as well as `.cmd` and `.bat` wrapper scripts on Windows.

---

## Root Search Widget (`Antigravity Usage`)

Add the **Antigravity Usage** widget to Raycast Root Search via **Manage Widgets** to keep your quota gauges visible whenever you open Raycast.

### Background Refresh & Caching

- **5-Minute Refresh:** The widget automatically refreshes your usage every **5 minutes** in the background.
- **Instant Startup from Cache:** Your most recent successful quota snapshot is cached locally in Raycast so gauges appear immediately while a fresh check runs.
- **Stale Fallback:** If a refresh fails after a previous successful check, the widget keeps displaying your last cached gauges marked as stale, and tooltips note `Showing cached data (last refresh failed)`. If no cached data exists yet, the widget displays the error state directly.

### Widget Preferences

Open **Configure Widget** from the widget's action menu to customize how gauges appear:

| Preference | Type | Default | Options & Behavior |
| --- | --- | --- | --- |
| **Gauge Style** | Dropdown | `Rings` | `Rings` or `Dials` |
| **Display Mode** | Dropdown | `Used Quota` | `Used Quota` (percentage consumed, counting up like Claude Usage) or `Remaining Quota` (percentage left) |
| **Gauge Order** | Dropdown | `Most Used First` | `Most Used First` sorts from highest usage to lowest (ties break by shorter window, then Gemini before third-party), keeping narrow widgets focused on your tightest limit. `Default Group Order` keeps model groups together with shorter windows (`5h`, `Daily`, `Weekly`) first inside each group. |
| **Model Groups** | Checkbox (`Show Claude and GPT models`) | Checked (`true`) | Uncheck to show only Gemini quotas and hide third-party (Claude/GPT) quotas. |

### Reading Gauges, Subtitles & Colors

- **Titles:** Concise labels per group and window, such as `Gemini 5h`, `Gemini Weekly`, `Claude/GPT 5h`, and `Claude/GPT Weekly`.
- **Subtitles:**
  - `Resets <countdown>` (for example, `Resets 4h 17m`, `Resets 2d 6h`, or `Resets <1m`) when a reset timer is active.
  - `Resetting` when the reset time has been reached.
  - `Unused` (in `Used Quota` mode) or `Full` (in `Remaining Quota` mode) when no quota has been used and no reset timer has started.
- **Tooltips:** Hovering over a gauge displays the full group name, window, percentage (including remaining percentage when in `Used Quota` mode), reset countdown with local date and time, and a stale-data notice if the last refresh failed.
- **Color Thresholds:** Gauge colors are **always based on remaining quota**, even when **Display Mode** is set to `Used Quota`:
  - **Green:** 50%–100% remaining
  - **Yellow:** 25%–49% remaining
  - **Orange:** 10%–24% remaining
  - **Red:** Under 10% remaining

### Widget Actions

- **Card-level actions:**
  - **Open Antigravity Usage** — opens the full **Antigravity Usage** command.
  - **Refresh Usage** — runs an immediate quota check.
  - **Copy Usage Summary** — copies all loaded model groups and windows to your clipboard (available once data is loaded).
  - **Configure Widget** — opens widget-specific preferences.
  - **Configure Extension** — opens extension-level preferences (such as **Antigravity CLI Path**).
- **Per-gauge actions:**
  - **Open Antigravity Usage**
  - **Refresh Usage**
  - **Copy Quota Details** — copies that gauge's detailed tooltip summary to your clipboard.
  - **Configure Widget**

---

## Command (`Antigravity Usage`)

Run the **Antigravity Usage** command in Raycast when you want a full breakdown of every quota window, included models, and exact reset times.

### Browsing & Filtering

- **Search Bar:** Type in `Filter Antigravity model quotas...` to filter quota windows.
- **Display Mode Dropdown:** Use the top-right dropdown to switch between **Used Quota** (default when opened) and **Remaining Quota**. This toggle is independent of the widget's **Display Mode** setting.
- **Grouped Sections:** Quotas are grouped by model group (such as **Gemini Models** and **Claude and GPT models**), with the **5-Hour Window** listed before longer windows (such as **Weekly Window**). Section subtitles show `Updated <time>`, or `Cached (refresh failed)` when displaying stale data.
- **Row Summary:** Each row displays a color-coded progress icon, the window name, the reset status (`Resets in <countdown>`, `Unused`, or `Full`), and a percentage tag (`<X>% used` or `<X>% remaining`).

### Detail Pane

Selecting any window displays its full details on the right:

- **Overview & Included Models:** Shows the model group heading, window heading, CLI status description, **Included Models** list (when reported by `agy`), and general quota notes.
- **Metadata:**
  - **Model Group** and **Window**
  - **Quota:** Side-by-side tags showing both `% remaining` and `% used`
  - **Resets In:** Countdown plus the exact local reset date and time, or `Not started (0% used)` / `Not started (100% full)`
  - **Last Updated:** Timestamp of the snapshot (marked `(stale)` if the latest refresh failed)
  - **Last Refresh Error:** Displayed alongside cached data if the most recent refresh failed

### Actions & Keyboard Shortcuts

| Action | Shortcut | Description |
| --- | --- | --- |
| **Refresh Usage** | `Ctrl+R` (Windows) / `⌘R` (macOS) | Re-queries `agy usage --json` and shows a confirmation toast. |
| **Copy Usage Summary** | — | Copies a multi-line summary of all model groups and windows in the active display mode. |
| **Copy Window Summary** | — | Copies the selected row's group, window, active display-mode percentage, and reset countdown. |
| **Open Extension Preferences** | — | Opens extension preferences to configure **Antigravity CLI Path**. |
| **Open Antigravity Usage Docs** | — | Opens Google Antigravity's CLI usage documentation in your browser (labeled **Open Antigravity CLI Docs** in the empty/error view). |

---

## Troubleshooting

| Error | Cause | How to Fix |
| --- | --- | --- |
| **Antigravity CLI Not Found** | The extension could not locate `agy` in standard install paths or `PATH`. | Install the Google Antigravity CLI, or set **Antigravity CLI Path** in extension preferences to the full path of your `agy` executable. |
| **Sign In Required** | `agy` is installed, but you are not currently signed in. | Open a terminal, run `agy` to sign in to your Antigravity account, then trigger **Refresh Usage**. |
| **Unavailable With API Key** | `agy` is configured with a Gemini API key rather than an Antigravity account login. | Antigravity quota tracking only applies to account sign-ins. View Gemini API key usage in Google AI Studio, or sign in to an Antigravity account in `agy`. |
| **Usage Refresh Timed Out** | `agy usage --json` did not respond within 20 seconds. | Check your network connection or run `agy usage --json` in a terminal to verify responsiveness, then refresh. |
| **Couldn't Load Usage** | `agy` returned an unexpected error or malformed output. | Run `agy usage --json` in a terminal to inspect the full output, and check the error subtitle or **Last Refresh Error** metadata in Raycast. |

---

## Local Setup (Installing from Source)

If you are running this extension directly from this repository rather than the Raycast Store, you will need **Node.js** and **npm** installed:

```powershell
cd extensions/antigravity-usage
npm install
npm run dev
```

Once development mode is active in Raycast:

1. Open Raycast and run **Manage Widgets** to add **Antigravity Usage** to your Root Search widget row.
2. Open **Configure Widget** or extension preferences if you want to adjust gauge styling, ordering, display mode, or **Antigravity CLI Path**.
