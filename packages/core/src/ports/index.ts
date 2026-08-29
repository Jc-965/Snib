// Ports the core owns. Adapters implement them (docs/ARCHITECTURE.md).
// Phase 2 ports (MessageActions, AutoTyper) arrive with the features that
// need them.
import type { Message } from '../model/index.js'

export type MailStatus = 'connected' | 'reconnecting' | 'error'

/** Driving port: pushes work INTO the core. */
export interface MailSource {
  /** Long-lived. Emits each new message exactly once. Implementations own
   *  reconnection and catch-up after gaps. */
  onMessage(handler: (m: Message) => void): void
  onStatus(handler: (s: MailStatus) => void): void
  start(): Promise<void>
  stop(): Promise<void>
}

// Driven ports: the core calls OUT through these.

export interface Notifier {
  notify(n: { title: string; body: string; onClick?: () => void }): unknown
}

export interface Clipboard {
  write(text: string): Promise<void>
}

export interface LinkOpener {
  open(url: string): Promise<void>
}
