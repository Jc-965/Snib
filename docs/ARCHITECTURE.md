# Architecture

Snib separates its rules from everything that touches the outside world. The core package is plain
TypeScript. It knows nothing about Electron, the network, or the operating system, and talks to
them through small interfaces called ports. Adapters implement those ports.

This separation has two benefits. The rules can be tested with sample emails and no mail server, and
the desktop app or the mail connection can be replaced without changing the rules.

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
| `packages/core` | The message model, the ports, the extraction rules, and the engine that connects them |
| `packages/adapters-node` | `ImapMailSource`, which connects with `imapflow` and parses email with `mailparser` |
| `apps/desktop` | The Electron app with the menu bar icon, the settings window, and encrypted password storage |
| `tools/spike-cli` | A terminal program that watches an inbox and prints what Snib would deliver |

The repository uses pnpm workspaces. The tests run with Vitest, and esbuild bundles the desktop app.

## Data model

The core works with a few types, defined in `packages/core/src/model/index.ts`:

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

`evidence` lists every clue that changed the score, which makes a wrong result easy to trace.

## Ports

| Port | Direction | Desktop implementation |
|---|---|---|
| `MailSource` | Sends messages and the connection status to the core | `ImapMailSource` |
| `Clipboard` | Called by the core to copy a code | Electron `clipboard` |
| `Notifier` | Called by the core to show a notification | Electron `Notification` |
| `LinkOpener` | Called by the core when a link notification is clicked | Electron `shell.openExternal` |

The tests replace all four with simple recording versions.

## Extraction

Each message goes through five steps. The first four return data and have no side effects.

```
Message
  │
  ▼
1. Filter            Reject messages older than ten minutes, and messages without a word
  │                  such as "code", "verify", or "sign in".
  ▼
2. Normalize         Turn the HTML into text. Remember which text was large or bold,
  │                  and collect the links.
  ▼
3. Find candidates   Codes of 4 to 8 digits, including "123 456" and "G-482913", and mixes
  │                  of 5 to 10 letters and digits. Links are candidates unless they look
  │                  like footer links, such as "unsubscribe" or "help".
  ▼
4. Score             Add and subtract the clues below.
  │
  ▼
5. Decide            Deliver the best candidate if its confidence is 0.8 or higher.
```

### Scoring codes

| Clue | Weight |
|---|---|
| Within 60 characters of a sign-in word | +0.35 |
| Large or bold in the HTML | +0.25 |
| Within 30 characters of a sign-in word | +0.15 |
| Six digits | +0.15 |
| The subject contains a sign-in word | +0.15 |
| The only candidate | +0.10 |
| A mix of letters and digits, 5 to 8 characters long | +0.10 |
| Four to eight digits, but not six | +0.05 |
| Near words about prices, orders, phone numbers, addresses, promotions, meetings, or travel | −0.50 each |
| Looks like a year or a date | −0.50 |
| Near words about support cases or tickets | −0.40 |
| Near "ending" or "last 4" | −0.30 |
| Another candidate scores within 0.15 | −0.30 |

### Scoring links

| Clue | Weight |
|---|---|
| The link text contains a phrase such as "sign in" or "verify" | +0.40 |
| The address contains a word such as "login", "auth", or "token" | +0.30 |
| The subject contains a sign-in word | +0.15 |
| The only candidate link | +0.10 |

The weights are in `packages/core/src/extract/score.ts`, and the limits for age and confidence are in
`packages/core/src/extract/config.ts`.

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

## When something fails

- **Lost connection:** `ImapMailSource` reconnects after 1 second and doubles the wait after each
  failed attempt, up to 60 seconds. It then fetches the messages that arrived in the meantime.
- **Rejected password:** The connection stops, the icon shows an error, and a notification opens the
  settings when clicked.
- **A message that cannot be processed:** The engine skips it and continues with the next one.

The menu bar icon always shows the current state: watching, reconnecting, sign-in failed, or not
configured.

## Testing

| Part | How it is tested |
|---|---|
| Extraction | 54 sample emails with expected results. The build fails below 99% precision or 90% recall |
| Individual steps | Unit tests for filtering, normalizing, and finding candidates |
| Engine | Unit tests with a fake mail source and recording ports |
| IMAP connection and desktop app | Tested by hand. There are no automated tests yet |

The sample emails are written for the tests. They imitate the structure of common messages, use
`user@example.com` as the recipient, and contain no real mail.
