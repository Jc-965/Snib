# ADR-0001: Email is the only source

Status: accepted, 2026-08-28

## Context

Verification payloads arrive over SMS, iMessage, email, WhatsApp, and authenticator apps. A tool could try to cover all of them.

## Decision

Snib reads email and nothing else, permanently.

## Why

- SMS is already served: Apple natively, 2FHey for cross-browser on Mac. Email is where the gap is (Apple Mail dependency, magic links unhandled, Windows uncovered).
- Reading the Messages database on macOS requires Full Disk Access, a much broader permission than an IMAP login that the user provides.
- With one source, the privacy promise is easy to state and check: Snib connects to the inbox you gave it and to nothing else.
- Every additional source multiplies platform-specific code for the smallest part of the product's value.

## Consequences

- Users still need Apple's or 2FHey's SMS handling alongside Snib. The tools work side by side.
- The documentation and the setup can state the narrow scope clearly.
