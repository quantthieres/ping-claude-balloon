# Ping Balloon for VS Code

VS Code companion extension for [Ping Balloon](https://github.com/quantthieres/ping-claude-balloon) — the floating desktop notification bubble for terminal coding agents.

> **Note:** This extension is a companion. The notification bubble is produced by the Ping Balloon CLI/desktop app (`@quantthieres/ping-balloon`), which must be installed and running separately.

---

## Requirements

Install the Ping Balloon CLI globally:

```bash
npm install -g @quantthieres/ping-balloon
```

---

## Usage

### Start Ping Balloon

```
Command Palette → Ping Balloon: Start
```

Starts the app in the background with `PING_BALLOON_FOCUS_TARGET=vscode`, so clicking the bubble focuses VS Code first.

### Install Claude Code hooks

```
Command Palette → Ping Balloon: Install Claude Code Hooks
```

Runs `ping-balloon hooks install` in the current workspace root. This wires Claude Code to show the bubble automatically when a task completes or needs approval.

### Test notifications

```
Command Palette → Ping Balloon: Test Complete Notification
Command Palette → Ping Balloon: Test Permission Notification
```

Sends a test event to the running Ping Balloon app.

### Check status

```
Command Palette → Ping Balloon: Check Status
```

Pings `http://127.0.0.1:47321/health` and shows Running / Offline.

### Doctor

```
Command Palette → Ping Balloon: Doctor
```

Runs `ping-balloon doctor` and shows the full diagnostics report in the **Ping Balloon** Output Channel.

---

## Status bar

The status bar item in the bottom-right corner shows:

| Icon | Meaning |
|---|---|
| `$(bell) Ping Balloon` | App is running |
| `$(circle-slash) Ping Balloon` | App is offline |

Click the status bar item for a quick-pick menu with all available commands. Status is refreshed every 30 seconds.

---

## VS Code focus target

When the bubble is clicked, Ping Balloon tries to bring a window back into focus. With `PING_BALLOON_FOCUS_TARGET=vscode` (set automatically by this extension), VS Code is tried first on macOS, Windows, and Ubuntu/Linux.

You can also set this manually:

```bash
ping-balloon start --focus vscode
# or
PING_BALLOON_FOCUS_TARGET=vscode ping-balloon start
```

---

## Local development (not published to Marketplace)

This extension is local/dev only. To use it:

1. `cd vscode-extension && npm install && npm run compile`
2. Open this folder in VS Code
3. Press F5 to launch an Extension Development Host
