# Context and vocabulary

The code and the documents use these terms with the meanings below.

## Domain terms

- **Code**: a short secret a service emails you to prove you own the address. Usually 4 to 8 digits, sometimes letters ("G-482913"). Also called OTP (one-time password) or 2FA code elsewhere. In this repo, always "code".
- **Magic link**: a sign-in URL emailed instead of a code. Clicking it completes the login.
- **Payload**: the thing extracted from a message, either a code or a magic link.
- **Message**: one email, already decoded from raw MIME into sender, subject, text body, and HTML body. MIME is the email wire format that wraps bodies and attachments.
- **Source**: anything that produces messages. The only source today is an IMAP connection.
- **Extraction**: the pure function from a message to zero or more scored payload candidates.
- **Confidence**: the extractor's heuristic score for a candidate, 0 to 1. Below the threshold, Snib stays silent.
- **Delivery**: getting the payload to the user, through the clipboard, a notification, or the browser.

## Fixed decisions

The main decisions are recorded in [docs/adr/](docs/adr/). Each architecture decision record (ADR) states one decision, the reasons for it, and the alternatives.

1. [ADR-0001](docs/adr/0001-scope-email-only.md): email is the only source.
2. [ADR-0002](docs/adr/0002-typescript-electron-stack.md): TypeScript core, Electron shell.
3. [ADR-0003](docs/adr/0003-imap-idle-first.md): IMAP IDLE before Gmail API.
4. [ADR-0004](docs/adr/0004-rule-based-extraction.md): deterministic, rule-based extraction.
5. [ADR-0005](docs/adr/0005-clipboard-first-delivery.md): codes are delivered through the clipboard and a notification.
