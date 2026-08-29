# Architecture

Snib is a hexagonal (ports and adapters) design. The core is pure TypeScript with no imports from Electron, Node networking, or any OS API. Everything that touches the outside world implements a port interface and lives in an adapter. This is what makes three things cheap: testing extraction against a corpus, swapping IMAP for the Gmail API, and porting to Windows.

```
                 ┌─────────────────────────────────────────────┐
                 │                 apps/desktop                │
                 │        (Electron shell, macOS + Windows)    │
                 │                                             │
   IMAP server   │  ┌───────────┐   ┌───────────────────────┐  │
  ───────────────┼─▶│ ImapMail  │   │ Electron adapters     │  │
   (Gmail, etc.) │  │ Source    │   │ Notifier, Clipboard,  │  │
                 │  │ adapter   │   │ SecretStore, Opener,  │  │
                 │  └─────┬─────┘   │ Tray, AutoTyper       │  │
                 │        │         └──────────▲────────────┘  │
                 │        │ Message            │ Delivery      │
                 │  ┌─────▼─────────────────────────────────┐  │
                 │  │            packages/core              │  │
                 │  │                                       │  │
                 │  │  Pipeline: prefilter → normalize →    │  │
                 │  │  extract → score → gate → deliver     │  │
                 │  │                                       │  │
                 │  │  Pure TypeScript. No Electron, no     │  │
                 │  │  network, no OS calls. Talks only     │  │
                 │  │  to port interfaces.                  │  │
                 │  └───────────────────────────────────────┘  │
                 └─────────────────────────────────────────────┘
```

## Repo layout (monorepo)

```
snib/
  packages/
    core/                 # the domain: models, ports, extraction, orchestration
      src/
        model/            # Message, Payload, ExtractionResult, Confidence
        ports/            # MailSource, Notifier, Clipboard, SecretStore, ...
        extract/          # the pipeline stages, all pure functions
        engine.ts         # wires source events through the pipeline to delivery
      test/
        fixtures/         # .eml corpus: real code emails + trap emails
        extract.test.ts   # corpus-driven precision/recall tests
    adapters-node/        # adapters that need Node but not Electron
      src/
        imap-source.ts    # imapflow + mailparser → Message
  apps/
    desktop/              # Electron shell
      src/main/           # tray, notifications, safeStorage, lifecycle
      src/renderer/       # the one small settings window
  tools/
    spike-cli/            # Phase 0 throwaway: IMAP IDLE → console
  docs/
```

Package manager: pnpm workspaces. Test runner: vitest. Bundler for the app: electron-vite. Distribution: electron-builder (handles signing, notarization, and installers for both OSes).

## The domain model

Small on purpose. These are the only nouns the core knows.

```ts
// A decoded email, produced by a MailSource adapter
interface Message {
  id: string              // stable ID from the source (IMAP UID + mailbox)
  from: { name: string, address: string }
  subject: string
  receivedAt: Date
  text: string            // plain-text body, possibly derived from HTML
  html?: string           // raw HTML body when present
}

// What extraction found
type Payload =
  | { kind: 'code', value: string }        // "482913", "G-482913"
  | { kind: 'magic-link', url: string }

interface ExtractionResult {
  message: Message
  candidates: Array<{ payload: Payload, confidence: number, evidence: string[] }>
}
// evidence: human-readable reasons ("within 40 chars of 'verification'",
// "sender domain matches subject brand"), kept for debugging and for the
// future 'why did/didn't this fire' UI
```

## Ports

Each port is an interface the core owns. Adapters implement them. Test doubles are trivial because every port is small.

