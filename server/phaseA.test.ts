import { afterEach, describe, expect, it, vi } from "vitest";
import { decodeJwt } from "jose";
import {
  hashPassword,
  isPasswordTooLong,
  passwordByteLength,
  verifyPassword,
} from "./passwords";
import { isTrustedOriginRequest } from "./_core/trustedOrigins";
import { sdk } from "./_core/sdk";
import { SESSION_MAX_AGE_MS } from "../shared/const";
import { readAfhubClients } from "./afhubUsers";

afterEach(() => {
  vi.unstubAllEnvs();
  delete process.env.MANSA_TRUSTED_ORIGINS;
  delete process.env.AFHUB_GENERIC_OPERATOR_FALLBACK;
  delete process.env.AFHUB_INTERNAL_BASE_URL;
  delete process.env.AFHUB_INTERNAL_KEY_ID;
  delete process.env.AFHUB_INTERNAL_PRIVATE_KEY;
  delete process.env.AFHUB_INTERNAL_OPERATOR_ID;
});

describe("Phase A passwords (scrypt)", () => {
  it("hashes and verifies, rejects a wrong password", async () => {
    const password = "correct horse battery staple";
    const stored = await hashPassword(password);
    expect(stored).toMatch(/^scrypt\$131072\$8\$1\$64\$/);
    expect(await verifyPassword(password, stored)).toBe(true);
    expect(await verifyPassword("wrong password value", stored)).toBe(false);
  }, 30_000);

  it("returns false for a missing hash without throwing", async () => {
    expect(await verifyPassword("any password at all", null)).toBe(false);
  }, 30_000);

  it("enforces the byte-length ceiling", () => {
    expect(passwordByteLength("é".repeat(513))).toBe(1026);
    expect(isPasswordTooLong("a".repeat(1025))).toBe(true);
    expect(isPasswordTooLong("a".repeat(1024))).toBe(false);
  });
});

function fakeReq(headers: Record<string, string>): never {
  return { headers, method: "POST" } as never;
}

describe("Phase A trusted origins (CSRF)", () => {
  it("allows only the explicit allow-list, refuses missing/foreign origins", () => {
    process.env.MANSA_TRUSTED_ORIGINS = "https://preview.example.com, https://mansa.example.com";
    expect(isTrustedOriginRequest(fakeReq({ origin: "https://preview.example.com" }))).toBe(true);
    expect(isTrustedOriginRequest(fakeReq({ origin: "https://evil.example.com" }))).toBe(false);
    expect(isTrustedOriginRequest(fakeReq({}))).toBe(false);
    expect(isTrustedOriginRequest(fakeReq({ referer: "https://mansa.example.com/dashboard" }))).toBe(true);
    expect(isTrustedOriginRequest(fakeReq({ origin: "https://preview.example.com.evil.com" }))).toBe(false);
  });

  it("refuses cross-site fetch metadata even from an allowed origin", () => {
    process.env.MANSA_TRUSTED_ORIGINS = "https://preview.example.com";
    expect(
      isTrustedOriginRequest(fakeReq({ origin: "https://preview.example.com", "sec-fetch-site": "cross-site" })),
    ).toBe(false);
  });

  it("fails closed when the allow-list is empty", () => {
    delete process.env.MANSA_TRUSTED_ORIGINS;
    expect(isTrustedOriginRequest(fakeReq({ origin: "https://preview.example.com" }))).toBe(false);
  });
});

describe("Phase A signed sessions", () => {
  it("caps every token at 8 hours and carries mode/gen/sv claims", async () => {
    vi.stubEnv("MANUS_PROJECT_ID", "project-test");
    vi.stubEnv("MANUS_JWT_SECRET", "phase-a-unit-test-signing-key");
    const token = await sdk.signSession(
      { openId: "mansa-email:admin@example.com", appId: "project-test", name: "Admin", mode: "individual", gen: 7, sv: 3 },
      { expiresInMs: 365 * 24 * 60 * 60 * 1000 },
    );
    const payload = decodeJwt(token);
    expect(payload.mode).toBe("individual");
    expect(payload.gen).toBe(7);
    expect(payload.sv).toBe(3);
    // exp is in seconds; the 8 h cap means exp must not exceed now + 28800 s
    // (signSession does not emit iat, so measure from the current time).
    expect(payload.exp).toBeTypeOf("number");
    const nowSeconds = Math.floor(Date.now() / 1000);
    expect(payload.exp as number).toBeLessThanOrEqual(nowSeconds + SESSION_MAX_AGE_MS / 1000);
    expect(payload.exp as number).toBeGreaterThan(nowSeconds);

    const verified = await sdk.verifySession(token);
    expect(verified).toMatchObject({ openId: "mansa-email:admin@example.com", mode: "individual", gen: 7, sv: 3 });
  });

  it("binds tokens to this project only", async () => {
    vi.stubEnv("MANUS_PROJECT_ID", "project-test");
    vi.stubEnv("MANUS_JWT_SECRET", "phase-a-unit-test-signing-key");
    const token = await sdk.signSession({ openId: "u1", appId: "project-test", name: "", mode: "legacy", gen: 1, sv: 1 });
    vi.stubEnv("MANUS_PROJECT_ID", "other-project");
    expect(await sdk.verifySession(token)).toBeNull();
  });
});

describe("Phase A Afhub operator identity (prepared, no Afhub change)", () => {
  function configureChannel() {
    process.env.AFHUB_INTERNAL_BASE_URL = "https://afhub.test";
    process.env.AFHUB_INTERNAL_KEY_ID = "mansa-moderation";
    process.env.AFHUB_INTERNAL_PRIVATE_KEY = "unused-in-this-test";
    process.env.AFHUB_INTERNAL_OPERATOR_ID = "mansa-moderation-admin";
  }

  it("refuses without calling Afhub when no individual operator is linked and fallback is off", async () => {
    configureChannel();
    delete process.env.AFHUB_GENERIC_OPERATOR_FALLBACK;
    const fetcher = vi.fn();
    const result = await readAfhubClients({
      page: 1,
      pageSize: 25,
      operatorId: null,
      fetcher: fetcher as typeof fetch,
    });
    expect(result.state).toBe("not_configured");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("uses the generic operator only when the temporary fallback is explicitly on", async () => {
    configureChannel();
    process.env.AFHUB_GENERIC_OPERATOR_FALLBACK = "true";
    let seenOperator: string | null = null;
    const fetcher = vi.fn(async (_input: unknown, init?: RequestInit) => {
      const headers = new Headers(init?.headers as Record<string, string>);
      seenOperator = headers.get("x-operator-id");
      return {
        ok: true,
        status: 200,
        headers: { get: () => null },
        text: async () => JSON.stringify({ items: [], page: 1, pageSize: 25, total: 0, hasMore: false }),
      } as unknown as Response;
    });
    // The dummy private key above cannot sign; use a real generated key instead.
    const { generateKeyPairSync } = await import("node:crypto");
    const { privateKey } = generateKeyPairSync("ed25519");
    process.env.AFHUB_INTERNAL_PRIVATE_KEY = privateKey.export({ type: "pkcs8", format: "pem" }) as string;
    const result = await readAfhubClients({
      page: 1,
      pageSize: 25,
      operatorId: null,
      fetcher: fetcher as typeof fetch,
    });
    expect(result.state).toBe("visible");
    expect(seenOperator).toBe("mansa-moderation-admin");
  });
});
