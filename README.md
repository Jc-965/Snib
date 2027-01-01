<div align="center">

<img src="docs/images/logo.svg" alt="" width="72">

# Snib

**A macOS menu bar app that automatically copies email verification codes and notifies you about sign-in links.**

[Getting started](#getting-started) · [How it works](#how-it-works) · [Privacy](#privacy) · [Architecture](docs/ARCHITECTURE.md)

<img src="docs/images/settings.webp" alt="The Snib settings window with fields for the email address and app password, and the status Watching your inbox." width="380">

</div>

Snib automatically detects verification codes in incoming emails, copies them to your clipboard,
and sends a notification so you can sign in without opening your inbox. If an email contains a
sign-in link instead, click the notification to open the link in your browser.

Snib runs entirely on your Mac and connects only to your mail server. It works with Gmail and is
designed for any provider that supports IMAP and app passwords.

## What you see

| Email | What Snib does | Notification |
|---|---|---|
| A verification code from GitHub | Copies `481952` | **Code 481952 from GitHub:** Copied to clipboard. Press ⌘V to paste. |
| A sign-in link from Slack | Waits for your click, then opens the link | **Sign-in link from Slack:** Click to open myteam.slack.com |
| A bank statement, invoice, or delivery update | Nothing | None |

The menu bar icon shows whether Snib is connected, reconnecting, unable to sign in, or not set up yet.

## Getting started

Snib currently runs from source. You need:

- macOS
- [Node.js](https://nodejs.org) 22 or later and [pnpm](https://pnpm.io) 10
- An email account with IMAP access. For Gmail, turn on
  [2-Step Verification](https://myaccount.google.com/signinoptions/two-step-verification) and
  create an [app password](https://myaccount.google.com/apppasswords).

```
git clone https://github.com/Jc-965/Snib.git
cd Snib
pnpm install
pnpm --filter @snib/desktop start
```

The settings window opens the first time you start Snib. Enter your account details:

| Setting | Value | Default |
|---|---|---|
| Email address | The account to monitor | None |
| App password | An app password created for Snib, not your regular password | None |
| IMAP host | Your provider's mail server | `imap.gmail.com` |
| Mailbox | The folder to monitor | `INBOX` |

Allow notifications when macOS asks. To start Snib automatically, select **Launch at Login** in its
menu.

## How it works

```mermaid
flowchart LR
    M[Mail server] -- new email --> F{Recent, and mentions<br>a code or sign-in?}
    F -- no --> N[Do nothing]
    F -- yes --> C[Extract candidate<br>codes and links]
    C --> S[Score each candidate]
    S --> G{Best score<br>0.8 or higher?}
    G -- no --> N
    G -- code --> P[Copy and notify]
    G -- link --> L[Notify and wait<br>for a click]
```

Snib maintains a persistent IMAP IDLE connection to receive new-mail notifications without
periodically polling your inbox. Messages more than ten minutes old are ignored, so older mail that
accumulated while your Mac was asleep does not trigger late notifications.

Snib uses deterministic extraction and weighted heuristics to score verification-code candidates.
The highest-scoring candidate is accepted only if its score meets the 0.8 threshold.

The extraction rules prioritize precision over recall. Context associated with invoices, tracking
numbers, and other unrelated numeric identifiers carries substantial negative weight to reduce false
positives. An invoice or order-tracking context subtracts 0.50, which is more than any single
positive signal adds.

The following table shows how two of the test emails are scored:

| Signal | GitHub: "Verification code: 481952" | Bank: "account ending 4482" |
|---|---|---|
| Within 60 characters of a keyword such as "code" | +0.35 | +0.35 |
| Within 30 characters of a keyword | +0.15 | |
| Number of digits | +0.15 | +0.05 |
| Keyword in the subject line | +0.15 | |
| Large or bold text | +0.25 | |
| Only candidate in the email | +0.10 | +0.10 |
| Billing or payment context | | −0.50 |
| Near "ending" or "last 4" | | −0.30 |
| **Total, clamped to the range 0 to 1** | **1.0: copied** | **0: ignored** |

## Privacy

- Emails are processed in memory on your Mac and are never saved. Snib has no backend server and no
  analytics.
- Your app password is encrypted with a key from the macOS Keychain.
- Snib reads only the mailbox you choose. It doesn't modify, move, or delete any mail.
- A copied code stays on the clipboard, where other apps can read it, until you copy something else.

[docs/SECURITY-AND-PRIVACY.md](docs/SECURITY-AND-PRIVACY.md) explains what Snib stores and which risks
remain.

## Limitations

- Snib is in early development. There is no signed download yet, and it hasn't been tested on
  Windows or Linux.
- It has been tested only with Gmail. Other providers must support IMAP over TLS on port 993.
- It monitors one mailbox in one account.
- It supports email only, not codes from text messages or authenticator apps.
- Codes in unusual formats may not be detected. They remain available in your inbox.

## Testing

```
pnpm test
```

The extraction tests cover 54 email fixtures: 26 with a verification code, 8 with a sign-in link, and
20 that must be ignored, such as invoices, tracking numbers, and calendar invitations. The suite fails
if precision falls below 99% or recall falls below 90%.

The current rules correctly classify all 54 test fixtures. Because the rules were tuned on these same
fixtures, the result guards against regressions but does not measure accuracy on real-world email. If
Snib misclassifies an email, add a fixture with the same structure and fictional content before
changing a rule.

## Project structure

```
Snib/
├── packages/
│   ├── core/             Extraction, scoring, and delivery logic, independent of IMAP and Electron
│   │   └── test/         Unit tests and the 54 email fixtures
│   └── adapters-node/    IMAP connection, reconnection, and email parsing
├── apps/
│   └── desktop/          Electron app: menu bar icon, settings, clipboard, notifications
├── tools/
│   ├── spike-cli/        Monitors an inbox from the terminal
│   └── notify-smoke/     Checks whether macOS shows notifications from a development build
└── docs/                 Architecture, privacy, and decision records
```

[CONTEXT.md](CONTEXT.md) defines the terminology used in the code, and [docs/adr/](docs/adr/) records
the main design decisions and the alternatives considered.

## License

Snib is available under the [MIT License](LICENSE). The bundled Schibsted Grotesk and JetBrains Mono
fonts use the SIL Open Font License. Their license texts are in
[apps/desktop/src/renderer/assets/fonts](apps/desktop/src/renderer/assets/fonts).
