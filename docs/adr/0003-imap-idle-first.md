# ADR-0003: IMAP IDLE first, Gmail API later

Status: accepted, 2026-08-28

## Context

There are two ways to receive new Gmail messages quickly: the Gmail REST API with push notifications (requires a Google Cloud project, OAuth consent screen, and a Pub/Sub push endpoint), or IMAP with the IDLE extension (the server holds the connection open and announces new mail immediately). Snib should also work for non-Gmail providers.

## Decision

Snib watches mail over IMAP IDLE, authenticated with a Gmail app password. A Gmail API adapter could be added later as a second `MailSource`.

## Why

- **More than Gmail.** The same adapter works with any provider that offers IMAP and app passwords. Only Gmail has been used so far.
- **No cloud setup.** Gmail API push requires a Pub/Sub endpoint, which means either a hosted component (violates local-only) or polling (worse latency than IDLE). IMAP IDLE needs nothing but the user's credentials.
- **Speed.** With IDLE, the server announces new mail as it arrives.

## Alternatives rejected

- **Gmail API with polling:** simplest OAuth path but burns quota and adds latency for no benefit over IDLE.
- **Gmail API with push:** best-in-class delivery but needs hosted infrastructure. That conflicts with running only on the user's computer.
- **Watching Apple Mail's local store:** recreates the exact dependency (Apple Mail configured and running) this project exists to remove.

## Consequences

- Onboarding requires creating an app password, which Google hides behind 2-step verification settings. That is acceptable for a first version.
- Google has been narrowing app-password availability for years. The `MailSource` interface allows an adapter with OAuth to replace this one without changes to the core.
- The adapter owns reconnect-and-catch-up logic (fetch UIDs above the last seen) because IDLE connections drop on sleep and network changes.
