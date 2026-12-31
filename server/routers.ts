import { COOKIE_NAME, SESSION_MAX_AGE_MS } from "@shared/const";
import { TRPCError } from "@trpc/server";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { getSessionCookieOptions } from "./_core/cookies";
import { ENV } from "./_core/env";
import { systemRouter } from "./_core/systemRouter";
import { sdk } from "./_core/sdk";
import { adminProcedure, publicProcedure, router } from "./_core/trpc";
import * as db from "./db";
import { getValidSessionState } from "./authState";
import {
  PASSWORD_MAX_BYTES,
  PASSWORD_MIN_LENGTH,
  PasswordBusyError,
  hashPassword,
  isPasswordTooLong,
  passwordByteLength,
  verifyPassword,
} from "./passwords";
import { readAfhubSnapshot } from "./afhub";
import { readAfhubClients } from "./afhubUsers";
import { readAfhubPayments } from "./afhubPayments";
import { readAfhubFinances } from "./afhubFinances";

// Phase A constants (brute-force protection). The IP window is shared across
// instances through login_attempts; the per-account counter/lock lives on users.
const IP_WINDOW_MS = 15 * 60 * 1000;
const IP_MAX_ATTEMPTS = 20;
const ACCOUNT_MAX_FAILURES = 5;
const ACCOUNT_LOCK_MS = 15 * 60 * 1000;

const GENERIC_LOGIN_ERROR = "Adresse e-mail ou mot de passe incorrect.";

function genericAuthError(code: "UNAUTHORIZED" | "TOO_MANY_REQUESTS" = "UNAUTHORIZED"): TRPCError {
  return new TRPCError({ code, message: GENERIC_LOGIN_ERROR });
}

function secretsMatch(expected: string, received: string): boolean {
  const expectedBuffer = Buffer.from(expected);
  const receivedBuffer = Buffer.from(received);
  if (expectedBuffer.length !== receivedBuffer.length) return false;
  return timingSafeEqual(expectedBuffer, receivedBuffer);
}

function clientIp(req: { headers: Record<string, string | string[] | undefined>; ip?: string }): string {
  // Behind the Manus proxy the left-most X-Forwarded-For entry is the client.
  // Fall back to the Express ip, then to a constant bucket (rate limit still
  // applies globally rather than disappearing).
  const forwarded = req.headers["x-forwarded-for"];
  const first = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  if (first) {
    const candidate = first.split(",")[0]?.trim();
    if (candidate) return candidate;
  }
  return req.ip?.trim() ? req.ip.trim() : "unknown";
}

type AuthMode = "legacy" | "individual";

type CookieContext = {
  req: Parameters<typeof getSessionCookieOptions>[0];
  res: { cookie: (name: string, value: string, options: Record<string, unknown>) => void };
};

async function issueSessionCookie(
  ctx: CookieContext,
  openId: string,
  name: string,
  sessionVersion?: number,
): Promise<void> {
  const sessionToken = await sdk.createSessionToken(openId, { name, sessionVersion });
  const cookieOptions = getSessionCookieOptions(ctx.req);
  ctx.res.cookie(COOKIE_NAME, sessionToken, {
    ...cookieOptions,
    maxAge: SESSION_MAX_AGE_MS,
  });
}

async function loginLegacy(email: string, password: string): Promise<boolean> {
  const isAllowed =
    Boolean(ENV.adminEmail) &&
    Boolean(ENV.adminPassword) &&
    email === ENV.adminEmail &&
    secretsMatch(ENV.adminPassword, password);
  return isAllowed;
}

