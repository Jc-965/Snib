// Checks whether an unsigned Electron build can show macOS notifications. Run
// `pnpm --filter @snib/notify-smoke start` and watch the top-right corner of
// the screen. macOS can report the 'show' event without displaying anything,
// so the result has to be checked by eye.
const { app, Notification } = require('electron')

app.whenReady().then(() => {
  if (!Notification.isSupported()) {
    console.log('RESULT: Notification.isSupported() is false, notifications unavailable')
    app.exit(1)
    return
  }
  const n = new Notification({
    title: 'Snib smoke test',
    body: 'Code 482913 from GitHub (fake). If you can read this, unsigned notifications work.',
  })
  n.on('show', () => console.log('show event fired (banner may still be suppressed, check the screen)'))
  n.on('click', () => console.log('notification clicked'))
  n.show()
  setTimeout(() => app.quit(), 8000)
})
