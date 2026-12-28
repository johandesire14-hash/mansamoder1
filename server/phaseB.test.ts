import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHash, generateKeyPairSync, verify } from "node:crypto";
import { readAfhubClients } from "./afhubUsers";
import { readAfhubPayments } from "./afhubPayments";

const { privateKey, publicKey } = generateKeyPairSync("ed25519");

const ENV_KEYS = [
  "AFHUB_INTERNAL_BASE_URL",
  "AFHUB_INTERNAL_KEY_ID",
  "AFHUB_INTERNAL_PRIVATE_KEY",
  "AFHUB_INTERNAL_OPERATOR_ID",
  "AFHUB_GENERIC_OPERATOR_FALLBACK",
] as const;

function configureChannel() {
  process.env.AFHUB_INTERNAL_BASE_URL = "https://afhub.test";
  process.env.AFHUB_INTERNAL_KEY_ID = "mansa-moderation";
  process.env.AFHUB_INTERNAL_PRIVATE_KEY = privateKey.export({
    type: "pkcs8",
    format: "pem",
  }) as string;
  process.env.AFHUB_INTERNAL_OPERATOR_ID = "mansa-moderation-admin";
  process.env.AFHUB_GENERIC_OPERATOR_FALLBACK = "true";
}

function fakeResponse(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => null },
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

function verifyV2(input: unknown, init?: RequestInit) {
  const url = new URL(input as string);
  const headers = new Headers(init?.headers as Record<string, string>);
  const keyId = headers.get("x-internal-key-id") ?? "";
  const timestamp = headers.get("x-internal-timestamp") ?? "";
  const nonce = headers.get("x-internal-nonce") ?? "";
  const signature = headers.get("x-internal-signature") ?? "";
  const operatorId = headers.get("x-operator-id") ?? "";
  const canonicalQuery = [...url.searchParams.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join("&");
  const bodyHash = createHash("sha256").update("").digest("hex");
  const message = ["v2", "GET", url.pathname, canonicalQuery, bodyHash, timestamp, nonce, keyId, operatorId].join("\n");
  return {
    versionHeader: headers.get("x-internal-signature-version"),
    valid: verify(null, Buffer.from(message), publicKey, Buffer.from(signature, "base64url")),
    operatorId,
  };
}

describe("Phase B — signature v2 et identité opérateur liée", () => {
  beforeEach(() => configureChannel());
  afterEach(() => {
    for (const key of ENV_KEYS) delete process.env[key];
    vi.restoreAllMocks();
  });

  it("signe en v2 avec l'opérateur individuel lié au compte (users)", async () => {
    let seen: ReturnType<typeof verifyV2> | null = null;
    const fetcher = vi.fn(async (input: unknown, init?: RequestInit) => {
      seen = verifyV2(input, init);
      return fakeResponse(200, { items: [], page: 1, pageSize: 25, total: 0, hasMore: false });
    });
    const result = await readAfhubClients({
      page: 1,
      pageSize: 25,
      operatorId: "staff-individuel-1",
      fetcher: fetcher as typeof fetch,
    });
    expect(result.state).toBe("visible");
    expect(seen?.versionHeader).toBe("2");
    expect(seen?.valid).toBe(true);
    expect(seen?.operatorId).toBe("staff-individuel-1");
  });

  it("signe en v2 avec l'opérateur individuel lié au compte (payments)", async () => {
    let seen: ReturnType<typeof verifyV2> | null = null;
    const fetcher = vi.fn(async (input: unknown, init?: RequestInit) => {
      seen = verifyV2(input, init);
      return fakeResponse(200, { items: [], page: 1, pageSize: 25, total: 0, hasMore: false });
    });
    const result = await readAfhubPayments({
      page: 1,
      pageSize: 25,
      operatorId: "staff-individuel-1",
      fetcher: fetcher as typeof fetch,
    });
    expect(result.state).toBe("visible");
    expect(seen?.versionHeader).toBe("2");
    expect(seen?.valid).toBe(true);
    expect(seen?.operatorId).toBe("staff-individuel-1");
  });

  it("un opérateur individuel révoqué côté Afhub (403) ne déclenche aucun repli générique", async () => {
    const seenOperators: string[] = [];
    const fetcher = vi.fn(async (_input: unknown, init?: RequestInit) => {
      const headers = new Headers(init?.headers as Record<string, string>);
      seenOperators.push(headers.get("x-operator-id") ?? "");
      return fakeResponse(403, { error: "Opérateur non autorisé." });
    });
    const result = await readAfhubClients({
      page: 1,
      pageSize: 25,
      operatorId: "staff-revoque",
      fetcher: fetcher as typeof fetch,
    });
    expect(result.state).toBe("unavailable");
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(seenOperators).toEqual(["staff-revoque"]);
    expect(seenOperators).not.toContain("mansa-moderation-admin");
  });

  it("sans opérateur lié, le repli générique temporaire reste utilisé uniquement si activé", async () => {
    const seenOperators: string[] = [];
    const fetcher = vi.fn(async (_input: unknown, init?: RequestInit) => {
      const headers = new Headers(init?.headers as Record<string, string>);
      seenOperators.push(headers.get("x-operator-id") ?? "");
      return fakeResponse(200, { items: [], page: 1, pageSize: 25, total: 0, hasMore: false });
    });
    const result = await readAfhubPayments({
      page: 1,
      pageSize: 25,
      operatorId: null,
      fetcher: fetcher as typeof fetch,
    });
    expect(result.state).toBe("visible");
    expect(seenOperators).toEqual(["mansa-moderation-admin"]);
  });
});

describe("Phase B — procédure de liaison (garde-fous)", () => {
  it("la procédure exige un administrateur : un appelant non-admin est rejeté avant toute lecture", async () => {
    const { appRouter } = await import("./routers");
    const caller = appRouter.createCaller({ user: null, req: {}, res: {} } as never);
    await expect(
      caller.afhub.linkOperator({ userId: 1, operatorId: "staff-x", expectedOperatorEmail: "a@b.test" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("refuse la liaison si l'e-mail du compte ne correspond pas à l'opérateur attendu", async () => {
    vi.resetModules();
    const db = await import("./db");
    const spy = vi.spyOn(db, "getUserByIdForLink").mockResolvedValue({
      id: 7,
      email: "autre@exemple.test",
      emailNormalized: "autre@exemple.test",
      role: "admin",
      status: "active",
      afhubOperatorId: null,
    } as never);
    const linkSpy = vi.spyOn(db, "linkUserAfhubOperator");
    const { appRouter } = await import("./routers");
    const caller = appRouter.createCaller({
      user: { openId: "mansa-email:admin@exemple.test", role: "admin" },
      req: {},
      res: {},
    } as never);
    await expect(
      caller.afhub.linkOperator({
        userId: 7,
        operatorId: "staff-victime",
        expectedOperatorEmail: "johandesire14@gmail.com",
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(linkSpy).not.toHaveBeenCalled();
    spy.mockRestore();
    linkSpy.mockRestore();
  });
});
