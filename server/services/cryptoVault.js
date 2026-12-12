import crypto from 'crypto';
import { JWT_SECRET } from '../config.js';

function getVaultKey() {
  const secret = (process.env.CREDENTIALS_ENC_KEY || JWT_SECRET || 'sportsaal_default_vault_key').trim();
  return crypto.createHash('sha256').update(secret).digest();
}

export function encryptPassword(plain) {
  const text = String(plain ?? '');
  if (!text) return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getVaultKey(), iv);
  const encrypted = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptPassword(enc) {
  if (!enc || typeof enc !== 'string') return null;
  const parts = enc.split(':');
  if (parts.length !== 3) return null;
  try {
    const iv = Buffer.from(parts[0], 'hex');
    const tag = Buffer.from(parts[1], 'hex');
    const data = Buffer.from(parts[2], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', getVaultKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

export function matchesEncryptedPassword(plain, enc) {
  const decrypted = decryptPassword(enc);
  if (decrypted === null) return null; // Not yet encrypted or unreadable
  const a = Buffer.from(String(plain ?? ''), 'utf8');
  const b = Buffer.from(decrypted, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function normalizePhone10(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return { valid: true, digits: '', empty: true };
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length !== 10) {
    return { valid: false, digits, empty: false };
  }
  return { valid: true, digits, empty: false };
}
