// The Electron shell: tray, settings window, and the adapters for the clipboard, notifications, and
// links. The extraction logic is in @snib/core, so the shell can be replaced (see ADR-0002).
import { join } from 'node:path'
import {
  BrowserWindow,
  Menu,
  Notification,
  Tray,
  app,
  clipboard,
  ipcMain,
  nativeImage,
  shell,
} from 'electron'
import { createEngine, type Engine, type MailStatus } from '@snib/core'
import { ImapMailSource } from '@snib/adapters-node'
import { loadConfig, loadPassword, saveConfig, savePassword, type SnibConfig } from './config.js'

let tray: Tray | null = null
let settingsWindow: BrowserWindow | null = null
let engine: Engine | null = null
let status: MailStatus | 'off' = 'off'

function trayIcon(state: MailStatus | 'off'): Electron.NativeImage {
  return nativeImage.createFromPath(
    join(__dirname, `../src/renderer/assets/tray/snib-${state}Template.png`),
  )
}

function setStatus(next: MailStatus | 'off'): void {
  status = next
  tray?.setImage(trayIcon(next))
  tray?.setContextMenu(buildMenu())
  settingsWindow?.webContents.send('status', next)
}

const STATUS_LABEL: Record<MailStatus | 'off', string> = {
  connected: 'Connected',
  reconnecting: 'Reconnecting…',
  error: 'Couldn’t sign in. Check your account settings.',
  off: 'Not connected. Set up your account.',
}

function buildMenu(): Menu {
  return Menu.buildFromTemplate([
    { label: STATUS_LABEL[status], enabled: false },
    { type: 'separator' },
    { label: 'Settings…', click: openSettings },
    {
      label: 'Launch at Login',
      type: 'checkbox',
      checked: app.getLoginItemSettings().openAtLogin,
      click: (item) => app.setLoginItemSettings({ openAtLogin: item.checked }),
    },
    { type: 'separator' },
    { label: 'Quit Snib', click: () => app.quit() },
  ])
}

function openSettings(): void {
  if (settingsWindow) {
    settingsWindow.show()
    settingsWindow.focus()
    return
  }
  settingsWindow = new BrowserWindow({
    width: 400,
    height: 560,
    resizable: false,
    title: 'Snib',
    show: false,
    titleBarStyle: 'hiddenInset',
    vibrancy: 'under-window',
    visualEffectState: 'active',
    backgroundColor: '#00000000',
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })
  settingsWindow.once('ready-to-show', () => settingsWindow?.show())
  void settingsWindow.loadFile(join(__dirname, '../src/renderer/settings.html'))
  settingsWindow.on('closed', () => {
    settingsWindow = null
  })
}

async function startWatching(): Promise<void> {
  await engine?.stop().catch(() => undefined)
  engine = null

  const config = loadConfig()
  const password = loadPassword()
  if (!config || !password) {
    setStatus('off')
    return
  }

  const source = new ImapMailSource({
    host: config.host,
    user: config.address,
    password,
    mailbox: config.mailbox,
  })
  engine = createEngine(source, {
    clipboard: { write: async (text) => clipboard.writeText(text) },
    opener: { open: async (url) => shell.openExternal(url) },
    notifier: {
      notify(n) {
        const notification = new Notification({ title: n.title, body: n.body })
        if (n.onClick) notification.on('click', n.onClick)
        notification.show()
      },
    },
  })
  engine.onStatus((s) => {
    setStatus(s)
    if (s === 'error') {
      // A rejected password needs the user's attention. Every other problem only changes the tray icon.
      const n = new Notification({
        title: 'Snib can’t sign in to your inbox',
        body: 'The app password was rejected. Click to open settings.',
      })
      n.on('click', openSettings)
      n.show()
    }
  })
  setStatus('reconnecting')
  await engine.start()
}

function registerIpc(): void {
  // Fixed destination on purpose: the renderer can never open arbitrary URLs.
  ipcMain.on('open:app-passwords', () => {
    void shell.openExternal('https://myaccount.google.com/apppasswords')
  })
  ipcMain.handle('config:get', () => {
    const config = loadConfig()
    return {
      address: config?.address ?? '',
      host: config?.host ?? 'imap.gmail.com',
      mailbox: config?.mailbox ?? 'INBOX',
      hasPassword: loadPassword() !== null,
      status,
    }
  })
  ipcMain.handle(
    'config:save',
    async (_evt, input: { address: string; password: string; host: string; mailbox: string }) => {
      const config: SnibConfig = {
        version: 1,
        address: input.address.trim(),
        host: input.host.trim() || 'imap.gmail.com',
        mailbox: input.mailbox.trim() || 'INBOX',
      }
      saveConfig(config)
      if (input.password.trim()) savePassword(input.password.trim())
      await startWatching()
    },
  )
}

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) app.quit()

app.setName('Snib')

void app.whenReady().then(async () => {
  app.dock?.hide() // tray-only: no dock icon
  registerIpc()
  tray = new Tray(trayIcon('off'))
  tray.setToolTip('Snib')
  setStatus('off')
  await startWatching()
  if (status === 'off') openSettings() // first run: nothing configured yet
})

// Closing the settings window must not quit a tray app.
app.on('window-all-closed', () => undefined)
app.on('before-quit', () => void engine?.stop().catch(() => undefined))
