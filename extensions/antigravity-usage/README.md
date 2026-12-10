# Antigravity Usage (Raycast Extension + Widget)

Monitor your **Google Antigravity** model quotas (5-hour and weekly limits across Gemini and Claude/GPT model groups) directly from **Raycast Root Search Widgets** and a detailed usage view on **Windows** and **macOS**.

## Features

- **Root Search Widget (`Widget.Gauges`)**: Displays color-coded rings or dials for each Antigravity quota window, refreshes every 5 minutes in the background, and caches the last known values cleanly (`isStale` fallback on transient errors).
- **Widget Preferences**:
  - **Gauge Style**: `Rings` or `Dials`
  - **Display Mode**: `Remaining Quota` (matches `/usage`) or `Used Quota` (matches Raycast's native Claude Usage widget)
  - **Gauge Order**: `Lowest Remaining First` (keeps narrow quarter-width widgets focused on your most constrained quota) or `Default Group Order`
  - **Model Groups**: Toggle whether to show `Claude and GPT models` alongside Gemini models
- **Full Usage View (`Antigravity Usage` command)**: Detailed breakdown per model group, included models list, remaining/used percentages, and exact local reset times.
- **Zero-token local query**: Uses the official `agy usage --json` CLI command with automatic binary discovery on Windows (`%LOCALAPPDATA%\agy\bin\agy.exe` + `PATH`) and macOS (`~/.local/bin/agy`, Homebrew, `PATH`).

## Requirements

- **Raycast** on Windows or macOS with Root Search Widgets support (`@raycast/api` `2.16.0+`)
- **Node.js** `22.14+`
- **Antigravity CLI** (`agy` `v1.5.22+`), signed in with your Antigravity account

## Local Development

```powershell
cd extensions\antigravity-usage
npm install
npm run dev
```

Once `npm run dev` is running:
1. Open Raycast and run **Manage Widgets**.
2. Add **Antigravity Usage** to your Root Search widget row.
3. Resize it with `Ctrl +` / `Ctrl −` on Windows (`⌘ +` / `⌘ −` on macOS) or configure it with `Ctrl Shift ,`.
