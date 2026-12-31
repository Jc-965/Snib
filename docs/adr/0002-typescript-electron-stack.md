# ADR-0002: TypeScript core, Electron shell

Status: accepted, 2026-08-28

## Context

The app must run as a background tray utility on macOS and later Windows. It needs live IMAP, robust parsing of real-world HTML email, notifications with action buttons, clipboard access, and eventually synthetic keystrokes. Candidate stacks: native per platform (Swift, then C#), Flutter desktop, Electron with TypeScript.

## Decision

TypeScript everywhere. A pure core package, a Node adapter package for IMAP, and one Electron shell serving both macOS and Windows.

## Why

- **Email libraries.** Node has `imapflow` for IMAP with IDLE and `mailparser` for MIME and HTML decoding. Both are mature. The Dart and Swift alternatives I looked at cover less, and reliable HTML parsing matters most in this project.
- **One codebase, two desktops.** A Windows version needs new adapters, and the rest of the code stays the same.
- **Familiarity.** TypeScript is my strongest language, which matters for a project I build in my free time.

## Alternatives rejected

- **Swift native (then C# for Windows):** the best-behaved macOS citizen (smallest footprint, first-class Accessibility and notification APIs) but two full codebases, two new languages, and a weak Swift email-parsing story. Rejected because it would take much longer to build.
- **Flutter desktop:** one codebase in a familiar framework, but tray-only apps are second-class in Flutter, desktop plugin quality is uneven (notification actions, hidden dock icon), and `enough_mail` is far behind `imapflow` plus `mailparser`. The OS-integration work would end up in native platform channels anyway, which has the costs of Electron without its libraries.

## Consequences

- Accept roughly 150 to 250 MB resident memory for a tray utility. That is a lot for a menu bar app, but acceptable for a first version.
- **Replacing the shell later:** the shell contains no extraction logic. If the memory use becomes a problem, a native Swift menu bar UI can replace Electron while `packages/core` and the IMAP adapter keep running under plain Node behind a local socket. 
- Typing codes automatically would need a native module for each platform (CGEvent on macOS, SendInput on Windows).
