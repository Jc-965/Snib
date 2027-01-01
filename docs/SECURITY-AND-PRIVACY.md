# Security and privacy

Snib needs access to your inbox to find sign-in codes. This document describes what it reads, what
it stores, and which risks remain.

## What Snib does with your email

1. **It runs on your Mac.** Snib connects only to the mail server that you enter in its settings.
   There is no Snib server, and the app has no analytics.
2. **It reads new messages in one mailbox.** Snib downloads each new message in full, including
   attachments, because it fetches the complete message source. The message stays in memory while
   Snib searches the text and is then discarded. Attachments are never opened or saved.
3. **It doesn't modify your mail.** Snib does not send, move, or delete anything.
4. **It doesn't display your mail.** Messages are processed as text. Their contents are never rendered
   in a window or executed.

After a lost connection, Snib also downloads the messages that arrived in the meantime. It ignores
every message that is older than ten minutes.

## What is stored

Both files are in `~/Library/Application Support/Snib/`.

| File | Contents |
|---|---|
| `config.json` | Your email address, the server name, and the mailbox name |
| `creds.enc` | Your app password, encrypted with Electron's `safeStorage`. The key is in the macOS Keychain |

Snib writes no log file. It doesn't store messages, codes, or links.

To remove Snib's data, quit the app, delete that folder, and revoke the app password in your
[Google account](https://myaccount.google.com/apppasswords) or with your mail provider.

## App passwords

An app password grants access to your mail without your regular password, and you can revoke it
separately. It isn't read-only, so anyone who obtains it could also modify or send mail. Create a
dedicated app password for Snib and revoke it when you stop using the app.

## Risks and protections

| Risk | What Snib does | What remains |
|---|---|---|
| Another app reads the clipboard | Copies only results that meet the confidence threshold | The code stays on the clipboard until you copy something else |
| Someone sees your screen | Nothing | The notification shows the code. Turn off notification previews in System Settings before you share your screen |
| The settings file is copied | Keeps the password in a separate, encrypted file | The file shows your email address and mail server |
| An email contains harmful content | Never displays or runs it, and accepts only `http` and `https` links | A vulnerability in the email parser could still be exploited |
| A phishing email contains a sign-in link | Shows the link's domain and opens it only when you click | Snib cannot tell whether the domain is trustworthy, so check it before you click |

## Permissions

| Permission | Why |
|---|---|
| Notifications | To tell you that a code or link has arrived |
| Login item, optional | To start Snib when you log in |

Snib doesn't need Accessibility, Full Disk Access, or access to Apple Mail.

## Reporting a vulnerability

If you find a security vulnerability, please report it privately through **Security > Report a
vulnerability** on GitHub. Do not include real emails, codes, or passwords.
