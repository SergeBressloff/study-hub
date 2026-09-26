import type { DatabaseSync } from 'node:sqlite'
import * as repo from './db/repo'

// Secrets (API keys, later OAuth tokens) are stored encrypted in the settings table and only
// ever decrypted here, in the main process. They are never sent over IPC, logged or written
// to a plain file.

/**
 * Encrypts secrets before they're stored. In the app this is Electron's `safeStorage`, whose
 * key lives in the macOS Keychain (see `ipc.ts`). Tests pass a fake.
 */
export interface Cipher {
  isAvailable(): boolean
  encrypt(plain: string): Buffer
  decrypt(data: Buffer): string
}

export type SecretName = 'anthropicApiKey'

const settingKey = (name: SecretName): string => `secret.${name}`

export function saveSecret(
  db: DatabaseSync,
  cipher: Cipher,
  name: SecretName,
  value: string
): void {
  if (!cipher.isAvailable()) {
    throw new Error('macOS encryption is not available, so the key can’t be stored safely.')
  }
  repo.setSetting(db, settingKey(name), cipher.encrypt(value).toString('base64'))
}

/** The decrypted secret, or null if none is saved. */
export function readSecret(db: DatabaseSync, cipher: Cipher, name: SecretName): string | null {
  const stored = repo.getSetting(db, settingKey(name))
  return stored === null ? null : cipher.decrypt(Buffer.from(stored, 'base64'))
}

export const hasSecret = (db: DatabaseSync, name: SecretName): boolean =>
  repo.getSetting(db, settingKey(name)) !== null

export const deleteSecret = (db: DatabaseSync, name: SecretName): void =>
  repo.deleteSetting(db, settingKey(name))
