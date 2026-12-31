// MailSource adapter: imapflow + mailparser → Message. Owns reconnection with
// backoff and catch-up after gaps (fetch UIDs above the last one seen), per
// ADR-0003. IDLE connections drop whenever the computer sleeps or changes
// networks, so a closed connection leads to a new attempt and not to an error.
import { ImapFlow } from 'imapflow'
import { simpleParser } from 'mailparser'
import type { MailSource, MailStatus, Message } from '@snib/core'

export interface ImapAccount {
  host: string
  user: string
  password: string
  mailbox: string
}

export class ImapMailSource implements MailSource {
  private messageHandler: ((m: Message) => void) | null = null
  private statusHandler: ((s: MailStatus) => void) | null = null
  private client: ImapFlow | null = null
  private running = false
  private lastSeenUid = 0

  constructor(private readonly account: ImapAccount) {}

  onMessage(handler: (m: Message) => void): void {
    this.messageHandler = handler
  }

  onStatus(handler: (s: MailStatus) => void): void {
    this.statusHandler = handler
  }

  async start(): Promise<void> {
    if (this.running) return
    this.running = true
    void this.loop()
  }

  async stop(): Promise<void> {
    this.running = false
    await this.client?.logout().catch(() => this.client?.close())
    this.client = null
  }

  private emitStatus(s: MailStatus): void {
    this.statusHandler?.(s)
  }

  private async loop(): Promise<void> {
    let backoffSeconds = 1
    while (this.running) {
      const connectedAt = Date.now()
      try {
        await this.watchOnce()
      } catch (err) {
        if (isAuthFailure(err)) {
          this.emitStatus('error')
          this.running = false
          return
        }
      }
      if (!this.running) return
      this.emitStatus('reconnecting')
      if (Date.now() - connectedAt > 60_000) backoffSeconds = 1
      await sleep(backoffSeconds * 1000)
      backoffSeconds = Math.min(backoffSeconds * 2, 60)
    }
  }

  private async watchOnce(): Promise<void> {
    const client = new ImapFlow({
      host: this.account.host,
      port: 993,
      secure: true,
      auth: { user: this.account.user, pass: this.account.password },
      logger: false,
    })
    this.client = client
    client.on('error', () => {
      /* surfaces via the closed connection; loop() handles it */
    })
    await client.connect()
    const lock = await client.getMailboxLock(this.account.mailbox)
    try {
      const uidNext = client.mailbox === false ? 1 : client.mailbox.uidNext
      if (this.lastSeenUid === 0) {
        this.lastSeenUid = uidNext - 1
      } else if (this.lastSeenUid < uidNext - 1) {
        await this.fetchNew(client) // catch-up: mail that arrived while away
      }
      this.emitStatus('connected')
      client.on('exists', () => void this.fetchNew(client).catch(() => undefined))
      await new Promise<void>((resolve) => client.once('close', resolve))
    } finally {
      lock.release()
    }
  }

  private async fetchNew(client: ImapFlow): Promise<void> {
    for await (const raw of client.fetch(
      { uid: `${this.lastSeenUid + 1}:*` },
      { uid: true, source: true },
    )) {
      if (raw.uid <= this.lastSeenUid) continue
      this.lastSeenUid = raw.uid
      if (!raw.source) continue
      const parsed = await simpleParser(raw.source)
      this.messageHandler?.({
        id: `${this.account.mailbox}:${raw.uid}`,
        from: {
          name: parsed.from?.value[0]?.name ?? '',
          address: parsed.from?.value[0]?.address ?? '',
        },
        subject: parsed.subject ?? '',
        receivedAt: parsed.date ?? new Date(),
        text: parsed.text ?? '',
        html: typeof parsed.html === 'string' ? parsed.html : undefined,
      })
    }
  }
}

function isAuthFailure(err: unknown): boolean {
  const e = err as { authenticationFailed?: boolean; responseText?: string }
  return Boolean(
    e?.authenticationFailed ||
      /auth|credentials|password/i.test(e?.responseText ?? ''),
  )
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}
