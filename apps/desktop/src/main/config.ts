// Config and credentials. Non-secret settings live in config.json under the
// platform app-data directory, written through a versioned schema. The app
// password is encrypted with safeStorage (Keychain-backed on macOS) and kept
// in a separate file, never in config or logs (docs/SECURITY-AND-PRIVACY.md).
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { app, safeStorage } from 'electron'

export interface SnibConfig {
  version: 1
  address: string
  host: string
  mailbox: string
}

const dir = (): string => app.getPath('userData')
const configPath = (): string => join(dir(), 'config.json')
const credsPath = (): string => join(dir(), 'creds.enc')

export function loadConfig(): SnibConfig | null {
  try {
    const raw = JSON.parse(readFileSync(configPath(), 'utf8')) as SnibConfig
    return raw.version === 1 && raw.address ? raw : null
  } catch {
    return null
  }
}

export function saveConfig(config: SnibConfig): void {
  mkdirSync(dir(), { recursive: true })
  writeFileSync(configPath(), JSON.stringify(config, null, 2) + '\n')
}

export function loadPassword(): string | null {
  try {
    return safeStorage.decryptString(readFileSync(credsPath()))
  } catch {
    return null
  }
}

export function savePassword(password: string): void {
  mkdirSync(dir(), { recursive: true })
  writeFileSync(credsPath(), safeStorage.encryptString(password))
}

export function clearAll(): void {
  rmSync(configPath(), { force: true })
  rmSync(credsPath(), { force: true })
}
