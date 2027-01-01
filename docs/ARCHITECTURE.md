# Architecture

Snib separates its extraction engine from its IMAP, Electron, and operating-system integrations. The
core package is plain TypeScript with no dependency on any of them. It defines its external
dependencies as small interfaces, called ports, which the adapters implement.

This boundary allows the extraction rules to be tested against email fixtures without a mail server.
It also allows the desktop shell or the mail connection to be replaced without changing the core.

```mermaid
flowchart LR
    I[Mail server] <-- IMAP over TLS --> A
    subgraph adapters-node
        A[ImapMailSource]
    end
    subgraph core
        E[Engine] --> X[Extraction rules]
    end
    subgraph desktop
        C[Clipboard]
        N[Notifications]
        B[Browser]
        T[Menu bar icon]
    end
    A -- Message --> E
    A -- connection status --> E
    E --> C
    E --> N
    N -- click --> B
    E --> T
```

## Packages

| Package | Responsibility |
|---|---|
| `packages/core` | The message model, the ports, the extraction rules, and the engine that coordinates them |
| `packages/adapters-node` | `ImapMailSource`, which connects with `imapflow` and parses email with `mailparser` |
| `apps/desktop` | The Electron app, including the menu bar icon, settings window, and encrypted password storage |
| `tools/spike-cli` | A command-line tool that monitors an inbox and prints what Snib would deliver |

The repository uses pnpm workspaces. The tests run with Vitest, and esbuild bundles the desktop app.

## Data model

The core types are defined in `packages/core/src/model/index.ts`:

```ts
interface Message {
  id: string                                // mailbox and IMAP UID
  from: { name: string; address: string }
  subject: string
  receivedAt: Date
  text: string
  html?: string
}

type Payload =
  | { kind: 'code'; value: string }
  | { kind: 'magic-link'; url: string }

interface Candidate {
  payload: Payload
  confidence: number                        // 0 to 1
  evidence: string[]                        // for example "+0.35 keyword nearby"
}
```

`evidence` lists every signal that contributed to the score, which makes a misclassification easy to
trace.

## Ports

| Port | Direction | Desktop implementation |
|---|---|---|
| `MailSource` | Sends messages and the connection status to the core | `ImapMailSource` |
| `Clipboard` | Called by the core to copy a code | Electron `clipboard` |
| `Notifier` | Called by the core to show a notification | Electron `Notification` |
| `LinkOpener` | Called by the core when a link notification is clicked | Electron `shell.openExternal` |

The engine tests replace all four with in-memory fakes that record each call.

## Extraction

Each message passes through a five-stage pipeline. Extraction has no side effects, and the engine
delivers the result through the ports.

```
Message
  │
  ▼
1. Prefilter         Reject messages older than ten minutes, and messages without a keyword
  │                  such as "code", "verify", or "sign in".
  ▼
2. Normalize         Convert the HTML to text, record which text was large or bold,
  │                  and collect the links.
  ▼
3. Extract           Codes of 4 to 8 digits, including "123 456" and "G-482913", and mixes
  │                  of 5 to 10 letters and digits. Links are candidates unless they look
  │                  like footer links, such as "unsubscribe" or "help".
  ▼
4. Score             Sum the weighted signals below and clamp the total to 0 to 1.
  │
  ▼
5. Threshold         Accept the highest-scoring candidate if its confidence is at least 0.8.
```

`confidence` is a heuristic score. It is not a calibrated probability that the candidate is correct.
Most negative signals outweigh any single positive signal because delivering a wrong code is worse
than missing one.

### Scoring codes

| Signal | Weight |
|---|---|
| Within 60 characters of a sign-in keyword | +0.35 |
| Large or bold in the HTML | +0.25 |
| Within 30 characters of a sign-in keyword | +0.15 |
| Six digits | +0.15 |
| Sign-in keyword in the subject | +0.15 |
| Only candidate | +0.10 |
| A mix of letters and digits, 5 to 8 characters long | +0.10 |
| Four to eight digits, but not six | +0.05 |
| Price, order, phone number, address, promotion, meeting, or travel context | −0.50 each |
| Looks like a year or a date | −0.50 |
| Support case or ticket context | −0.40 |
| Near "ending" or "last 4" | −0.30 |
| Another candidate scores within 0.15 | −0.30 |

### Scoring links

| Signal | Weight |
|---|---|
| The link text contains a phrase such as "sign in" or "verify" | +0.40 |
| The URL contains a term such as "login", "auth", or "token" | +0.30 |
| Sign-in keyword in the subject | +0.15 |
| Only candidate link | +0.10 |

The weights are defined in `packages/core/src/extract/score.ts`. The maximum message age and the
confidence threshold are defined in `packages/core/src/extract/config.ts`.

## From email to clipboard

```mermaid
sequenceDiagram
    participant S as Mail server
    participant A as ImapMailSource
    participant E as Engine
    participant D as Desktop app
    A->>S: Open the mailbox and wait (IDLE)
    S-->>A: A new message has arrived
    A->>S: Fetch messages after the last known UID
    S-->>A: Full message
    A->>E: Message
    E->>E: Extract and score
    E->>D: Copy 481952
    E->>D: Notify "Code 481952 from GitHub"
```

## Failure handling

- **Lost connection:** `ImapMailSource` reconnects with exponential backoff, starting at 1 second and
  capped at 60 seconds. It then fetches the messages that arrived in the meantime.
- **Authentication failure:** Snib stops trying to connect, the icon shows an error, and a
  notification opens the settings when clicked.
- **Extraction error:** The engine skips the message and continues with the next one.

The menu bar icon always reflects the current state: connected, reconnecting, sign-in failed, or not
configured.

## Testing

| Component | Coverage |
|---|---|
| Extraction | 54 email fixtures with expected results. The suite fails below 99% precision or 90% recall |
| Pipeline stages | Unit tests for prefiltering, candidate extraction, and the confidence threshold |
| Engine | Unit tests with a fake mail source and fake ports |
| IMAP connection and desktop app | Manual testing only. There are no automated tests yet |

The fixtures were written for the tests and contain no real mail. They reproduce the structure of
common messages and use `user@example.com` as the recipient.
