import { CollectionBinder, HallOfFame } from '../types/game';
import { mergeBinders, mergeHofs, sanitizeBinder, sanitizeHof } from './vaultMerge';

export const VAULT_BACKUP_FORMAT = 'chrome-court-vault';
export const VAULT_BACKUP_VERSION = 1;
export const MAX_BACKUP_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_VAULT_CODE_CHARS = 100_000; // 100 KB
export const MAX_DECOMPRESSED_BYTES = 512 * 1024; // 512 KB

export interface VaultBackupEnvelope {
  format: typeof VAULT_BACKUP_FORMAT;
  version: typeof VAULT_BACKUP_VERSION;
  exportedAt: number;
  hof: HallOfFame;
  binder: CollectionBinder;
}

export interface ParsedVaultBackup {
  hof: HallOfFame;
  binder: CollectionBinder;
  exportedAt: number;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function bytesToBase64Url(bytes: Uint8Array): string {
  const CHUNK = 8192;
  let binary = '';
  for (let i = 0; i < bytes.length; i += CHUNK) {
    const slice = bytes.subarray(i, Math.min(bytes.length, i + CHUNK));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(input: string): Uint8Array {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  const binary = atob(normalized + pad);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function stripRookiePhotos(hof: HallOfFame): HallOfFame {
  return {
    ...hof,
    savedRookies: hof.savedRookies.map(({ photoDataUrl: _drop, ...rest }) => rest),
  };
}

export function buildVaultBackupEnvelope(
  hof: HallOfFame,
  binder: CollectionBinder,
  includePhotos: boolean
): VaultBackupEnvelope {
  return {
    format: VAULT_BACKUP_FORMAT,
    version: VAULT_BACKUP_VERSION,
    exportedAt: Date.now(),
    hof: includePhotos ? hof : stripRookiePhotos(hof),
    binder,
  };
}

export function serializeVaultBackupJson(hof: HallOfFame, binder: CollectionBinder): string {
  return JSON.stringify(buildVaultBackupEnvelope(hof, binder, true), null, 2);
}

export function parseVaultBackupEnvelope(raw: unknown): ParsedVaultBackup {
  if (!isPlainObject(raw)) {
    throw new Error('Invalid backup file: expected a Chrome Court vault backup object.');
  }
  if (raw.format !== VAULT_BACKUP_FORMAT || raw.version !== VAULT_BACKUP_VERSION) {
    throw new Error('This file is not a valid Chrome Court Vault Backup (format mismatch).');
  }
  if (!isPlainObject(raw.hof) || !isPlainObject(raw.binder)) {
    throw new Error('Corrupted Chrome Court Vault Backup (missing hof or binder data).');
  }
  const hof = sanitizeHof(raw.hof);
  const binder = sanitizeBinder(raw.binder);
  const rawTs = Number(raw.exportedAt);
  const exportedAt = Number.isFinite(rawTs) && rawTs > 0 ? Math.floor(rawTs) : Date.now();
  return { hof, binder, exportedAt };
}

export function parseVaultBackupJsonText(text: string): ParsedVaultBackup {
  if (text.length > MAX_BACKUP_FILE_BYTES) {
    throw new Error('Backup file is too large (max 5 MB).');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Could not parse JSON backup file. Make sure you picked a Chrome Court backup.');
  }
  return parseVaultBackupEnvelope(parsed);
}

export async function encodeVaultCode(
  hof: HallOfFame,
  binder: CollectionBinder
): Promise<string> {
  const envelope = buildVaultBackupEnvelope(hof, binder, false);
  const jsonBytes = new TextEncoder().encode(JSON.stringify(envelope));

  if (typeof CompressionStream !== 'undefined') {
    try {
      const compressedBuf = await new Response(
        new Blob([jsonBytes]).stream().pipeThrough(new CompressionStream('deflate-raw'))
      ).arrayBuffer();
      return `CCV1.${bytesToBase64Url(new Uint8Array(compressedBuf))}`;
    } catch {
      // Fall back to uncompressed CCV1R. if deflate-raw fails
    }
  }
  return `CCV1R.${bytesToBase64Url(jsonBytes)}`;
}

async function decompressDeflateRawWithCap(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error(
      'This browser cannot decode compressed Vault Codes — use the .json Backup File instead.'
    );
  }
  const stream = new Blob([compressed])
    .stream()
    .pipeThrough(new DecompressionStream('deflate-raw'));
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > MAX_DECOMPRESSED_BYTES) {
          await reader.cancel().catch(() => {});
          throw new Error('Vault Code exceeds the 512 KB safety limit.');
        }
        chunks.push(value);
      }
    }
  } catch (err) {
    await reader.cancel().catch(() => {});
    if (err instanceof Error && err.message.includes('512 KB')) throw err;
    throw new Error('Invalid or corrupted Vault Code. Double-check that the full code was copied.');
  }

  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

export async function decodeVaultCode(rawInput: string): Promise<ParsedVaultBackup> {
  const cleaned = rawInput.replace(/\s+/g, '');
  if (!cleaned) {
    throw new Error('Paste a Chrome Court Vault Code first.');
  }
  if (cleaned.length > MAX_VAULT_CODE_CHARS) {
    throw new Error('Vault Code is too long (max 100 KB).');
  }

  let jsonBytes: Uint8Array;
  if (cleaned.startsWith('CCV1.')) {
    let compressed: Uint8Array;
    try {
      compressed = base64UrlToBytes(cleaned.slice(5));
    } catch {
      throw new Error('Invalid Vault Code encoding. Make sure the entire CCV1 code was copied.');
    }
    jsonBytes = await decompressDeflateRawWithCap(compressed);
  } else if (cleaned.startsWith('CCV1R.')) {
    try {
      jsonBytes = base64UrlToBytes(cleaned.slice(6));
    } catch {
      throw new Error('Invalid Vault Code encoding. Make sure the entire CCV1R code was copied.');
    }
    if (jsonBytes.byteLength > MAX_DECOMPRESSED_BYTES) {
      throw new Error('Vault Code exceeds the 512 KB safety limit.');
    }
  } else {
    throw new Error('Unrecognized Vault Code. Codes must start with "CCV1." or "CCV1R.".');
  }

  const text = new TextDecoder().decode(jsonBytes);
  return parseVaultBackupJsonText(text);
}

export function mergeVaultBackup(
  currentHof: HallOfFame,
  currentBinder: CollectionBinder,
  backup: ParsedVaultBackup
): {
  nextHof: HallOfFame;
  nextBinder: CollectionBinder;
  totalCards: number;
  superCount: number;
} {
  const nextHof = mergeHofs(currentHof, backup.hof);
  const nextBinder = mergeBinders(currentBinder, backup.binder);
  let totalCards = 0;
  let superCount = 0;
  for (const entry of Object.values(nextBinder)) {
    totalCards += 1;
    if (entry.bestRefractor === 'superfractor') superCount += 1;
  }
  return { nextHof, nextBinder, totalCards, superCount };
}
