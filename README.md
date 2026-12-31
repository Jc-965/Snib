<div align="center">

<img src="docs/images/logo.svg" alt="" width="72">

# Snib

**A Mac menu bar app that copies sign-in codes from your email as soon as they arrive.**

[Getting started](#getting-started) · [How it works](#how-it-works) · [Privacy](#privacy) · [Architecture](docs/ARCHITECTURE.md)

<img src="docs/images/settings.webp" alt="The Snib settings window with fields for the email address and app password, and the status Watching your inbox." width="380">

</div>

When a website emails you a verification code, Snib copies it to your clipboard and shows a
notification. You paste the code without opening your inbox. If the email has a sign-in link
instead, clicking the notification opens it in your browser.

Snib runs on your Mac and connects only to your own mail server. It works with Gmail and with
other providers that support IMAP and app passwords.

A snib is the small catch on a door lock.

## What you see

| Email | What Snib does | Notification |
|---|---|---|
| A verification code from GitHub | Copies `481952` | **Code 481952 from GitHub:** Copied to clipboard. Press ⌘V to paste. |
| A sign-in link from Slack | Waits for your click, then opens the link | **Sign-in link from Slack:** Click to open myteam.slack.com |
| A bank statement, invoice, or delivery update | Nothing | None |

The menu bar icon shows whether Snib is watching your inbox, reconnecting, or unable to sign in.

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

The settings window opens on the first start. Enter these values:

| Setting | Value | Default |
|---|---|---|
| Email address | The account to watch | None |
| App password | The password you created for Snib, not your normal password | None |
| IMAP host | Your provider's mail server | `imap.gmail.com` |
| Mailbox | The folder to watch | `INBOX` |

macOS asks whether Snib may show notifications. To start Snib automatically, choose **Launch at
Login** in its menu.

## How it works

```mermaid
flowchart LR
    M[Mail server] -- new email --> F{Recent, and mentions<br>a code or sign-in?}
    F -- no --> N[Do nothing]
    F -- yes --> C[Find possible codes<br>and links]
    C --> S[Score each one]
    S --> G{0.8 or higher?}
    G -- no --> N
    G -- code --> P[Copy and notify]
    G -- link --> L[Notify and wait<br>for a click]
```

Snib keeps a connection to your mail server open with IMAP IDLE, so the server announces new mail
right away. It ignores messages that are older than ten minutes, such as mail that arrived while
your Mac was asleep.

The email is searched with fixed rules. Every possible code gets a score between 0 and 1, and only
the best one is used if it reaches 0.8. A wrong code on your clipboard is worse than a missed one,
so words such as "invoice" or "tracking" lower the score more than any single clue raises it.

These are two of the test emails:

| Clue | GitHub: "Verification code: 481952" | Bank: "account ending 4482" |
|---|---|---|
| Near a word such as "code" or "sign in" | +0.35 | +0.35 |
| Directly beside such a word | +0.15 | |
| Number of digits | +0.15 | +0.05 |
| The subject mentions a code or sign-in | +0.15 | |
| Large or bold in the email | +0.25 | |
| The only possible code | +0.10 | +0.10 |
| Near words about money | | −0.50 |
| Near "ending" or "last 4" | | −0.30 |
| **Score, limited to 0 to 1** | **1.0: copied** | **0: ignored** |

## Privacy

- Your email is processed in memory on your Mac and is not saved. Snib has no server and no
  analytics.
- Your app password is encrypted with a key from the macOS Keychain.
- Snib only reads the mailbox that you choose. It doesn't change, move, or delete any mail.
- A copied code stays on the clipboard until you copy something else. Other apps can read the
  clipboard while it is there.

[docs/SECURITY-AND-PRIVACY.md](docs/SECURITY-AND-PRIVACY.md) describes what is stored and where the
limits are.

## Limitations

- Snib is an early version for macOS. There is no signed download yet, and it hasn't been tested on
  Windows or Linux.
- It watches one mailbox of one account.
- It reads email only. Codes from text messages and authenticator apps are not supported.
- Unusual code formats can be missed. You will still find those codes in your inbox.

## Testing

```
pnpm test
```

The main test runs the rules on 54 sample emails: 26 with a code, 8 with a sign-in link, and 20 that
must be ignored, such as invoices, tracking numbers, and calendar invitations. It fails if precision
falls below 99% or recall below 90%.

All 54 currently give the right result. The rules were tuned on these same samples, so this protects
against regressions and doesn't measure accuracy on real mail. If Snib gets an email wrong, add a
sample with the same structure and invented contents before changing a rule.

## Project structure

```
Snib/
├── packages/
│   ├── core/             Rules, scoring, and delivery logic, without network or Electron code
│   │   └── test/         Tests and the 54 sample emails
│   └── adapters-node/    IMAP connection, reconnecting, and email parsing
├── apps/
│   └── desktop/          Electron app: menu bar icon, settings, clipboard, notifications
├── tools/
│   ├── spike-cli/        Watches an inbox from the terminal
│   └── notify-smoke/     Checks whether macOS shows notifications from a development build
└── docs/                 Architecture, privacy, and decision records
```

[CONTEXT.md](CONTEXT.md) defines the terms used in the code, and [docs/adr/](docs/adr/) records the
main design decisions with their alternatives.

## License

Snib is available under the [MIT License](LICENSE). The bundled Schibsted Grotesk and JetBrains Mono
fonts use the SIL Open Font License. Their license texts are in
[apps/desktop/src/renderer/assets/fonts](apps/desktop/src/renderer/assets/fonts).
