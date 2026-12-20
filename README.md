# dsh-delete-center

**English** | [简体中文](README.zh.md)

[![CI](https://github.com/NF000/dsh-delete-center/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/NF000/dsh-delete-center/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![DSH](https://img.shields.io/badge/DSH-%5E0.3.0--rc.2-4f6ef7)](package.json)
[![Node](https://img.shields.io/badge/Node-%3E%3D20-339933)](package.json)
[![npm](https://img.shields.io/npm/v/dsh-delete-center.svg)](https://www.npmjs.com/package/dsh-delete-center)

![dsh-delete-center icon](icon.svg)

**Permanently delete DeepSeek Harness sessions and workspaces — only after you confirm.**

`dsh-delete-center` is a local plugin for DeepSeek Harness (DSH). DSH intentionally keeps workspace deletion non-destructive and offers Archive instead of Delete for sessions. This plugin adds the explicit, user-confirmed destructive path for both, without exposing deletion to agents.

## Highlights

- **Session deletion** — `Delete session permanently…` in a session row's right-click and `…` menus, at the bottom after the built-in **Archive** action.
- **Workspace cascade** — `Delete workspace and sessions permanently…` deletes every session the workspace currently lists, then removes the workspace registration.
- **Confirmation first** — a DSH-themed dialog; nothing runs until the final confirm, and a failure stays visible in the dialog.
- **Local and user-only** — no model-facing tool, no remote write path, no telemetry.
- **Narrow scope** — deleting a session never cascades to its forks or children; workspace folders and project files are never touched.

> [!WARNING]
> Deletion is permanent. There is no recycle bin and no undo.

## Screenshots

![The session context menu with the permanent delete action](docs/screenshots/session-menu.png)

![The permanent session deletion confirmation dialog](docs/screenshots/session-dialog.png)

## Install

Requires DSH `^0.3.0-rc.2` and Node.js `>= 20`.

From npm:

```sh
dsh plugin --profile desktop add dsh-delete-center
```

Use your own profile name instead of `desktop` if needed (for example, `web`).

Or from a checkout:

```sh
git clone https://github.com/NF000/dsh-delete-center.git
dsh plugin --profile desktop add ./dsh-delete-center
```

Or point at an existing checkout:

```sh
dsh plugin --profile desktop add D:\path\to\dsh-delete-center
```

Restart DSH, open **Plugins**, and enable **Workspace and session deletion** if it is not already enabled.

## Usage

1. In the sidebar, right-click a session row (or open its `…` menu) and choose **Delete session permanently…**.
2. To remove a workspace and the sessions it lists, open the workspace row's menu and choose **Delete workspace and sessions permanently…**.
3. Review the confirmation dialog and press its final delete button.

Both labels and the dialog are localized in English and Simplified Chinese. DSH hides the row menu for blank sessions, so the session action is not available there.

## What gets deleted

### Sessions

1. Stops and archives the session, including its running turn and the work its activity providers report.
2. Waits briefly for a live agent to become idle.
3. Removes every committed JSONL generation in the session's own directory (`session.jsonl`, `session.vN.jsonl`, and their `.zstd` variants).
4. Detaches the session from every workspace's session list.
5. Keeps the archive marker, so the sidebar hides the row immediately. The marker is harmless once the logs are gone.

### Workspaces

1. Deletes every session the workspace currently lists, using the session flow above.
2. Removes the workspace registration.

## What stays

- The workspace folder and every project file.
- Sessions not in that workspace's current session list.
- A deleted session's forks and child sessions.
- Image attachments: their store is content-addressed and shared across sessions.
- Files inside the session directory that are not committed log generations; the directory itself is removed only when it becomes empty.

Use DSH's built-in **Delete workspace** when you want to remove only the registration and keep its sessions.

## How it works

The Host half is a Cordis plugin that injects the shipped `webServer`, `workspaceController`, `workspaceRegistry`, `sessionPersistence` and optional `agents` services. It registers two routes under `/delete-center`, serializes them through one queue, and verifies that a session log path still belongs to the exact encoded session id before removing anything.

The Client half registers:

- two `contextMenus` contributions (`session` and `workspace` targets); the session action uses the menu's `afterContent` footer with order 1000, which places it after the built-in Archive action at order 600;
- a `contextMenu.icon` trash glyph;
- a `shell.overlay` confirmation dialog using DSH theme tokens and locale.

No DSH files are patched; the plugin uses the Host services and Client slots directly.

## Routes

| Method | Route | Request body | Purpose |
| --- | --- | --- | --- |
| `POST` | `/delete-center/session` | `{ "sessionId": "<id>" }` | Permanently delete one session |
| `POST` | `/delete-center/workspace` | `{ "workspaceId": "<id>" }` | Delete the workspace's listed sessions, then its registration |

Both routes accept only loopback, same-origin POST requests with `content-type: application/json` and the `x-dsh-delete-center: 1` header. They are not exposed to agents.

## Requirements and limitations

- **DSH:** `0.3.0-rc.2` or a later `0.3.x` release (`engines.dsh` is `^0.3.0-rc.2`). Verified against DSH `0.3.0-rc.2` on Windows.
- **Storage:** JSONL session persistence, the default and the only backend whose per-session directory layout this plugin deletes. Sessions on another backend are refused with `unsupported-storage`.
- **Local page only:** the write routes reject non-loopback hosts, non-POST methods, cross-origin requests, non-JSON bodies and missing write headers.
- **Running sessions:** DSH `0.3.0-rc.2` has no per-session Agent dispose API. A running session is stopped, archived, detached and stripped of its logs immediately, but the live host process keeps that Agent's in-memory state until DSH restarts. Restart DSH to clear it completely; the sidebar row is hidden as soon as the archive write commits.
- **Workspace deletion is not atomic:** if one member fails, earlier members stay deleted, the workspace registration remains, and the dialog reports how many sessions were already removed.
- **No agent tools:** the package registers no model-facing tool; deletion is always a user action.
- **No recycle bin:** every confirmation is permanent.

## Development

```sh
npm run verify
```

The tests cover the encoded-path safety check, JSONL log removal, archive and restore behavior around a failed delete, workspace cascade deletion, the loopback request guard, and the Client slot/menu wiring. The package has no runtime dependencies beyond Node.js built-ins and the Host-provided React.

## Verification

See [Verification](docs/VERIFICATION.md) for the checks performed in the running DSH installation and what remained unverified.

## Contributing

Issues and pull requests are welcome. Run `npm run verify` before opening a PR, and describe the DSH version and platform you tested.

## AI / LLM index

A concise machine-readable overview for AI assistants and search tools is available in [llms.txt](llms.txt).

## Related

- [dsh-skills-atlas](https://github.com/NF000/dsh-skills-atlas) — a focused Skills manager for DSH.

## License

[MIT](LICENSE). Not affiliated with DeepSeek; "DeepSeek" and its marks belong to their owner.

## Listing authorization

本项目授权 [DSH Plugin](https://dsh-plugin.org/) 收录本仓库，并在该站展示插件信息。

This project authorizes [DSH Plugin](https://dsh-plugin.org/) to list this repository and display plugin information on that site.
