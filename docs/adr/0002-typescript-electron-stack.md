# ADR-0002: TypeScript core, Electron shell

Status: accepted, 2026-08-28

## Context

The app must run as a background tray utility on macOS and later Windows. It needs live IMAP, robust parsing of real-world HTML email, notifications with action buttons, clipboard access, and eventually synthetic keystrokes. Candidate stacks: native per platform (Swift, then C#), Flutter desktop, Electron with TypeScript.

## Decision

TypeScript everywhere. A pure core package, a Node adapter package for IMAP, and one Electron shell serving both macOS and Windows.

## Why

- **The email ecosystem decides it.** Node's `imapflow` (modern IMAP with IDLE) and `mailparser` (battle-tested MIME and HTML decoding) are the best libraries for this job in any language. Dart's and Swift's equivalents are far weaker, and HTML email parsing is exactly where this project lives or dies.
- **One codebase, two desktops.** The Windows port becomes an adapters task, not a rewrite.
- **The author's strongest language is TypeScript**, which matters for a nights-and-weekends project's momentum.

## Alternatives rejected

- **Swift native (then C# for Windows):** the best-behaved macOS citizen (smallest footprint, first-class Accessibility and notification APIs) but two full codebases, two new languages, and a weak Swift email-parsing story. Rejected for velocity, with an escape hatch below.
- **Flutter desktop:** one codebase in a familiar framework, but tray-only apps are second-class in Flutter, desktop plugin quality is uneven (notification actions, hidden dock icon), and `enough_mail` is far behind `imapflow` plus `mailparser`. The OS-integration work would end up in native platform channels anyway, giving Electron's costs without its ecosystem.

## Consequences

- Accept roughly 150 to 250 MB resident memory for a tray utility. Ugly but survivable for v1.
- **Escape hatch, designed in now:** the shell stays thin so that if the footprint proves unacceptable, a native Swift menu bar UI can replace Electron while `packages/core` and the IMAP adapter keep running under plain Node behind a local socket. This constraint is enforced by keeping all logic out of `apps/desktop`.
- Auto-type needs a native module or sidecar per platform (CGEvent on macOS, SendInput on Windows), planned in Phase 2 and 3.