```ts
// Driving port: pushes work INTO the core
interface MailSource {
  // Long-lived. Emits each new message exactly once. Implementations
  // own reconnection and catch-up after gaps.
  onMessage(handler: (m: Message) => void): void
  start(): Promise<void>
  stop(): Promise<void>
  onStatus(handler: (s: 'connected' | 'reconnecting' | 'error') => void): void
}

// Driven ports: the core calls OUT through these
interface Notifier {
  notify(n: {
    title: string
    body: string
    actions: Array<{ label: string, onClick: () => void }>
  }): void
}

interface Clipboard {
  write(text: string): Promise<void>
  read(): Promise<string>          // for clipboard restore (Phase 2)
}

interface LinkOpener { open(url: string): Promise<void> }

interface SecretStore {            // account credentials
  get(key: string): Promise<string | null>
  set(key: string, value: string): Promise<void>
  delete(key: string): Promise<void>
}

interface MessageActions {         // cleanup (Phase 2)
  archive(messageId: string): Promise<void>
}

interface AutoTyper {              // Phase 2, macOS Accessibility / Windows SendInput
  typeIntoFocusedField(text: string): Promise<void>
}
```

Adapter map per platform:

| Port | macOS adapter | Windows adapter | Test double |
|---|---|---|---|
| MailSource | ImapMailSource (shared) | same | FakeMailSource (emit fixtures) |
| Notifier | Electron Notification | Electron Notification (toast) | RecordingNotifier |
| Clipboard | Electron clipboard | same | InMemoryClipboard |
| SecretStore | safeStorage → Keychain | safeStorage → DPAPI | InMemorySecretStore |
| AutoTyper | native helper, Accessibility API | native helper, SendInput | RecordingTyper |
| MessageActions | ImapMailSource (move/flag) | same | RecordingActions |

`safeStorage` is Electron's built-in encryption API. On macOS it encrypts with a key held in the Keychain, on Windows with DPAPI (the OS user-account encryption service), so credentials never sit on disk in plain text.

## The extraction pipeline

The heart of the project, and deliberately a chain of pure functions so every stage is unit-testable in isolation. Precision beats recall at every stage: when unsure, stay silent.

```
Message
  │
  ▼
1. PREFILTER          cheap rejects before real work
  │                   - older than 10 minutes (startup backlog, catch-up scans)
  │                   - no code-ish keyword anywhere in subject or body
  │                     (code, verify, verification, sign in, login, OTP,
  │                      passcode, PIN, one-time, security, confirm, 认证 ...)
  ▼
2. NORMALIZE          make the body searchable
  │                   - prefer HTML body: strip tags via mailparser, but keep
  │                     text that was visually prominent (headings, large
  │                     font spans) tagged as such, since codes are usually
  │                     the biggest text in the email
  │                   - decode entities, collapse whitespace
  │                   - join digit groups separated by spaces or hyphens
  │                     ("123 456" → candidate "123456", original kept too)
  ▼
3. CANDIDATE          find everything that could be a payload
  │   GENERATION      - codes: /\b[A-Z]?-?\d{4,8}\b/ and letter-digit mixes
  │                     of length 5 to 10 with at least 2 digits
  │                   - magic links: anchors whose link text or URL path
  │                     matches sign-in verbs (login, signin, verify, auth,
  │                     magic, token) and which are not unsubscribe/footer links
  ▼
4. SCORE              per candidate, sum weighted signals into confidence 0..1
  │                   + within 60 chars of a keyword from stage 1
  │                   + was visually prominent in the HTML
  │                   + subject contains a keyword
  │                   + length 6 (the overwhelmingly common case)
  │                   − looks like a year, price, phone number, or ZIP
  │                   − appears in a sentence about orders, tracking, invoices
  │                   − multiple distinct candidates scored similarly
  │                     (real code emails almost always contain exactly one)
  ▼
5. GATE               deliver only the top candidate, only if its confidence
  │                   clears the threshold (start at 0.8, tune on the corpus)
  ▼
Delivery (via ports)
```

Stage weights and the threshold are data, not code, so tuning is a config edit plus a corpus run, not a refactor.

**LLM fallback (off by default, ADR-0004):** if the gate rejects everything but stage 1 strongly suggested a code email, an optional hook can send the (sanitized) body to a small model and treat its answer as one more scored candidate. This never overrides a confident rule-based answer, it only rescues misses. It stays off until the corpus proves the rules alone leave real recall on the table.

## Runtime flow (macOS, the common case)

