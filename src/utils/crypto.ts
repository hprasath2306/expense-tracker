import { check } from './storage';
const utf = new TextEncoder();
function encode(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  let raw = '';
  for (let i = 0; i < bytes.length; i += 8192)
    raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(raw);
}
function decode(s: string) {
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}
export function random(size = 16) {
  return encode(crypto.getRandomValues(new Uint8Array(size)).buffer);
}
// Version 1 parameters are shared by protected ledgers, PIN checks and portable backups.
export async function derive(
  password: string,
  salt: string,
  usage: KeyUsage[] = ['encrypt', 'decrypt'],
) {
  check(crypto.subtle, 'Encryption requires HTTPS or localhost.');
  check(typeof salt === 'string' && decode(salt).length === 16);
  const base = await crypto.subtle.importKey('raw', utf.encode(password), 'PBKDF2', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: decode(salt), iterations: 600000, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    usage,
  );
}
export type Box = { salt: string; iv: string; ciphertext: string };
type Purpose = 'backup' | 'ledger' | 'pin';
function params(iv: string, purpose: Purpose) {
  check(typeof iv === 'string' && decode(iv).length === 12);
  return {
    name: 'AES-GCM',
    iv: decode(iv),
    additionalData: utf.encode('SpendWise/v1/' + purpose),
  };
}
export async function seal(data: unknown, key: CryptoKey, salt: string, purpose: Purpose): Promise<Box> {
  const iv = random(12);
  const bytes = await crypto.subtle.encrypt(params(iv, purpose), key, utf.encode(JSON.stringify(data)));
  return { iv, salt, ciphertext: encode(bytes) };
}
export async function open(box: Box, key: CryptoKey, purpose: Purpose) {
  try {
    const bytes = await crypto.subtle.decrypt(params(box.iv, purpose), key, decode(box.ciphertext));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new Error(
      purpose === 'pin'
        ? 'Check your PIN and try again.'
        : purpose === 'backup'
          ? 'Check your backup password. If it is correct, the file may be damaged.'
          : 'Check your app password. If it is correct, the saved records may be damaged.',
    );
  }
}
export async function encryptBackup(data: unknown, password: string) {
  const salt = random();
  return {
    app: 'spendwise-encrypted',
    version: 1,
    ...(await seal(data, await derive(password, salt), salt, 'backup')),
  };
}
export async function decryptBackup(box: Box & { version: number; app: string }, password: string) {
  check(box?.app === 'spendwise-encrypted' && box.version === 1, 'Unsupported encrypted backup.');
  return open(box, await derive(password, box.salt), 'backup');
}