async function loginIndividual(
  emailNormalized: string,
  password: string,
  ip: string,
): Promise<{ openId: string; name: string; sessionVersion: number }> {
  const now = new Date();
  const user = await db.getUserByEmailNormalized(emailNormalized);

  if (!user) {
    // Identical cost to a real verification: no account-existence oracle.
    await verifyPassword(password, null).catch(() => undefined);
    await db.registerLoginAttempt(ip, new Date(now.getTime() - IP_WINDOW_MS)).catch(() => undefined);
    throw genericAuthError();
  }

  const locked = user.lockedUntil ? new Date(user.lockedUntil).getTime() > now.getTime() : false;
  const active = user.status === "active";

  // Always run one verification (real or dummy) before any decision so timing
  // does not reveal lock/status/password state.
  let passwordOk = false;
  try {
    passwordOk = await verifyPassword(password, user.passwordHash);
  } catch (error) {
    if (error instanceof PasswordBusyError) throw genericAuthError("TOO_MANY_REQUESTS");
    throw error;
  }

  if (!active || locked || !passwordOk || !user.passwordHash) {
    if (active && !locked) {
      const nextCount = (user.failedLoginCount ?? 0) + 1;
      const lockedUntil = nextCount >= ACCOUNT_MAX_FAILURES ? new Date(now.getTime() + ACCOUNT_LOCK_MS) : null;
      await db.recordFailedLogin(user.id, lockedUntil).catch(() => undefined);
    }
    await db.registerLoginAttempt(ip, new Date(now.getTime() - IP_WINDOW_MS)).catch(() => undefined);
    throw genericAuthError();
  }

  await db.recordSuccessfulLogin(user.id, now);
  return {
    openId: user.openId,
    name: user.name?.trim() ? user.name : "Administrateur Mansa",
    sessionVersion: user.sessionVersion ?? 1,
  };
}

