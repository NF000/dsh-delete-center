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
  three context-menu contributions (`session`, `sessionHeader`, `workspace`),
  the session-row hover button registration, icon registration, overlay
  registration, locale dictionaries, dialog store handoff, and local-page
  gating.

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
  `delete-center.trash` (active). The follow-up inspection also reports
  `sidebar.workspaces.session.row.action` occupant `delete-center.delete`
  (order 300, active).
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
- localized messages for known Host error codes and loopback gating of the menu
  entries.

The review could not observe rendered menus, focus return, or light/dark
appearance because browser control was unavailable. Enumeration of specific
active work (jobs, subagents, reminders) is also not implemented; the dialog
states that the current turn and related background work are stopped.

## Follow-up: session entry points

The first delivered Client half exposed session deletion only through the
session row's context menu. The follow-up adds two more entry points:

- a trash button in the row's quick-action strip
  (`sidebar.workspaces.session.row.action`, order 300, after the built-in
  archive and pin buttons);
- a `Delete session permanently…` row in the open session's header `…` menu
  (`sessionHeader` target), which also covers blank sessions whose row has no
  `…` menu or hover actions.

The three menu contributions and the row slot registration were re-tested; the
live row-slot occupant is active. The menus themselves still could not be
clicked or visually inspected from this session.
