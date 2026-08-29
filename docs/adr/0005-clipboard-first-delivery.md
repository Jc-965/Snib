# ADR-0005: Clipboard plus notification first, auto-type later

Status: accepted, 2026-08-28

## Context

Once a code is extracted it must reach the login form. Options: copy it to the clipboard and notify, type it into the focused field via synthetic keystrokes, or integrate with browsers per-site like Safari's native autofill. Magic links additionally need a browser opened.

## Decision

v1 delivery: write the code to the clipboard immediately and show a notification naming the sender. The user pastes with Command V. Magic links get a notification whose click opens the default browser. Auto-type ships in Phase 2 as an addition, not a replacement.

## Why

- **Zero new permissions.** Clipboard and notifications need nothing beyond the notification prompt. Auto-type requires the macOS Accessibility permission, the scariest ask in the product, so it must not gate first-run value.
- **Paste works everywhere:** every browser, every native app, every remote desktop. True autofill would need per-browser extensions, a much larger surface.
- **The flow already beats the status quo.** Today: switch to inbox, find mail, read code, retype or copy, switch back. With v1: notification appears, Command V.

## Alternatives rejected

- **Auto-type as the primary v1 path:** better ergonomics, but focus is ambiguous (is the cursor even in the code field?), typing into the wrong field is a visible misfire, and the permission ask lands before trust exists.
- **Browser extension autofill:** the polished endgame, per-browser development and store review forever. Out of scope until the desktop apps prove demand.

## Consequences

- The clipboard is readable by any app on the machine, so this choice creates the clipboard-exposure risk documented in SECURITY-AND-PRIVACY.md, mitigated by clipboard restore (Phase 2) and an eventual auto-type-only mode.
- Notification content showing the code is convenient but visible on screen shares. Ships as a setting.
