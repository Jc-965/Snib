// Phase 0 smoke test: does an unsigned Electron dev build post a macOS
// notification at all? Run `pnpm --filter @snib/notify-smoke start` and watch
// the top-right corner of the screen. The 'show' event alone is not proof:
// macOS can fire it and still suppress the banner, so human eyes decide.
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