export const appRouter = router({
  system: systemRouter,
  // Afhub clients are not Mansa operators: access uses the local Mansa
  // administrator role resolved from the signed project session.
  afhub: router({
    // Snapshot public Supabase (clé publishable, lecture seule) : il n'utilise
    // pas le canal opérateur signé, donc pas d'identité opérateur ici.
    snapshot: adminProcedure.query(() => readAfhubSnapshot()),
    // Vrais profils clients Afhub, lus côté serveur via l'API interne signée.
    // adminProcedure vérifie le rôle administrateur local Mansa à chaque appel.
    // Aucune écriture n'existe sur cette procédure.
    users: adminProcedure
      .input(
        z.object({
          page: z.number().int().min(1).max(10000).default(1),
          pageSize: z.number().int().min(1).max(100).default(25),
          q: z.string().trim().max(120).default(""),
        }),
      )
      .query(({ input, ctx }) => readAfhubClients({ ...input, operatorId: ctx.user.afhubOperatorId })),
    // Vrais paiements Afhub, lus côté serveur via l'API interne signée
    // (permission payments.read requise côté Afhub).
    // adminProcedure vérifie le rôle administrateur local Mansa à chaque appel.
    // Aucune écriture n'existe sur cette procédure.
    payments: adminProcedure
      .input(
        z.object({
          page: z.number().int().min(1).max(10000).default(1),
          pageSize: z.number().int().min(1).max(100).default(25),
          q: z.string().trim().max(120).default(""),
          status: z.enum(["", "pending", "success", "failed"]).default(""),
        }),
      )
      .query(({ input, ctx }) => readAfhubPayments({ ...input, operatorId: ctx.user.afhubOperatorId })),
    // Vraies finances Afhub (grand livre), lues côté serveur via l'API
    // interne signée (permission finances.read requise côté Afhub).
    // adminProcedure vérifie le rôle administrateur local Mansa à chaque appel.
    // Lecture seule : aucune écriture financière n'existe sur cette procédure.
    finances: adminProcedure
      .input(
        z.object({
          page: z.number().int().min(1).max(10000).default(1),
          pageSize: z.number().int().min(1).max(100).default(25),
          from: z.string().trim().max(40).default(""),
          to: z.string().trim().max(40).default(""),
          currency: z.string().trim().max(8).default(""),
        }),
      )
      .query(({ input, ctx }) => readAfhubFinances({ ...input, operatorId: ctx.user.afhubOperatorId })),
    // Phase B — liaison individuelle compte Mansa ↔ opérateur Afhub.
    // Admin uniquement. Le navigateur ne fournit JAMAIS l'identité utilisée
    // pour les appels Afhub (elle vient de la session serveur) ; cette
    // procédure sert uniquement à enregistrer le lien, après vérification :
    // compte cible actif et administrateur, e-mail normalisé identique à
    // celui attendu pour l'opérateur (données saisies par le propriétaire
    // lors du provisionnement hors API — aucun appel staff.* n'est requis,
    // donc aucune permission staff n'est accordée pour lier). Le lien est
    // journalisé avec l'auteur (compte appelant) dans la base Mansa.
    linkOperator: adminProcedure
      .input(
        z.object({
          userId: z.number().int().positive(),
          operatorId: z.string().trim().min(1).max(128),
          expectedOperatorEmail: z.string().trim().email(),
        }),
      )
      .mutation(async ({ input, ctx }) => {
        const account = await db.getUserByIdForLink(input.userId);
        if (!account) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Compte Mansa introuvable." });
        }
        if (account.role !== "admin" || account.status !== "active") {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Seul un compte administrateur actif peut être lié à un opérateur Afhub.",
          });
        }
        const accountEmail = db.normalizeEmail(account.emailNormalized ?? account.email ?? "");
        const expectedEmail = db.normalizeEmail(input.expectedOperatorEmail);
        if (!accountEmail || accountEmail !== expectedEmail) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "L'e-mail du compte ne correspond pas à l'opérateur Afhub attendu : liaison refusée.",
          });
        }
        try {
          await db.linkUserAfhubOperator(input.userId, input.operatorId, ctx.user.openId);
        } catch (error) {
          if (error instanceof db.AfhubOperatorAlreadyLinkedError) {
            throw new TRPCError({ code: "CONFLICT", message: error.message });
          }
          throw error;
        }
        return { success: true as const, userId: input.userId, operatorId: input.operatorId };
      }),
  }),
  auth: router({
    // Never expose passwordHash or brute-force counters to the client.
    me: publicProcedure.query(opts => {
      const user = opts.ctx.user;
      if (!user) return null;
      const {
        passwordHash: _passwordHash,
        failedLoginCount: _failedLoginCount,
        lockedUntil: _lockedUntil,
        ...safeUser
      } = user;
      return safeUser;
    }),
    login: publicProcedure
      .input(
        z.object({
          email: z.string().trim().email(),
          password: z.string().min(1),
        }),
      )
      .mutation(async ({ input, ctx }) => {
        const email = input.email.trim().toLowerCase();
        const password = input.password;

        if (isPasswordTooLong(password)) {
          throw genericAuthError();
        }

        const state = await getValidSessionState();
        if (!state) throw genericAuthError();
        const mode: AuthMode = state.authMode;
        const ip = clientIp(ctx.req as never);

        // IP rate limit first: refuse before any password work.
        const windowStart = new Date(Date.now() - IP_WINDOW_MS);
        const ipAttempts = await db.getIpLoginAttempts(ip, windowStart).catch(() => 0);
        if (ipAttempts >= IP_MAX_ATTEMPTS) {
          throw genericAuthError("TOO_MANY_REQUESTS");
        }

        if (mode === "legacy") {
          const ok = await loginLegacy(email, password);
          if (!ok) {
            await db.registerLoginAttempt(ip, windowStart).catch(() => undefined);
            throw genericAuthError();
          }
          const openId = `mansa-email:${email}`;
          await db.upsertUser({
            openId,
            name: "Administrateur Mansa",
            email,
            emailNormalized: email,
            loginMethod: "email",
            role: "admin",
            lastSignedIn: new Date(),
          });
          await issueSessionCookie(ctx as CookieContext, openId, "Administrateur Mansa");
          return { success: true } as const;
        }

        // individual mode
        const account = await loginIndividual(email, password, ip);
        await issueSessionCookie(ctx as CookieContext, account.openId, account.name, account.sessionVersion);
        return { success: true } as const;
      }),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),
});

export type AppRouter = typeof appRouter;

// Re-exported for the controlled admin provisioning script (never exposed as a
// public procedure): hashing with the Phase A parameters lives in passwords.ts.
export { hashPassword, PASSWORD_MIN_LENGTH, passwordByteLength };
