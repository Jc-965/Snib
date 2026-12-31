// Engine tests: emit a fixture message through a fake source, assert on
// recording doubles. No network, no Electron (docs/ARCHITECTURE.md).
import { describe, expect, it } from 'vitest'
import { createEngine } from '../src/engine.js'
import type { MailSource, MailStatus } from '../src/ports/index.js'
import type { Message } from '../src/index.js'

function fixtureMessage(over: Partial<Message> = {}): Message {
  return {
    id: 'INBOX:1',
    from: { name: 'GitHub', address: 'noreply@github.com' },
    subject: '[GitHub] Please verify your device',
    receivedAt: new Date(),
    text: 'Your verification code is 481952.',
    ...over,
  }
}

class FakeMailSource implements MailSource {
  private handler: ((m: Message) => void) | null = null
  private statusHandler: ((s: MailStatus) => void) | null = null
  started = 0
  stopped = 0

  onMessage(h: (m: Message) => void): void {
    this.handler = h
  }
  onStatus(h: (s: MailStatus) => void): void {
    this.statusHandler = h
  }
  async start(): Promise<void> {
    this.started++
  }
  async stop(): Promise<void> {
    this.stopped++
  }
  emit(m: Message): void {
    this.handler?.(m)
  }
  emitStatus(s: MailStatus): void {
    this.statusHandler?.(s)
  }
}

function recorders() {
  const notifications: { title: string; body: string }[] = []
  const clipboard: string[] = []
  const opened: string[] = []
  const statuses: MailStatus[] = []
  return {
    notifications,
    clipboard,
    opened,
    statuses,
    ports: {
      notifier: {
        notify(n: { title: string; body: string; onClick?: () => void }): void {
          notifications.push({ title: n.title, body: n.body })
        },
      },
      clipboard: { write: async (t: string) => void clipboard.push(t) },
      opener: { open: async (u: string) => void opened.push(u) },
    } satisfies import('../src/index.js').EnginePorts,
  }
}

describe('engine', () => {
  it('copies a code to the clipboard and notifies, naming the sender', async () => {
    const source = new FakeMailSource()
    const r = recorders()
    const engine = createEngine(source, r.ports)
    await engine.start()

    source.emit(fixtureMessage())
    await engine.idle()

    expect(r.clipboard).toEqual(['481952'])
    expect(r.notifications).toHaveLength(1)
    expect(r.notifications[0]?.title).toContain('481952')
    expect(r.notifications[0]?.title).toContain('GitHub')
  })

  it('notifies for a magic link and opens it only on click', async () => {
    const source = new FakeMailSource()
    const r = recorders()
    let click: (() => void) | undefined
    r.ports.notifier.notify = (n) => {
      r.notifications.push({ title: n.title, body: n.body })
      click = n.onClick
      return {}
    }
    const engine = createEngine(source, r.ports)
    await engine.start()

    source.emit(
      fixtureMessage({
        from: { name: 'Slack', address: 'no-reply@slack.com' },
        subject: 'Sign in to Slack',
        text: 'Click to sign in.',
        html: '<a href="https://myteam.slack.com/ssb/signin?t=vXk29QpLmZ">Sign in to Slack</a>',
      }),
    )
    await engine.idle()

    expect(r.clipboard).toEqual([])
    expect(r.opened).toEqual([])
    expect(r.notifications).toHaveLength(1)
    click?.()
    expect(r.opened).toEqual(['https://myteam.slack.com/ssb/signin?t=vXk29QpLmZ'])
  })

  it('stays completely silent for a message with no payload', async () => {
    const source = new FakeMailSource()
    const r = recorders()
    const engine = createEngine(source, r.ports)
    await engine.start()

    source.emit(
      fixtureMessage({ subject: 'Lunch?', text: 'See you at noon.' }),
    )
    await engine.idle()

    expect(r.clipboard).toEqual([])
    expect(r.notifications).toEqual([])
  })

  it('uses the threshold it was given', async () => {
    const source = new FakeMailSource()
    const r = recorders()
    const engine = createEngine(source, r.ports, { threshold: 1.1, maxAgeMinutes: 10 })
    await engine.start()

    source.emit(fixtureMessage())
    await engine.idle()

    expect(r.clipboard).toEqual([])
  })

  it('keeps watching after one message extraction throws', async () => {
    const source = new FakeMailSource()
    const r = recorders()
    const engine = createEngine(source, r.ports)
    await engine.start()

    // receivedAt of undefined makes the prefilter age check throw.
    source.emit(fixtureMessage({ receivedAt: undefined as unknown as Date }))
    source.emit(fixtureMessage())
    await engine.idle()

    expect(r.clipboard).toEqual(['481952'])
  })

  it('forwards source status and starts/stops the source', async () => {
    const source = new FakeMailSource()
    const r = recorders()
    const engine = createEngine(source, r.ports)
    engine.onStatus((s) => r.statuses.push(s))
    await engine.start()
    source.emitStatus('connected')
    source.emitStatus('reconnecting')
    await engine.stop()

    expect(source.started).toBe(1)
    expect(source.stopped).toBe(1)
    expect(r.statuses).toEqual(['connected', 'reconnecting'])
  })
})
