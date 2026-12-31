// Watches an inbox from the terminal and prints what Snib would deliver, without the desktop app.
//
// Usage:
//   SNIB_EMAIL=you@gmail.com SNIB_PASSWORD='app password' pnpm --filter @snib/spike-cli start
//
// Optional: SNIB_HOST (default imap.gmail.com), SNIB_MAILBOX (default INBOX).
import { ImapFlow } from 'imapflow'
import { simpleParser } from 'mailparser'
import { deliverable, extract, type Message } from '@snib/core'

const email = process.env.SNIB_EMAIL
const password = process.env.SNIB_PASSWORD
const host = process.env.SNIB_HOST ?? 'imap.gmail.com'
const mailbox = process.env.SNIB_MAILBOX ?? 'INBOX'

if (!email || !password) {
  console.error('Set SNIB_EMAIL and SNIB_PASSWORD (a Gmail app password), then rerun.')
  process.exit(1)
}

let lastSeenUid = 0

async function handleNewMail(client: ImapFlow): Promise<void> {
  for await (const msg of client.fetch(
    { uid: `${lastSeenUid + 1}:*` },
    { uid: true, source: true },
  )) {
    if (msg.uid <= lastSeenUid) continue
    lastSeenUid = Math.max(lastSeenUid, msg.uid)
    if (!msg.source) continue
    const parsed = await simpleParser(msg.source)
    const message: Message = {
      id: `${mailbox}:${msg.uid}`,
      from: {
        name: parsed.from?.value[0]?.name ?? '',
        address: parsed.from?.value[0]?.address ?? '',
      },
      subject: parsed.subject ?? '',
      receivedAt: parsed.date ?? new Date(),
      text: parsed.text ?? '',
      html: typeof parsed.html === 'string' ? parsed.html : undefined,
    }
    const result = extract(message)
    const payload = deliverable(result)
    const from = message.from.address || message.from.name
    if (payload?.kind === 'code') {
      console.log(`CODE  ${payload.value}  from ${from} ("${message.subject}")`)
    } else if (payload?.kind === 'magic-link') {
      console.log(`LINK  ${payload.url}  from ${from} ("${message.subject}")`)
    } else {
      console.log(`----  no payload  from ${from} ("${message.subject}")`)
    }
    for (const c of result.candidates.slice(0, 3)) {
      console.log(`      ${c.confidence.toFixed(2)} ${JSON.stringify(c.payload)}`)
    }
  }
}

async function watch(): Promise<void> {
  const client = new ImapFlow({
    host,
    port: 993,
    secure: true,
    auth: { user: email!, pass: password! },
    logger: false,
  })
  client.on('error', (err) => console.error('connection error:', err.message))
  await client.connect()
  const lock = await client.getMailboxLock(mailbox)
  try {
    lastSeenUid = (client.mailbox === false ? 0 : client.mailbox.uidNext) - 1
    console.log(`watching ${mailbox} on ${host} for ${email} (IDLE)...`)
    client.on('exists', () => void handleNewMail(client).catch(console.error))
    // Held open by IDLE until the connection drops.
    await new Promise<void>((resolve) => client.once('close', resolve))
  } finally {
    lock.release()
  }
}

// Reconnect with backoff: IDLE connections drop on sleep and network changes.
let backoffSeconds = 1
for (;;) {
  const started = Date.now()
  try {
    await watch()
  } catch (err) {
    console.error('watcher died:', err instanceof Error ? err.message : err)
  }
  if (Date.now() - started > 60_000) backoffSeconds = 1
  console.log(`reconnecting in ${backoffSeconds}s...`)
  await new Promise((r) => setTimeout(r, backoffSeconds * 1000))
  backoffSeconds = Math.min(backoffSeconds * 2, 60)
}
