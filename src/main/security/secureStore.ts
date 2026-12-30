import { safeStorage } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { getAppDataRoot } from '../db/index';

interface SecureVaultData {
  [key: string]: string; // base64 encrypted buffer or plain fallback if DPAPI unavailable
}

function getVaultPath(): string {
  return path.join(getAppDataRoot(), 'secure-vault.json');
}

function loadVault(): SecureVaultData {
  const filePath = getVaultPath();
  if (!fs.existsSync(filePath)) return {};
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as SecureVaultData;
  } catch {
    return {};
  }
}

function saveVault(data: SecureVaultData): void {
  fs.writeFileSync(getVaultPath(), JSON.stringify(data, null, 2), 'utf-8');
}

export const secureStore = {
  setSecret(key: string, plaintext: string): void {
    const vault = loadVault();
    if (!plaintext) {
      delete vault[key];
      saveVault(vault);
      return;
    }
    if (safeStorage.isEncryptionAvailable()) {
      const encrypted = safeStorage.encryptString(plaintext);
      vault[key] = `dpapi:${encrypted.toString('base64')}`;
    } else {
      vault[key] = `b64:${Buffer.from(plaintext, 'utf-8').toString('base64')}`;
    }
    saveVault(vault);
  },

  getSecret(key: string): string | null {
    const vault = loadVault();
    const raw = vault[key];
    if (!raw) return null;
    try {
      if (raw.startsWith('dpapi:') && safeStorage.isEncryptionAvailable()) {
        const buf = Buffer.from(raw.slice(6), 'base64');
        return safeStorage.decryptString(buf);
      }
      if (raw.startsWith('b64:')) {
        return Buffer.from(raw.slice(4), 'base64').toString('utf-8');
      }
      return raw;
    } catch {
      return null;
    }
  },

  hasSecret(key: string): boolean {
    const val = this.getSecret(key);
    return Boolean(val && val.trim().length > 0);
  },
};
