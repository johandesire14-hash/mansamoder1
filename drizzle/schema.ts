import { int, mysqlEnum, mysqlTable, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/mysql-core";

/**
 * Core user table backing auth flow.
 * Extend this file with additional tables as your product grows.
 * Columns use camelCase to match both database fields and generated types.
 */
export const users = mysqlTable("users", {
  /**
   * Surrogate primary key. Auto-incremented numeric value managed by the database.
   * Use this for relations between tables.
   */
  id: int("id").autoincrement().primaryKey(),
  /** Manus OAuth identifier (openId) returned from the OAuth callback. Unique per user. */
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  /**
   * Normalized e-mail (trimmed + lowercased, computed by the application).
   * Unique in database so case variants cannot create duplicate accounts.
   * NULL when the account has no usable e-mail; MySQL allows several NULLs.
   */
  emailNormalized: varchar("emailNormalized", { length: 320 }).unique(),
  /** Individual password hash (scrypt, self-describing). Never sent to the client. */
  passwordHash: text("passwordHash"),
  /** Account lifecycle for Mansa operators: a disabled account cannot sign in nor use an existing session. */
  status: mysqlEnum("status", ["active", "disabled"]).default("active").notNull(),
  /** Afhub operator identity linked to this Mansa account. Prepared only: empty means generic fallback while authorized. */
  afhubOperatorId: varchar("afhubOperatorId", { length: 128 }),
  /** Phase B: when/which admin account linked the Afhub operator (NULL = never linked). */
  afhubOperatorLinkedAt: timestamp("afhubOperatorLinkedAt"),
  afhubOperatorLinkedBy: varchar("afhubOperatorLinkedBy", { length: 64 }),
  /** Per-account session version: incremented to revoke all sessions of this account immediately. */
  sessionVersion: int("sessionVersion").default(1).notNull(),
  /** Last authenticated activity, used for the 2-hour inactivity limit in individual mode. */
  lastSeenAt: timestamp("lastSeenAt"),
  /** Consecutive failed login attempts and lock expiry (brute-force protection, shared across instances). */
  failedLoginCount: int("failedLoginCount").default(0).notNull(),
  lockedUntil: timestamp("lockedUntil"),
  passwordUpdatedAt: timestamp("passwordUpdatedAt"),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
}, (table) => [
  // Phase B: an Afhub operator can be linked to at most one Mansa account.
  // MySQL allows several NULLs, so unlinked accounts keep working during the
  // progressive transition.
  uniqueIndex("users_afhubOperatorId_unique").on(table.afhubOperatorId),
]);

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/**
 * Singleton row holding the global signed session generation.
 * The generation is incremented transactionally whenever AUTH_MODE changes,
 * so a token issued before any mode switch can never become valid again,
 * in either mode. See server/authState.ts.
 */
export const authSessionState = mysqlTable("auth_session_state", {
  id: int("id").primaryKey(),
  authMode: mysqlEnum("authMode", ["legacy", "individual"]).notNull(),
  sessionGeneration: int("sessionGeneration").notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type AuthSessionState = typeof authSessionState.$inferSelect;

/**
 * Login attempts by source IP, persisted so the rate limit is shared
 * across server instances. Expired rows are pruned by the writer.
 */
export const loginAttempts = mysqlTable("login_attempts", {
  ip: varchar("ip", { length: 64 }).primaryKey(),
  attempts: int("attempts").default(0).notNull(),
  windowStartedAt: timestamp("windowStartedAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type LoginAttempt = typeof loginAttempts.$inferSelect;
