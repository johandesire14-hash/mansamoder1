import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { and, gte, lt, sql } from "drizzle-orm";
import { InsertUser, loginAttempts, users } from "../drizzle/schema";
import { ENV } from './_core/env';

let _db: ReturnType<typeof drizzle> | null = null;

// Lazily create the drizzle instance so local tooling can run without a DB.
export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    throw new Error("Database is not available");
  }

  try {
    const values: InsertUser = {
      openId: user.openId,
    };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = 'admin';
      updateSet.role = 'admin';
    }

    if (user.email?.trim().toLowerCase() === ENV.adminEmail && ENV.adminEmail) {
      values.role = 'admin';
      updateSet.role = 'admin';
    }

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }

    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);

  return result.length > 0 ? result[0] : undefined;
}

// ---------------------------------------------------------------------------
// Phase A: individual administrator accounts.
// These helpers never return password hashes to callers that do not need them,
// and never log credentials. Email lookups always use the normalized form
// enforced by the unique index on users.emailNormalized.
// ---------------------------------------------------------------------------

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export async function getUserByEmailNormalized(emailNormalized: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db
    .select()
    .from(users)
    .where(eq(users.emailNormalized, emailNormalized))
    .limit(1);
  return result.length > 0 ? result[0] : undefined;
}

/** Record a successful individual login: reset brute-force counters, stamp activity. */
export async function recordSuccessfulLogin(userId: number, at: Date): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db
    .update(users)
    .set({
      failedLoginCount: 0,
      lockedUntil: null,
      lastSeenAt: at,
      lastSignedIn: at,
    })
    .where(eq(users.id, userId));
}

/** Increment the consecutive-failure counter and lock the account at the threshold. */
export async function recordFailedLogin(userId: number, lockedUntil: Date | null): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db
    .update(users)
    .set({
      failedLoginCount: sql`${users.failedLoginCount} + 1`,
      ...(lockedUntil ? { lockedUntil } : {}),
    })
    .where(eq(users.id, userId));
}

/** Refresh lastSeenAt for the inactivity limit, throttled by the caller. */
export async function touchUserActivity(userId: number, at: Date): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.update(users).set({ lastSeenAt: at }).where(eq(users.id, userId));
}

/**
 * Store a new password hash and revoke every existing session of the account
 * (sessionVersion increment) in the same update.
 */
export async function setUserPasswordHash(userId: number, passwordHash: string, at: Date): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db
    .update(users)
    .set({
      passwordHash,
      passwordUpdatedAt: at,
      sessionVersion: sql`${users.sessionVersion} + 1`,
      failedLoginCount: 0,
      lockedUntil: null,
    })
    .where(eq(users.id, userId));
}

/** Disable/enable an account. Disabling revokes all sessions immediately. */
export async function setUserStatus(userId: number, status: "active" | "disabled"): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db
    .update(users)
    .set(
      status === "disabled"
        ? { status, sessionVersion: sql`${users.sessionVersion} + 1` }
        : { status },
    )
    .where(eq(users.id, userId));
}

/** Revoke every session of one account (compromise response). */
export async function revokeUserSessions(userId: number): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db
    .update(users)
    .set({ sessionVersion: sql`${users.sessionVersion} + 1` })
    .where(eq(users.id, userId));
}

/** Link (or clear) the Afhub operator identity of a Mansa account. Phase A only prepares the field. */
export async function setUserAfhubOperatorId(userId: number, operatorId: string | null): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.update(users).set({ afhubOperatorId: operatorId }).where(eq(users.id, userId));
}

export class AfhubOperatorAlreadyLinkedError extends Error {
  constructor() {
    super("Cet opérateur Afhub est déjà lié à un autre compte Mansa.");
  }
}

/**
 * Phase B — lier un compte Mansa à un opérateur Afhub individuel, avec
 * traçabilité (qui a lié, quand). Refuse si l'opérateur est déjà lié à un
 * autre compte (relation 1-pour-1 garantie aussi par l'index unique).
 * `operatorId = null` délie le compte (retour au repli générique temporaire).
 */
export async function linkUserAfhubOperator(
  userId: number,
  operatorId: string | null,
  linkedByOpenId: string,
): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  if (operatorId) {
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.afhubOperatorId, operatorId))
      .limit(1);
    const holder = existing[0];
    if (holder && holder.id !== userId) throw new AfhubOperatorAlreadyLinkedError();
  }
  await db
    .update(users)
    .set({
      afhubOperatorId: operatorId,
      afhubOperatorLinkedAt: operatorId ? new Date() : null,
      afhubOperatorLinkedBy: operatorId ? linkedByOpenId.slice(0, 64) : null,
    })
    .where(eq(users.id, userId));
}

export type IpLoginWindow = { attempts: number; windowStartedAt: Date };

/** Phase B — lecture minimale d'un compte pour la procédure de liaison. */
export async function getUserByIdForLink(userId: number) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db
    .select({
      id: users.id,
      email: users.email,
      emailNormalized: users.emailNormalized,
      role: users.role,
      status: users.status,
      afhubOperatorId: users.afhubOperatorId,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return rows[0] ?? null;
}

/**
 * Atomically count one login attempt from an IP inside a sliding window.
 * Returns the attempt count within the current window (1 = first attempt).
 * Expired rows for other IPs are pruned opportunistically.
 */
export async function registerLoginAttempt(ip: string, windowStart: Date): Promise<number> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const key = ip.slice(0, 64);
  await db
    .insert(loginAttempts)
    .values({ ip: key, attempts: 1, windowStartedAt: windowStart })
    .onDuplicateKeyUpdate({
      set: {
        attempts: sql`CASE WHEN ${loginAttempts.windowStartedAt} < ${windowStart} THEN 1 ELSE ${loginAttempts.attempts} + 1 END`,
        windowStartedAt: sql`CASE WHEN ${loginAttempts.windowStartedAt} < ${windowStart} THEN ${windowStart} ELSE ${loginAttempts.windowStartedAt} END`,
      },
    });
  const rows = await db.select().from(loginAttempts).where(eq(loginAttempts.ip, key)).limit(1);
  // Opportunistic pruning of stale rows (best effort, never blocks login).
  try {
    await db.delete(loginAttempts).where(lt(loginAttempts.windowStartedAt, windowStart));
  } catch {
    // Pruning is housekeeping only.
  }
  return rows[0]?.attempts ?? 1;
}

/** Current attempt count for an IP, 0 when the window has expired or no row exists. */
export async function getIpLoginAttempts(ip: string, windowStart: Date): Promise<number> {
  const db = await getDb();
  if (!db) return 0;
  const rows = await db
    .select()
    .from(loginAttempts)
    .where(and(eq(loginAttempts.ip, ip.slice(0, 64)), gte(loginAttempts.windowStartedAt, windowStart)))
    .limit(1);
  return rows[0]?.attempts ?? 0;
}
