// The only nouns the core knows. See docs/ARCHITECTURE.md and CONTEXT.md.

/** A decoded email, produced by a MailSource adapter. */
export interface Message {
  /** Stable ID from the source (IMAP UID + mailbox, or filename in tests). */
  id: string
  from: { name: string; address: string }
  subject: string
  receivedAt: Date
  /** Plain-text body, possibly derived from HTML. */
  text: string
  /** Raw HTML body when present. */
  html?: string
}

/** What extraction found. */
export type Payload =
  | { kind: 'code'; value: string }
  | { kind: 'magic-link'; url: string }

export interface Candidate {
  payload: Payload
  /** 0 to 1. Below the gate threshold, Snib stays silent. */
  confidence: number
  /** Human-readable scoring reasons, kept for debugging. */
  evidence: string[]
}

export interface ExtractionResult {
  message: Message
  candidates: Candidate[]
}
