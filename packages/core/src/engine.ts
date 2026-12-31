// Wires source events through the pipeline to delivery. Pure orchestration:
// every effect goes out through a port.
import { deliverable, extract } from './index.js'
import type { ExtractionConfig } from './extract/config.js'
import { defaultConfig } from './extract/config.js'
import type { Message } from './model/index.js'
import type { Clipboard, LinkOpener, MailSource, MailStatus, Notifier } from './ports/index.js'

export interface EnginePorts {
  notifier: Notifier
  clipboard: Clipboard
  opener: LinkOpener
}

export interface Engine {
  start(): Promise<void>
  stop(): Promise<void>
  onStatus(handler: (s: MailStatus) => void): void
  /** Settles all in-flight deliveries. For tests and orderly shutdown. */
  idle(): Promise<void>
}

export function createEngine(
  source: MailSource,
  ports: EnginePorts,
  config: ExtractionConfig = defaultConfig,
): Engine {
  const pending: Promise<void>[] = []
  const statusHandlers: ((s: MailStatus) => void)[] = []

  function senderName(m: Message): string {
    return m.from.name || m.from.address || 'unknown sender'
  }

  function handle(message: Message): void {
    let payload
    try {
      payload = deliverable(extract(message, config), config)
    } catch {
      // One weird email must not kill the watcher. Drop it.
      return
    }
    if (!payload) return

    if (payload.kind === 'code') {
      const code = payload.value
      pending.push(
        ports.clipboard.write(code).then(() => {
          ports.notifier.notify({
            title: `Code ${code} from ${senderName(message)}`,
            body: 'Copied to clipboard. Press ⌘V to paste.',
            onClick: () => void ports.clipboard.write(code),
          })
        }),
      )
    } else {
      const url = payload.url
      const domain = new URL(url).hostname
      ports.notifier.notify({
        title: `Sign-in link from ${senderName(message)}`,
        body: `Click to open ${domain}`,
        onClick: () => void ports.opener.open(url),
      })
    }
  }

  source.onMessage(handle)
  source.onStatus((s) => {
    for (const h of statusHandlers) h(s)
  })

  return {
    start: () => source.start(),
    stop: () => source.stop(),
    onStatus: (h) => statusHandlers.push(h),
    idle: async () => {
      await Promise.allSettled(pending)
    },
  }
}
