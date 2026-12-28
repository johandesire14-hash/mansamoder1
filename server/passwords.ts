import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

// Password hashing for individual Mansa administrator accounts (Phase A).
// - scrypt with OWASP-grade parameters, self-describing stored format so
//   parameters can be strengthened later without breaking existing accounts;
// - a process-wide semaphore bounds simultaneous computations so a burst of
//   login attempts cannot saturate the server (measured locally: one hash
//   ~0.35 s / ~128 MiB working set at these parameters);
// - passwords and hashes are never logged anywhere in this module.
const scryptAsync = promisify(scrypt) as (
  password: string,
  salt: Buffer,
  keylen: number,
  options: { N: number; r: number; p: number; maxmem: number },
) => Promise<Buffer>;

export const PASSWORD_MIN_LENGTH = 14;
export const PASSWORD_MAX_BYTES = 1024;

const PARAMS = { N: 131_072, r: 8, p: 1 } as const;
const KEYLEN = 64;
const SALT_BYTES = 16;
const MAXMEM = 256 * 1024 * 1024;
const FORMAT = "scrypt";

// Bounded concurrency for expensive hashes.
const MAX_CONCURRENT = 2;
const MAX_QUEUE = 8;
const QUEUE_TIMEOUT_MS = 5_000;

let running = 0;
const waiters: Array<{ resolve: () => void; reject: (error: Error) => void; timer: NodeJS.Timeout }> = [];

export class PasswordBusyError extends Error {
  constructor() {
    super("Too many password computations in progress");
    this.name = "PasswordBusyError";
  }
}

async function acquireSlot(): Promise<void> {
  if (running < MAX_CONCURRENT) {
    running += 1;
    return;
  }
  if (waiters.length >= MAX_QUEUE) throw new PasswordBusyError();
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      const index = waiters.findIndex((w) => w.timer === timer);
      if (index >= 0) waiters.splice(index, 1);
      reject(new PasswordBusyError());
    }, QUEUE_TIMEOUT_MS);
    waiters.push({ resolve, reject, timer });
  });
  running += 1;
}

function releaseSlot(): void {
  running -= 1;
  const next = waiters.shift();
  if (next) {
    clearTimeout(next.timer);
    next.resolve();
  }
}

async function computeHash(password: string, salt: Buffer): Promise<Buffer> {
  await acquireSlot();
  try {
    return await scryptAsync(password, salt, KEYLEN, { ...PARAMS, maxmem: MAXMEM });
  } finally {
    releaseSlot();
  }
}

export function passwordByteLength(password: string): number {
  return Buffer.byteLength(password, "utf8");
}

export function isPasswordTooLong(password: string): boolean {
  return passwordByteLength(password) > PASSWORD_MAX_BYTES;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const derived = await computeHash(password, salt);
  return [FORMAT, PARAMS.N, PARAMS.r, PARAMS.p, KEYLEN, salt.toString("base64"), derived.toString("base64")].join("$");
}

type ParsedHash = { N: number; r: number; p: number; keylen: number; salt: Buffer; expected: Buffer };

function parseStored(stored: string): ParsedHash | null {
  const parts = stored.split("$");
  if (parts.length !== 7 || parts[0] !== FORMAT) return null;
  const N = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const keylen = Number(parts[4]);
  if (![N, r, p, keylen].every((v) => Number.isInteger(v) && v > 0)) return null;
  // Refuse absurd stored parameters: a corrupted or hostile stored value must
  // never turn verification into a denial of service.
  if (N > 1_048_576 || r > 64 || p > 64 || keylen > 256) return null;
  let salt: Buffer;
  let expected: Buffer;
  try {
    salt = Buffer.from(parts[5], "base64");
    expected = Buffer.from(parts[6], "base64");
  } catch {
    return null;
  }
  if (!salt.length || expected.length !== keylen) return null;
  return { N, r, p, keylen, salt, expected };
}

export async function verifyPassword(password: string, stored: string | null | undefined): Promise<boolean> {
  if (!stored) {
    // Dummy computation of identical cost so response timing does not reveal
    // whether the account exists.
    await computeHash(password, randomBytes(SALT_BYTES)).catch(() => undefined);
    return false;
  }
  const parsed = parseStored(stored);
  if (!parsed) return false;
  await acquireSlot();
  let derived: Buffer;
  try {
    derived = await scryptAsync(password, parsed.salt, parsed.keylen, {
      N: parsed.N,
      r: parsed.r,
      p: parsed.p,
      maxmem: MAXMEM,
    });
  } finally {
    releaseSlot();
  }
  return derived.length === parsed.expected.length && timingSafeEqual(derived, parsed.expected);
}

// Exposed for tests only (no secret material).
export function __passwordSlotsForTests(): { running: number; queued: number } {
  return { running, queued: waiters.length };
}
