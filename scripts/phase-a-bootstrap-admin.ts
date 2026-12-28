// Phase A controlled provisioning (server-side only, never exposed over HTTP).
//
// Purpose: give the existing Mansa administrator account(s) an individual
// scrypt password hash so AUTH_MODE=individual can authenticate them, without
// ever printing a password or a hash.
//
// Usage (from the project root, secrets come from the environment only):
//   MANSA_BOOTSTRAP_PASSWORD='...' pnpm exec tsx scripts/phase-a-bootstrap-admin.ts
//
// Behaviour:
// - targets the account whose emailNormalized matches MANSAMOD_ADMIN_EMAIL
//   (fallback: the account with openId `mansa-email:<that email>`);
// - refuses if the account is missing, disabled, or already has a password
//   hash (use MANSA_BOOTSTRAP_FORCE_RESET=1 to rotate intentionally);
// - writes the hash via setUserPasswordHash (which also increments
//   sessionVersion, revoking any previous sessions of that account);
// - prints only non-sensitive facts (email, account id, status, hash present).
import { getDb } from "../server/db";
import { eq } from "drizzle-orm";
import { users } from "../drizzle/schema";
import { ENV } from "../server/_core/env";
import { hashPassword, isPasswordTooLong, PASSWORD_MIN_LENGTH, verifyPassword } from "../server/passwords";
import * as db from "../server/db";

async function main(): Promise<void> {
  const email = ENV.adminEmail;
  const password = process.env.MANSA_BOOTSTRAP_PASSWORD ?? "";
  const forceReset = (process.env.MANSA_BOOTSTRAP_FORCE_RESET ?? "").trim() === "1";

  if (!email) throw new Error("MANSAMOD_ADMIN_EMAIL is not configured");
  if (!password) throw new Error("MANSA_BOOTSTRAP_PASSWORD is not set");
  if (password.length < PASSWORD_MIN_LENGTH) {
    throw new Error(`Password must be at least ${PASSWORD_MIN_LENGTH} characters`);
  }
  if (isPasswordTooLong(password)) throw new Error("Password exceeds the maximum length");

  const database = await getDb();
  if (!database) throw new Error("Database is not available");

  let rows = await database.select().from(users).where(eq(users.emailNormalized, email)).limit(1);
  if (!rows[0]) {
    rows = await database
      .select()
      .from(users)
      .where(eq(users.openId, `mansa-email:${email}`))
      .limit(1);
  }
  const account = rows[0];
  if (!account) throw new Error(`No Mansa account found for ${email}`);

  if (account.status !== "active") throw new Error("Target account is disabled; refusing to provision");
  if (account.passwordHash && !forceReset) {
    throw new Error("Account already has a password hash; set MANSA_BOOTSTRAP_FORCE_RESET=1 to rotate");
  }

  const hash = await hashPassword(password);
  // Self-check before writing: the stored value must verify.
  if (!(await verifyPassword(password, hash))) {
    throw new Error("Internal verification of the new hash failed; nothing was written");
  }

  await db.setUserPasswordHash(account.id, hash, new Date());

  const after = await db.getUserByOpenId(account.openId);
  console.log(
    JSON.stringify({
      email,
      accountId: account.id,
      openId: account.openId,
      status: after?.status ?? null,
      role: after?.role ?? null,
      hasPasswordHash: Boolean(after?.passwordHash),
      sessionVersion: after?.sessionVersion ?? null,
      afhubOperatorId: after?.afhubOperatorId ?? null,
    }),
  );
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("[phase-a-bootstrap] Failed:", error instanceof Error ? error.message : "unknown error");
    process.exit(1);
  });
