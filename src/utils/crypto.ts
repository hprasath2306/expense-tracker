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
type Purpose = 'backup-password' | 'backup-recovery' | 'backup-v2' | 'backup' | 'ledger' | 'pin';
function params(iv: string, purpose: Purpose) {
  check(typeof iv === 'string' && decode(iv).length === 12);
  return {
    name: 'AES-GCM',
    iv: decode(iv),
    additionalData: utf.encode('SpendWise/v1/' + purpose),
  };
}
export async function seal(
  data: unknown,
  key: CryptoKey,
  salt: string,
  purpose: Purpose,
): Promise<Box> {
  const iv = random(12);
  const bytes = await crypto.subtle.encrypt(
    params(iv, purpose),
    key,
    utf.encode(JSON.stringify(data)),
  );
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
        : purpose.startsWith('backup')
          ? "Couldn't open this backup. Please check your password and try again."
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

type Wrappers = { passwordBox: Box; recoveryBox: Box };
export type BackupKey = { key: CryptoKey; salt: string; wrappers?: Wrappers };
function dataKey(raw: string, usage: KeyUsage) {
  const bytes = decode(raw);
  check(bytes.length === 32);
  return crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, [usage]);
}
export async function prepareKey(password: string) {
  const raw = random(32);
  const code = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, '0'),
  )
    .join('')
    .toUpperCase();
  const salt = random(),
    second = random();
  const passwordBox = await seal(raw, await derive(password, salt), salt, 'backup-password');
  const recoveryBox = await seal(raw, await derive(code, second), second, 'backup-recovery');
  const material = {
    key: await dataKey(raw, 'encrypt'),
    salt,
    wrappers: { passwordBox, recoveryBox },
  };
  return { material, code: code.match(/.{4}/g)!.join('-') };
}
export async function encryptWithKey(data: unknown, material: BackupKey) {
  const box = await seal(
    data,
    material.key,
    material.salt,
    material.wrappers ? 'backup-v2' : 'backup',
  );
  return {
    app: 'spendwise-encrypted',
    version: material.wrappers ? 2 : 1,
    ...material.wrappers,
    ...box,
  };
}
export async function verifyPassword(box: Box, password: string) {
  return open(box, await derive(password, box.salt), 'backup-password');
}
export async function decryptBackup(
  box: Box & Wrappers & { version: number; app: string },
  password: string,
  recovery = false,
) {
  check(
    box?.app === 'spendwise-encrypted' && [1, 2].includes(box.version),
    'Unsupported encrypted backup.',
  );
  if (box.version === 1) {
    check(!recovery, 'This older backup needs its original password.');
    return open(box, await derive(password, box.salt), 'backup');
  }
  check(
    box.passwordBox && box.recoveryBox && box.salt === box.passwordBox.salt,
    'Incomplete backup.',
  );
  let raw: string;
  if (recovery) {
    const code = password.replace(/[-\s]/g, '').toUpperCase();
    check(/^[0-9A-F]{32}$/.test(code), 'Enter all 32 letters and numbers of your recovery code.');
    try {
      raw = await open(
        box.recoveryBox,
        await derive(code, box.recoveryBox.salt),
        'backup-recovery',
      );
    } catch {
      throw new Error('Check the recovery code saved for this backup.');
    }
  } else raw = await verifyPassword(box.passwordBox, password);
  return open(box, await dataKey(raw, 'decrypt'), 'backup-v2');
}
