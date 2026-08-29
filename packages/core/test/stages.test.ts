// Behavior tests for pipeline rules, through the public API only.
import { describe, expect, it } from 'vitest'
import { deliverable, extract, type Message, type Payload } from '../src/index.js'

const NOW = new Date('2026-08-28T19:05:00-07:00')

function msg(over: Partial<Message>): Message {
  return {
    id: 'test',
    from: { name: 'Service', address: 'no-reply@service.example.com' },
    subject: 'Your verification code',
    receivedAt: new Date('2026-08-28T19:00:00-07:00'),
    text: '',
    ...over,
  }
}

function deliver(m: Message): Payload | null {
  return deliverable(extract(m, undefined, NOW))
}

describe('code extraction', () => {
  it('delivers a six-digit code near a keyword', () => {
    expect(deliver(msg({ text: 'Your verification code is 481952.' }))).toEqual({
      kind: 'code',
      value: '481952',
    })
  })

  it('joins hyphen-separated digit groups', () => {
    expect(deliver(msg({ text: 'Your confirmation code is 715-830.' }))).toEqual({
      kind: 'code',
      value: '715830',
    })
  })

  it('joins space-separated digit groups', () => {
    expect(deliver(msg({ text: 'Enter this authorization code: 227 519' }))).toEqual({
      kind: 'code',
      value: '227519',
    })
  })

  it('keeps a letter prefix (G-482913)', () => {
    expect(
      deliver(msg({ text: 'G-482913 is your Google verification code.' })),
    ).toEqual({ kind: 'code', value: 'G-482913' })
  })

  it('does not treat comma-grouped numbers as codes', () => {
    expect(
      deliver(msg({ subject: 'Login tips', text: '482,913 developers signed in this year.' })),
    ).toBeNull()
  })

  it('does not deliver a year', () => {
    expect(
      deliver(msg({ text: 'Sign in changed in 2026. Nothing is required from you.' })),
    ).toBeNull()
  })
})

describe('prefilter', () => {
  it('stays silent for messages older than the age limit', () => {
    expect(
      deliver(
        msg({
          text: 'Your verification code is 481952.',
          receivedAt: new Date('2026-08-28T09:00:00-07:00'),
        }),
      ),
    ).toBeNull()
  })

  it('stays silent when no code-ish keyword appears anywhere', () => {
    expect(
      deliver(msg({ subject: 'Lunch?', text: 'Meet at 123456 Main Street?' })),
    ).toBeNull()
  })
})

describe('magic links', () => {
  it('delivers a sign-in anchor from HTML', () => {
    expect(
      deliver(
        msg({
          subject: 'Sign in to Acme',
          text: 'Sign in to Acme',
          html: '<p>Click below to sign in.</p><a href="https://acme.example.com/signin?token=xk29Q">Sign in to Acme</a>',
        }),
      ),
    ).toEqual({ kind: 'magic-link', url: 'https://acme.example.com/signin?token=xk29Q' })
  })

  it('never delivers unsubscribe or footer links', () => {
    expect(
      deliver(
        msg({
          subject: 'Weekly login tips',
          text: 'Tips inside.',
          html: '<p>Tips inside.</p><a href="https://news.example.com/account/signin">Manage your subscription</a> <a href="https://news.example.com/unsubscribe">Unsubscribe</a>',
        }),
      ),
    ).toBeNull()
  })
})

describe('gate', () => {
  it('stays silent when two similar candidates compete', () => {
    expect(
      deliver(
        msg({
          text: 'To verify your identity when calling, reference case 583920 or ticket 482913.',
        }),
      ),
    ).toBeNull()
  })
})
