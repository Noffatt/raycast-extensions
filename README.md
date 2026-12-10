<img src="assets/icon.svg" width="64" height="64" alt="">

# Raycast Extensions

A collection of personal **Raycast** extensions for macOS and Windows.

## Extensions

| Extension | Platforms | What It Does | Documentation |
| --- | --- | --- | --- |
| **Antigravity Usage** | macOS, Windows | Monitor your Google Antigravity 5-hour and weekly (or daily) model quotas across Gemini and Claude/GPT model groups via an at-a-glance Root Search widget and a detailed usage view. | [Read docs](extensions/antigravity-usage/README.md) |
| **TickTick** | Windows | Create, complete, reschedule, edit, and search open TickTick and Dida365 tasks using natural-language dates, times, and quick-add tokens. | [Read docs](extensions/ticktick-personal/README.md) |

### [Antigravity Usage](extensions/antigravity-usage/README.md)

- **Root Search Widget (`Antigravity Usage`):** Displays color-coded quota gauges (rings or dials) right in Raycast Root Search with automatic 5-minute background refreshes and local caching.
- **Detailed Command (`Antigravity Usage`):** Browse grouped quota windows, included models, remaining vs. used percentages, and exact reset countdowns.
- **Local & Zero-Token:** Runs `agy usage --json` locally through the official Google Antigravity CLI without consuming model tokens.
- **Requires:** Raycast (macOS or Windows with Root Search Widgets support) and the Google Antigravity CLI (`agy`) signed in with an Antigravity account.

### [TickTick](extensions/ticktick-personal/README.md)

- **Four Commands:** **Create Task** (form with live preview), **Quick Add Task** (instant one-line creation from Root Search), **Complete Task** (chronological list for fast completion), and **Search Tasks** (full-text search across titles, lists, tags, and notes).
- **Natural-Language Parsing & Tokens:** Supports dates, times, ranges, `!priority`, `~list`, and `#tag` tokens (for example, `Pay rent fri 9am !high ~Home #bills`).
- **Task Management:** Group tasks by due window, filter by view or list, toggle the details pane, and reschedule, edit, prioritize, complete, or delete tasks with keyboard shortcuts.
- **Requires:** Raycast on Windows and a TickTick (`ticktick.com`) or Dida365 (`dida365.com`) Developer App (or a manual access token).

---

## Installing Locally

Because these are personal extensions not published to the Raycast Store, install either extension locally with **Node.js** and **npm**:

```powershell
cd extensions/<extension-folder>
npm install
npm run dev
```

Replace `<extension-folder>` with `antigravity-usage` or `ticktick-personal`. Running `npm run dev` imports the extension into Raycast, where it stays installed after you stop the dev server.

See each extension's README for full setup, preferences, shortcuts, and troubleshooting:

- [Antigravity Usage Documentation](extensions/antigravity-usage/README.md)
- [TickTick Documentation](extensions/ticktick-personal/README.md)

