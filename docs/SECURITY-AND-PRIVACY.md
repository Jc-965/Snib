# Security and privacy

An app that reads your entire inbox to find six digits is a large trust ask. This document is the trust story: what Snib can see, what it stores, and what it will never do. Every claim here is a design constraint, not marketing.

## Principles

1. **Local only.** Mail is fetched from your mail server to your machine and processed there. No Snib server exists. The only network connections are to your own mail provider (and, only if you explicitly enable the LLM fallback, to the model provider you configure).
2. **Read the minimum.** Snib fetches headers and bodies of new messages in the watched mailbox. It never fetches attachments, never scans history beyond the reconnect catch-up window, and never touches other mailboxes.
3. **Store the minimum.** Message bodies are processed in memory and dropped. The only persisted things are configuration, credentials (encrypted), and a small recent-payloads list (codes expire from it after minutes).
4. **Precision protects privacy too.** A misfire that copies a bank balance to the clipboard is both a correctness bug and a privacy bug. The confidence gate exists for both reasons.

## Credentials

- v1 uses a Gmail **app password**: a 16-character password Google issues for one app, revocable on its own, requiring 2-step verification on the account. It grants IMAP access only to whoever holds it, so it is stored encrypted via Electron `safeStorage` (Keychain-backed on macOS, DPAPI on Windows) and never written to config, logs, or crash reports.
- The Gmail API adapter (later) uses OAuth with the narrowest workable scope, `gmail.readonly`, plus `gmail.modify` only if the user turns on cleanup (archiving needs write access). Scopes are requested when the feature is enabled, not up front.

## Threat model

| Threat | Answer |
|---|---|
| Snib's author reads your mail | Impossible by architecture: no server, open source, network egress limited to your mail host |
| Malware on the machine reads the clipboard | Real macOS/Windows limitation: the clipboard is readable by any app. Mitigations: clipboard restore after 2 minutes, an auto-type-only mode that skips the clipboard entirely, and the code notification display being optional |
| Laptop stolen while unlocked | Recent-payloads list holds only expired codes within minutes, credentials are OS-encrypted at rest |
| Config file exfiltrated | Contains no secrets by design |
| Malicious email crafted to exploit the parser | Bodies are parsed by mailparser, never rendered, never executed. No webview ever displays mail content |
| A code email itself is a phishing lure | Snib only surfaces what arrived, same as the inbox would. Magic-link delivery shows the destination domain in the notification so the user sees where the click goes |

## Permissions the app asks for, and when

| Permission | When asked | Why |
|---|---|---|
| Notifications | first run | the entire product surface |
| Login item | first run, declinable | useless if not running |
| Accessibility (macOS) | only when the user enables auto-type | posting keystrokes requires it, and it is a powerful permission, so it stays opt-in |

## Logging policy

Local log file, rotated, no message bodies, no subjects, no codes, no addresses beyond the account's own. A log line looks like: `msg uid=4812 prefilter=pass candidates=2 top=0.91 delivered=code`. Enough to debug a miss with the user's cooperation, useless to an attacker.

## Cleanup and the deleted-mail question

Auto-archiving code emails (Phase 2) is off by default and archives rather than deletes, so nothing is ever destroyed. Apple's equivalent feature auto-deletes, which is bolder than a third-party app should be.
