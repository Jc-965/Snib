# Context and vocabulary

Every document and eventually every identifier in this repo uses these terms. When code and conversation share one vocabulary, design discussions stay short.

## Domain terms

- **Code**: a short secret a service emails you to prove you own the address. Usually 4 to 8 digits, sometimes letters ("G-482913"). Also called OTP (one-time password) or 2FA code elsewhere. In this repo, always "code".
- **Magic link**: a sign-in URL emailed instead of a code. Clicking it completes the login.
- **Payload**: the thing extracted from a message, either a code or a magic link.
- **Message**: one email, already decoded from raw MIME into sender, subject, text body, and HTML body. MIME is the email wire format that wraps bodies and attachments.
- **Source**: anything that produces messages. v1 has one source, an IMAP connection. A Gmail API source comes later.
- **Extraction**: the pure function from a message to zero or more scored payload candidates.
- **Confidence**: the extractor's score for a candidate, 0 to 1. Below the threshold, Snib stays silent.
- **Delivery**: getting the payload to the user, via clipboard, notification, auto-type, or opening a browser.
- **Fill event**: the moment the user actually uses a payload (pastes the code, clicks the link). Cleanup actions hang off this event.
- **Cleanup**: what happens to the email after the fill event, such as archiving it.

## Fixed decisions

Recorded as Architecture Decision Records (ADRs) in [docs/adr/](docs/adr/). An ADR is a short note that captures one decision, why it was made, and what it rejected, so future work does not relitigate it.

1. [ADR-0001](docs/adr/0001-scope-email-only.md): email is the only source, ever.
2. [ADR-0002](docs/adr/0002-typescript-electron-stack.md): TypeScript core, Electron shell.
3. [ADR-0003](docs/adr/0003-imap-idle-first.md): IMAP IDLE before Gmail API.
4. [ADR-0004](docs/adr/0004-rule-based-extraction.md): deterministic extraction, LLM only as an optional fallback.
5. [ADR-0005](docs/adr/0005-clipboard-first-delivery.md): clipboard plus notification before auto-type.
