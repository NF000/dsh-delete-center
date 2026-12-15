# Verification

This file records what was actually checked against the running DSH installation
and what remains unverified.

## Automated checks

Run from the package root:

```sh
npm run check
npm test
```

- `node --check` covers both JavaScript halves.
- Host tests cover encoded path validation, symlink refusal, JSONL generation
  removal, archive and membership restoration after a failed delete, the
  workspace cascade and its partial-result reporting, loopback request guard,
  and serialized request handling.
- Client tests load `client.js` through a stubbed module loader and verify the
  workspace context-menu contribution, the session right-click/`…` row slot,
  the row component's menu dismissal and dialog store handoff, icon
  registration, overlay registration, and locale dictionaries.

## Running installation

Verified on 2026-12-15 against DSH `0.3.0-rc.2` in the active `desktop`
profile:

- `plugin_manager install_bundle` installed the local checkout as a linked
  profile dependency; the result reported `application: applied` with no
  warnings.
- `plugin_manager list_plugins` reports `include:dsh-delete-center` as enabled
  with `fiberPhase: active`.
- `plugin_manager list_bundles` lists the profile bundle with version `0.1.0`
  and a link source to the local checkout.
- Live Client slot inspection reports `shell.overlay` occupant
  `delete-center.dialog` (order 1000, active) and `contextMenu.icon` occupant
  `delete-center.trash` (active). The session-specific inspection reports
  `sidebar.workspaces.session.menu.item` occupant
  `delete-center.session-menu.delete` (order 500, active).
- After the review fixes, `set_plugin` on `include:dsh-delete-center` with
  `enabled: true` returned `application: applied`; the two Client slot occupants
  remained active.
- `package.json`, both locale JSON files, and the SVG icon parse; every declared
  non-wildcard export path exists. The icon is a 36×36 self-contained SVG
  (709 bytes) with no scripts, `<text>`, or `foreignObject`.
- `npm pack --dry-run` lists the expected runtime files.

No real user session or workspace was deleted during verification. The
deletion logic was exercised with temporary directories and fake services only.

## Not verified without browser control

- Opening the menus in the connected Web page.
- Rendered dialog appearance in light and dark themes.
- The visual icon at row size.
- The authenticated browser fetch path. An unauthenticated shell probe of the
  route returns `401`, so the live page invocation could not be exercised from
  outside the browser.
- Plugin Manager rendered title/description fallback from the locale resources.
  The locale files and their `meta` fields are present; rendered metadata was
  not observed.

## UI/UX review

One UI/UX review was run through a subagent against the plugin source, locale
resources, README, and the live registration evidence. It identified the
following issues, which this change set addresses:

- confirmation buttons that could read like the built-in safe `Delete
  workspace`, now mirroring the permanent deletion scope;
- the scrim and elevation now using the host modal's mask/blur/elevation tokens
  and frame insets;
- partial workspace-deletion results now returned by the Host and shown in the
  dialog instead of a bare failure;
- running-work wording that no longer implies a recoverable archive step;
- the target and consequence list included in `aria-describedby`, plus a focus
  trap that handles container or outside focus;
- localized messages for known Host error codes; the write routes remain
  loopback-only.

The review could not observe rendered menus, focus return, or light/dark
appearance because browser control was unavailable. Enumeration of specific
active work (jobs, subagents, reminders) is also not implemented; the dialog
states that the current turn and related background work are stopped.

## Follow-up: session right-click row

After a session deletion action still did not appear in the right-click menu,
the session entry moved off the generic context-menu provider:

- the delete row now registers in `sidebar.workspaces.session.menu.item`, the
  documented slot for external Session menu React rows. The session row's
  right-click and `…` menus both render this slot.
- the Client no longer hides the action behind a hostname check or relies on
  the context menu's `afterContent` footer placement. The Host write routes
  remain loopback-only and return a localized error otherwise.
- the row renders a `role="menuitem"` danger button, dismisses the menu through
  `useMenuOpenState`, and opens the existing confirmation dialog.

The earlier row-hover button and header-menu additions were removed, leaving
the session row's right-click/`…` menu as the session deletion entry. Live slot
inspection confirms `delete-center.session-menu.delete` is active in
`sidebar.workspaces.session.menu.item`. The menu itself still could not be
clicked or visually inspected from this session; blank session rows have no
DSH row menu, so that entry is not available for them.

## Follow-up: hide the deleted row immediately

The first deletion code removed the archive marker for a cold session after its
logs were gone. That let a stale Client session-list row come back into the
sidebar even though the stored session no longer existed; a second delete then
reported `session-not-found`.

The Host now keeps the archive marker for both cold and live sessions. The
archive write is what the Workspace archive stream uses to hide the row
immediately, while the marker itself is harmless once the session log is gone.
The Client's `session-not-found` message now also tells the user to refresh to
clear any residual row. Host tests assert that a deleted session stays in
`archivedSessionIds`, and that a failed delete still restores the prior archive
state.
