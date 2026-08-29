# Snib

Snib watches your email inbox for verification codes and magic links, then hands them to you the moment they arrive: a notification appears, the code lands on your clipboard, and you paste it into whatever app or browser you are using.

A snib is the small latch you flick to let yourself in. That is the whole product.

## The problem

Apple autofills codes that arrive by text message, and (since macOS Tahoe and iOS 26) codes that arrive in Apple Mail or the Gmail app on iPhone. But the coverage has holes:

- On the Mac, email codes still require Apple Mail to be set up and running.
- Detection is heuristic and silent. When it misses, you get nothing and no recourse.
- Magic links ("click here to sign in") are not handled at all.
- Windows has no equivalent.

Snib fills those holes. It reads one thing only, your email inbox, and it runs entirely on your machine.

## What v1 does (macOS)

1. Keeps a live connection to your inbox using IMAP IDLE, so new mail is seen within seconds.
2. Runs each new message through an extraction pipeline that finds verification codes and magic links.
3. Copies the code to your clipboard and shows a notification ("Code 482913 from GitHub").
4. For magic links, the notification opens the link in your default browser with one click.

Later phases add auto-typing into the focused field, auto-archiving the code email after use, and a Windows build from the same codebase.

## Scope boundary

Email only. Snib does not read text messages, WhatsApp, or any other channel. Apple and third-party tools such as 2FHey already cover SMS well, and keeping the surface small keeps the trust story simple.

## Status

Phase 1 in progress. The extraction core is corpus-tested, and the macOS tray
app exists: onboarding, IMAP IDLE watching, clipboard and notification
delivery. Run it with `pnpm --filter @snib/desktop start`. Auto-type, cleanup,
and a signed build are Phase 2. Start with the documents below:

| Document | What it covers |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Full system design, interfaces, data flow, testing |
| [docs/SECURITY-AND-PRIVACY.md](docs/SECURITY-AND-PRIVACY.md) | Threat model, credential storage, permissions |
| [CONTEXT.md](CONTEXT.md) | Project vocabulary, so every doc uses the same words |
| [docs/adr/](docs/adr/) | The five key decisions and the alternatives they beat |

## Platform roadmap

| Platform | Plan |
|---|---|
| macOS | Phase 1 and 2, the reference implementation |
| Windows | Phase 3, same Electron app with Windows adapters |
| Android | Phase 4 assessment, plausible via Gmail API plus a foreground service |
| iPhone | Phase 4 assessment, likely unnecessary: iOS 26 already autofills codes from the Gmail app, and iOS forbids the background inbox watching this design needs |