```
Gmail IMAP server          ImapMailSource            core engine              Electron adapters
      │                          │                        │                          │
      │ IDLE: "new mail"         │                        │                          │
      ├─────────────────────────▶│ FETCH new UIDs         │                          │
      │◀────────────────────────▶│ mailparser → Message   │                          │
      │                          ├───────────────────────▶│ pipeline runs            │
      │                          │                        │ payload: code 482913     │
      │                          │                        ├─────────────────────────▶│ clipboard.write("482913")
      │                          │                        ├─────────────────────────▶│ notify("Code 482913 from GitHub",
      │                          │                        │                          │   actions: [Copy again])
      │                          │                        │ ...user pastes (⌘V)      │
```

Target wall-clock from message-in-inbox to code-on-clipboard: under 5 seconds. IDLE delivers the event in about 1 second, fetch and parse in under 1, pipeline in milliseconds.

## Failure handling

Silent failure is this app's worst behavior, because the user only runs it to be told things.

- **Connection state is visible.** The tray icon has three states: watching, reconnecting, error. No modal alerts.
- **Reconnect with catch-up.** On resume (laptop wake, network change), the source reconnects with exponential backoff, then fetches all messages with UID greater than the last one seen. The stage-1 age filter keeps a long-offline backlog from firing stale notifications.
- **Auth failure is the one loud error.** Wrong or revoked app password gets a notification that opens settings, since nothing works until fixed.
- **Extraction never throws outward.** A parse error on one message logs locally and drops that message. One weird email must not kill the watcher.
- **Logs are local and secret-free.** Message IDs and confidence scores, never bodies, never codes. See SECURITY-AND-PRIVACY.md.

## Configuration

One JSON file in the platform app-data directory (`~/Library/Application Support/Snib/` on macOS), written through a versioned schema so later releases can migrate it. Secrets never appear here, they live in the SecretStore. Contents: accounts (address, IMAP host, mailbox), threshold override, notification preferences, cleanup rules, LLM fallback toggle.

## Testing strategy

| Layer | How it is tested |
|---|---|
| Extraction pipeline | Corpus tests: every `.eml` fixture carries an expected outcome (`code:482913`, `link:https://...`, or `none`). The suite reports precision and recall and fails the build if precision drops below 99 percent. Every real-world miss or misfire becomes a new fixture first, then a fix. |
| Core engine | Unit tests with FakeMailSource and recording doubles: emit a fixture, assert clipboard and notifier calls. No network, no Electron. |
| ImapMailSource | Integration test against a real throwaway IMAP account, behind an env flag, exercising connect, IDLE, and reconnect-catch-up. |
| Electron shell | Thin by design. Manual smoke checklist per release plus one Playwright launch test. |

The fixture corpus is the project's most valuable asset. It grows forever and never shrinks.

Fixtures are sanitized before they enter the repo: recipient address replaced with `user@example.com`, any account numbers or personal data replaced, message structure kept byte-faithful otherwise. The codes themselves are long expired and safe to keep, since scoring depends on their position and format.

## Platform notes

**macOS.** Tray-only via `LSUIElement` (the Info.plist flag that hides the dock icon). Notifications through Electron's `Notification`, which uses the system notification center and supports action buttons. Caveat: unsigned dev builds have a history of silently failing to post notifications, and action buttons are only dependable in a signed app with a bundle identifier. Phase 0 smoke-tests this before any UI work, and ad-hoc signing is the fallback. Auto-type in Phase 2 needs the Accessibility permission and a small native helper (posting keyboard events via CGEvent), reached over a Node native module or a tiny sidecar binary. Signing and notarization through electron-builder.

**Windows.** Tray via Electron `Tray`. Toasts support buttons on Windows 10 and later, but Electron's `actions` array does not map to them: buttons require a hand-built `toastXml` payload. Budget a probe for this at the start of the port. Auto-type via `SendInput`. `safeStorage` maps to DPAPI. Installer via electron-builder NSIS target. The port should touch only `apps/desktop` platform branches, never `packages/core`.

## What would change if Electron proves too heavy

ADR-0002's escape hatch: keep `packages/core` and `adapters-node` running under plain Node, and replace only the shell with a native menu bar app (Swift) that talks to the Node process over a local socket. The extraction pipeline, corpus, and IMAP adapter all survive that move untouched. This is recorded now so shell code stays thin on purpose.
