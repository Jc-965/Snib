# ADR-0003: IMAP IDLE first, Gmail API later

Status: accepted, 2026-08-28

## Context

Two ways to see new Gmail fast: the Gmail REST API with push notifications (requires a Google Cloud project, OAuth consent screen, and a Pub/Sub push endpoint), or IMAP with the IDLE extension (the server holds the connection open and announces new mail immediately). Snib should also work for non-Gmail providers.

## Decision

v1 watches mail over IMAP IDLE, authenticated with a Gmail app password. The Gmail API becomes a second `MailSource` adapter later.

## Why

- **Provider-agnostic by construction.** The same adapter serves Gmail, Outlook, Fastmail, and iCloud on day one.
- **No cloud setup.** Gmail API push requires a Pub/Sub endpoint, which means either a hosted component (violates local-only) or polling (worse latency than IDLE). IMAP IDLE needs nothing but the user's credentials.
- **Latency is equivalent.** IDLE delivers new-mail events in about a second, well inside the 5-second budget.

## Alternatives rejected

- **Gmail API with polling:** simplest OAuth path but burns quota and adds latency for no benefit over IDLE.
- **Gmail API with push:** best-in-class delivery but needs hosted infrastructure. Wrong trade for a local-only v1.
- **Watching Apple Mail's local store:** recreates the exact dependency (Apple Mail configured and running) this project exists to remove.

## Consequences

- Onboarding requires creating an app password, which Google hides behind 2-step verification settings. Acceptable for v1 whose first user is the author. Recorded as an open question in the project plan.
- Google has been narrowing app-password availability for years. The `MailSource` port exists so a Gmail API OAuth adapter (XOAUTH2 over IMAP, or full REST) can be swapped in without core changes when that day comes.
- The adapter owns reconnect-and-catch-up logic (fetch UIDs above the last seen) because IDLE connections drop on sleep and network changes.
