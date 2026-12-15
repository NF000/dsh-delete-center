# Delete Center for DeepSeek Harness

English | [中文](README.zh.md)

Permanent, user-confirmed deletion for DSH sessions and workspaces. The shipped
DSH surfaces intentionally keep Workspace removal non-destructive and offer
archive instead of delete for sessions; this plugin adds the explicitly
destructive path without exposing it to agents.

## What it adds

- **Session row button:** a hover trash button at the end of each session row
  (on hover-capable pointers) opens the same confirmation dialog.
- **Session menus:** `Delete session permanently…` / `永久删除会话…`
  - Available from a session row's `…` menu, its right-click menu, and the open
    session's header `…` menu.
- **Workspace menu:** `Delete workspace and sessions permanently…` /
  `永久删除工作区及会话…`
  - Available from a workspace row's `…` menu and its right-click menu.

Selecting either action opens a host-themed confirmation dialog. The deletion
runs only after the final button is pressed, and a failure stays visible in the
dialog.

## What each action does

### Delete session permanently

1. Stops and archives the session, including its running turn and work its
   activity providers report.
2. Waits briefly for a live agent to become idle.
3. Removes every committed JSONL generation in that session's own directory
   (`session.jsonl`, `session.vN.jsonl`, and their `.zstd` variants).
4. Detaches the session from every workspace account.
5. Removes the archive marker when the session is no longer live.

The dialog's confirmation is final. There is no recycle bin and no undo.

### Delete workspace and sessions permanently

1. Deletes every session the workspace currently lists, using the session flow
   above.
2. Removes the workspace registration.

The workspace folder and all project files are always left untouched. Use the
built-in `Delete workspace` action when you only want to remove the
registration and keep its sessions.

## Usage

1. Open the Plugins page and enable **Workspace and session deletion**.
2. In the sidebar, hover a session row and click its trash button, or open the
   row's `…` menu (or right-click the row) and choose **Delete session
   permanently…**. The open session's header `…` menu offers the same action.
3. To remove a project and its recorded sessions, open the workspace row's menu
   (or right-click it) and choose **Delete workspace and sessions
   permanently…**.
4. Review the dialog and confirm.

The labels are localized in Chinese and English.

## Requirements and limitations

- **DSH:** `0.3.0-rc.2` or a later `0.3.x` release (`engines.dsh` is
  `^0.3.0-rc.2`).
- **Storage:** JSONL session persistence, which is the default and the only
  backend whose per-session directory layout this plugin deletes. A session on
  another backend is refused with an `unsupported-storage` error.
- **Local page only:** the write routes accept only loopback, same-origin POST
  requests with the plugin's own header. A remote browser or another machine
  cannot invoke them.
- **Running sessions:** DSH `0.3.0-rc.2` has no per-session Agent dispose API.
  A running session is stopped, archived, detached, and has its logs removed
  immediately, but the live host process keeps that Agent's in-memory state
  until DSH restarts. Restart DSH to clear it completely. The row is hidden
  from the normal sidebar as soon as the archive write commits.
- **Scope:** deleting one session does not cascade to its forks or child
  sessions. Deleting one workspace does not touch sessions that are not in its
  current account. Workspace deletion is not atomic: if one member fails, the
  earlier members stay deleted and the workspace registration remains; the
  dialog reports how many sessions were already removed.
- **Blank sessions:** DSH hides a blank session row's `…` menu and quick
  actions, so the row button and row menu are absent there. Use the open
  session's header `…` menu to delete a blank session.
- **Attachments:** image attachments are content-addressed and shared across
  sessions, so their store is not purged.
- **Other files:** session-owned directories containing files outside the
  committed session-log generations keep those files; the plugin removes only
  the log generations and removes the directory only when it becomes empty.
- **No agent tools:** deletion remains a user-only action. The package registers
  no model-facing tool.
- **No recycle bin:** every confirmation is permanent.

## How it works

The Host half injects the shipped `webServer`, `workspaceController`,
`workspaceRegistry`, `sessionPersistence`, and optional `agents` services. It
registers two routes under `/delete-center`, serializes them through one queue,
and verifies that a session log path still belongs to the exact encoded session
id before removing anything.

The Client half registers:

- three `contextMenus` contributions (`session`, `sessionHeader`, and
  `workspace` targets);
- a `sidebar.workspaces.session.row.action` hover button;
- a `contextMenu.icon` trash glyph;
- a `shell.overlay` confirmation dialog using DSH theme tokens and locale.

## Development

```sh
npm run check
npm test
```

The tests cover the encoded-path safety check, JSONL log removal, archive and
restore behavior around a failed delete, workspace cascade deletion, the
loopback request guard, and the Client slot/menu wiring. The package has no
runtime dependencies beyond Node built-ins and the host-supplied React.

## Verification status

See [Verification](docs/VERIFICATION.md) for the checks performed in the
running DSH installation and what remained unverified.

## License

MIT
