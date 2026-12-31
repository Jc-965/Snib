# ADR-0005: Deliver codes through the clipboard and a notification

Status: accepted, 2026-08-28

## Context

Once a code is extracted it must reach the login form. Options: copy it to the clipboard and notify, type it into the focused field via synthetic keystrokes, or integrate with browsers per-site like Safari's native autofill. Magic links additionally need a browser opened.

## Decision

Write the code to the clipboard immediately and show a notification naming the sender. The user pastes with Command V. Magic links get a notification whose click opens the default browser. Typing the code automatically can be added later as an option. It has not been built.

## Why

- **Few permissions.** The clipboard needs none, and notifications need one prompt. Typing automatically requires the macOS Accessibility permission, which gives an app broad control over the computer. Snib should be useful without it.
- **Paste works everywhere:** every browser, every native app, every remote desktop. True autofill would need per-browser extensions, a much larger surface.
- **Fewer steps.** Without Snib, you switch to your inbox, find the email, copy the code, and switch back. With Snib, you press Command V.

## Alternatives rejected

- **Typing the code first:** This saves a key press, but Snib cannot know whether the cursor is in the right field, and it would need the Accessibility permission from the start.
- **A browser extension that fills the field:** This would be the most convenient option, but each browser needs its own extension and store review.

## Consequences

- The clipboard is readable by any app on the machine, so this choice creates the clipboard-exposure risk documented in SECURITY-AND-PRIVACY.md, and Snib does not reduce that risk yet. It could later restore the previous clipboard contents.
- Notification content showing the code is convenient but visible on screen shares. There is no setting to hide it yet.
