import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHash, generateKeyPairSync, verify } from "node:crypto";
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
  // Phase A: these fixtures exercise the temporary generic-operator fallback
  // explicitly (no individual operator is passed to the reader).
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

function verifySignature(input: unknown, init?: RequestInit) {
  const url = new URL(input as string);
  const headers = new Headers(init?.headers as Record<string, string>);
  const keyId = headers.get("x-internal-key-id") ?? "";
  const timestamp = headers.get("x-internal-timestamp") ?? "";
  const nonce = headers.get("x-internal-nonce") ?? "";
  const signature = headers.get("x-internal-signature") ?? "";
  const operatorId = headers.get("x-operator-id") ?? "";
  // Phase B v2 : version + opérateur font partie du message signé.
  expect(headers.get("x-internal-signature-version")).toBe("2");
  const canonicalQuery = [...url.searchParams.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join("&");
  const bodyHash = createHash("sha256").update("").digest("hex");
  const message = ["v2", "GET", url.pathname, canonicalQuery, bodyHash, timestamp, nonce, keyId, operatorId].join("\n");
  return verify(null, Buffer.from(message), publicKey, Buffer.from(signature, "base64url"));
}

describe("client interne paiements Afhub (lecture seule)", () => {
  beforeEach(() => {
    configureChannel();
  });

  afterEach(() => {
    for (const key of ENV_KEYS) delete process.env[key];
    vi.restoreAllMocks();
  });

  it("signe la requête vers /api/internal/v1/payments et normalise les paiements", async () => {
    let signed = false;
    const fetcher = vi.fn(async (input: unknown, init?: RequestInit) => {
      signed = verifySignature(input, init);
      const headers = new Headers(init?.headers as Record<string, string>);
      expect(init?.method).toBe("GET");
      expect(headers.get("x-internal-key-id")).toBe("mansa-moderation");
      expect(headers.get("x-operator-id")).toBe("mansa-moderation-admin");
      expect(headers.get("authorization")).toBeNull();
      expect(headers.get("apikey")).toBeNull();
      return fakeResponse(200, {
        items: [
          {
            id: "pay-1",
            clientId: "11111111-2222-3333-4444-555555555555",
            clientName: "Cliente Test",
            clientEmail: "cliente@example.test",
            offerId: "22222222-3333-4444-5555-666666666666",
            offerName: "Offre Test",
            companyId: "comp-test",
            companyName: "Entreprise Test",
            amount: 15000,
            currency: "XOF",
            status: "success",
            billingCycle: "monthly",
            provider: "saspay",
            sasPayReference: "SASPAY-TEST-1",
            createdAt: "2026-01-02T00:00:00.000Z",
            updatedAt: "2026-01-02T00:05:00.000Z",
            confirmedAt: "2026-01-02T00:05:00.000Z",
            // Champ parasite : ne doit jamais traverser le serveur Mansa.
            idempotencyKey: "ne doit pas passer",
          },
        ],
        page: 1,
        pageSize: 25,
        total: 1,
        hasMore: false,
      });
    });

    const result = await readAfhubPayments({ page: 1, pageSize: 25, fetcher: fetcher as typeof fetch });

    expect(signed).toBe(true);
    expect(result.state).toBe("visible");
    expect(result.total).toBe(1);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.amount).toBe(15000);
    expect(result.items[0]?.currency).toBe("XOF");
    expect(result.items[0]?.status).toBe("success");
    expect(result.items[0]?.sasPayReference).toBe("SASPAY-TEST-1");
    expect(result.items[0]).not.toHaveProperty("idempotencyKey");
  });

  it("transmet recherche, statut et pagination à l'API Afhub", async () => {
    const fetcher = vi.fn(async (input: unknown) => {
      const url = new URL(input as string);
      expect(url.pathname).toBe("/api/internal/v1/payments");
      expect(url.searchParams.get("page")).toBe("2");
      expect(url.searchParams.get("pageSize")).toBe("10");
      expect(url.searchParams.get("q")).toBe("saspay");
      expect(url.searchParams.get("status")).toBe("success");
      return fakeResponse(200, { items: [], page: 2, pageSize: 10, total: 0, hasMore: false });
    });

    const result = await readAfhubPayments({ page: 2, pageSize: 10, query: "saspay", status: "success", fetcher: fetcher as typeof fetch });

    expect(result.state).toBe("visible");
    expect(result.page).toBe(2);
    expect(result.items).toEqual([]);
  });

  it("ignore un statut invalide au lieu de le transmettre", async () => {
    const fetcher = vi.fn(async (input: unknown) => {
      const url = new URL(input as string);
      expect(url.searchParams.get("status")).toBeNull();
      return fakeResponse(200, { items: [], page: 1, pageSize: 25, total: 0, hasMore: false });
    });

    const result = await readAfhubPayments({ page: 1, pageSize: 25, status: "remboursé", fetcher: fetcher as typeof fetch });

    expect(result.state).toBe("visible");
  });

  it("retourne not_configured sans appeler Afhub quand la configuration manque", async () => {
    delete process.env.AFHUB_INTERNAL_PRIVATE_KEY;
    const fetcher = vi.fn();

    const result = await readAfhubPayments({ page: 1, pageSize: 25, fetcher: fetcher as typeof fetch });

    expect(result.state).toBe("not_configured");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("traduit un refus Afhub en message générique sans retransmettre le corps distant", async () => {
    const fetcher = vi.fn(async () => fakeResponse(403, { error: "Permission insuffisante.", interne: "détail à ne pas afficher" }));

    const result = await readAfhubPayments({ page: 1, pageSize: 25, fetcher: fetcher as typeof fetch });

    expect(result.state).toBe("unavailable");
    expect(result.message).not.toContain("détail à ne pas afficher");
    expect(result.items).toEqual([]);
  });
});
