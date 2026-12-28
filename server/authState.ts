import { eq } from "drizzle-orm";
import { getDb } from "./db";
import { authSessionState } from "../drizzle/schema";
import { ENV } from "./_core/env";

// Global signed session generation (Phase A).
// - The single row in auth_session_state is the only source of truth for the
//   currently valid (authMode, sessionGeneration) pair, in both modes.
// - The generation is incremented transactionally, exactly once, whenever the
//   desired AUTH_MODE differs from the stored mode. Reconciliation runs at
//   server startup before traffic is accepted (fail closed on error).
// - Every token carries the generation it was issued under; a token from any
//   earlier generation can never become valid again after successive switches
//   legacy -> individual -> legacy (or the reverse).
export type AuthMode = "legacy" | "individual";

export type ValidSessionState = { authMode: AuthMode; sessionGeneration: number };

const STATE_ID = 1;

export async function getValidSessionState(): Promise<ValidSessionState | null> {
  const db = await getDb();
  if (!db) return null;
  const rows = await db.select().from(authSessionState).where(eq(authSessionState.id, STATE_ID)).limit(1);
  const row = rows[0];
  if (!row) return null;
  return { authMode: row.authMode, sessionGeneration: row.sessionGeneration };
}

/**
 * Align the stored state with the configured AUTH_MODE.
 * Returns the valid state after reconciliation. Throws on failure so the
 * caller can refuse to serve authenticated traffic (fail closed).
 */
export async function reconcileAuthSessionState(desiredMode: AuthMode): Promise<ValidSessionState> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available for auth session state reconciliation");

  return db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(authSessionState)
      .where(eq(authSessionState.id, STATE_ID))
      .limit(1)
      .for("update");
    const current = rows[0];

    if (!current) {
      const initial: ValidSessionState = { authMode: desiredMode, sessionGeneration: 1 };
      await tx.insert(authSessionState).values({ id: STATE_ID, ...initial });
      return initial;
    }

    if (current.authMode === desiredMode) {
      return { authMode: current.authMode, sessionGeneration: current.sessionGeneration };
    }

    const next: ValidSessionState = {
      authMode: desiredMode,
      sessionGeneration: current.sessionGeneration + 1,
    };
    await tx
      .update(authSessionState)
      .set({ authMode: next.authMode, sessionGeneration: next.sessionGeneration })
      .where(eq(authSessionState.id, STATE_ID));
    return next;
  });
}

export function desiredAuthMode(): AuthMode {
  return ENV.authMode;
}
