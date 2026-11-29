import { safeStorage } from 'electron';

/**
 * Protects optional user-configured credentials using OS-level DPAPI (Windows)
 * or Keychain encryption via Electron safeStorage rather than plaintext storage.
 */
export function encryptSecret(plaintext: string): string {
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('OS-level credential encryption is unavailable on this platform.');
  }
  const buffer = safeStorage.encryptString(plaintext);
  return buffer.toString('base64');
}

export function decryptSecret(cipherBase64: string): string {
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('OS-level credential decryption is unavailable on this platform.');
  }
  const buffer = Buffer.from(cipherBase64, 'base64');
  return safeStorage.decryptString(buffer);
}
