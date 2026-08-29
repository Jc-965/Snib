import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('snib', {
  getConfig: () => ipcRenderer.invoke('config:get'),
  saveConfig: (config: { address: string; password: string; host: string; mailbox: string }) =>
    ipcRenderer.invoke('config:save', config),
  onStatus: (handler: (status: string) => void) =>
    ipcRenderer.on('status', (_evt, s: string) => handler(s)),
  openAppPasswords: () => ipcRenderer.send('open:app-passwords'),
})
