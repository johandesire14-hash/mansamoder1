import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHash, generateKeyPairSync, verify } from "node:crypto";
import { readAfhubFinances } from "./afhubFinances";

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

const samplePayload = {
  generatedAt: "2026-01-06T00:00:00.000Z",
  environment: "production",
  period: { from: null, to: null },
  currency: null,
  currencies: [
    {
      currency: "XOF",
      grossSalesAmount: 10000,
      salesCount: 1,
      afhubCommissionAmount: 1000,
      affiliateCommissionAmount: 0,
      affiliateIncompleteCount: 0,
      creatorPendingAmount: 0,
      creatorAvailableAmount: 8500,
      affiliatePendingAmount: 0,
      affiliateAvailableAmount: 0,
      incompleteEntryCount: 0,
      eurEquivalent: null,
      eurRate: null,
    },
  ],
  creators: [
    {
      id: "creator-1",
      currency: "XOF",
      pendingAmount: 0,
      availableAmount: 8500,
      dueAmount: 8500,
      salesCount: 1,
      incompleteEntryCount: 0,
    },
  ],
  affiliates: [],
  transactions: {
    items: [
      {
        paymentId: "pay-1",
        sasPayReference: "SASPAY-FIN-1",
        buyerId: "buyer-1",
        buyerName: "Acheteuse Test",
        creatorId: "creator-1",
        creatorName: "Créateur Un",
        companyId: "comp-1",
        offerId: "offer-1",
        offerName: "Offre Test",
        affiliateId: null,
        affiliateCode: null,
        affiliateRatePercent: null,
        grossAmount: 10000,
        currency: "XOF",
        providerNetAmount: 9500,
        providerFeeAmount: 500,
        providerFeeMode: "DEDUCTED",
        providerFeeStatus: "withheld",
        afhubCommissionAmount: 1000,
        affiliateCommissionAmount: 0,
        creatorShareAmount: 8500,
        environment: "production",
        availabilityStatus: "available",
        confirmedAt: "2026-01-01T00:00:00.000Z",
        availableAt: "2026-01-05T00:00:00.000Z",
      },
    ],
    page: 1,
    pageSize: 25,
    total: 1,
    hasMore: false,
  },
};

describe("client interne finances Afhub (lecture seule)", () => {
  beforeEach(() => {
    configureChannel();
  });

  afterEach(() => {
    for (const key of ENV_KEYS) delete process.env[key];
    vi.restoreAllMocks();
  });

  it("signe la requête vers /api/internal/v1/finances et normalise les agrégats", async () => {
    let signed = false;
    const fetcher = vi.fn(async (input: unknown, init?: RequestInit) => {
      signed = verifySignature(input, init);
      const headers = new Headers(init?.headers as Record<string, string>);
      expect(init?.method).toBe("GET");
      expect(headers.get("x-internal-key-id")).toBe("mansa-moderation");
      expect(headers.get("x-operator-id")).toBe("mansa-moderation-admin");
      expect(headers.get("authorization")).toBeNull();
      expect(headers.get("apikey")).toBeNull();
      return fakeResponse(200, samplePayload);
    });

    const result = await readAfhubFinances({ page: 1, pageSize: 25, fetcher: fetcher as typeof fetch });

    expect(signed).toBe(true);
    expect(result.state).toBe("visible");
    expect(result.environment).toBe("production");
    expect(result.currencies).toHaveLength(1);
    expect(result.currencies[0]?.grossSalesAmount).toBe(10000);
    expect(result.currencies[0]?.eurEquivalent).toBeNull();
    expect(result.creators[0]?.dueAmount).toBe(8500);
    expect(result.transactions.items[0]?.creatorShareAmount).toBe(8500);
    expect(result.transactions.items[0]?.providerFeeMode).toBe("DEDUCTED");
    expect(result.transactions.total).toBe(1);
  });

  it("transmet période, devise et pagination à l'API Afhub", async () => {
    const fetcher = vi.fn(async (input: unknown) => {
      const url = new URL(input as string);
      expect(url.pathname).toBe("/api/internal/v1/finances");
      expect(url.searchParams.get("page")).toBe("2");
      expect(url.searchParams.get("pageSize")).toBe("10");
      expect(url.searchParams.get("from")).toBe("2026-01-01T00:00:00.000Z");
      expect(url.searchParams.get("to")).toBe("2026-01-31T00:00:00.000Z");
      expect(url.searchParams.get("currency")).toBe("XOF");
      return fakeResponse(200, { ...samplePayload, transactions: { items: [], page: 2, pageSize: 10, total: 0, hasMore: false } });
    });

    const result = await readAfhubFinances({
      page: 2,
      pageSize: 10,
      from: "2026-01-01T00:00:00.000Z",
      to: "2026-01-31T00:00:00.000Z",
      currency: "xof",
      fetcher: fetcher as typeof fetch,
    });

    expect(result.state).toBe("visible");
    expect(result.transactions.page).toBe(2);
  });

  it("ignore une période ou une devise invalide au lieu de les transmettre", async () => {
    const fetcher = vi.fn(async (input: unknown) => {
      const url = new URL(input as string);
      expect(url.searchParams.get("from")).toBeNull();
      expect(url.searchParams.get("currency")).toBeNull();
      return fakeResponse(200, samplePayload);
    });

    const result = await readAfhubFinances({ page: 1, pageSize: 25, from: "pas-une-date", currency: "X", fetcher: fetcher as typeof fetch });

    expect(result.state).toBe("visible");
  });

  it("retourne not_configured sans appeler Afhub quand la configuration manque", async () => {
    delete process.env.AFHUB_INTERNAL_PRIVATE_KEY;
    const fetcher = vi.fn();

    const result = await readAfhubFinances({ page: 1, pageSize: 25, fetcher: fetcher as typeof fetch });

    expect(result.state).toBe("not_configured");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("traduit un refus Afhub (403) en message générique sans retransmettre le corps distant", async () => {
    const fetcher = vi.fn(async () => fakeResponse(403, { error: "Permission insuffisante.", interne: "détail à ne pas afficher" }));

    const result = await readAfhubFinances({ page: 1, pageSize: 25, fetcher: fetcher as typeof fetch });

    expect(result.state).toBe("unavailable");
    expect(result.message).not.toContain("détail à ne pas afficher");
    expect(result.message).toContain("finances");
    expect(result.currencies).toEqual([]);
  });

  it("traduit un grand livre indisponible (503) en état unavailable explicite", async () => {
    const fetcher = vi.fn(async () => fakeResponse(503, { error: "Grand livre financier indisponible." }));

    const result = await readAfhubFinances({ page: 1, pageSize: 25, fetcher: fetcher as typeof fetch });

    expect(result.state).toBe("unavailable");
    expect(result.message).toContain("grand livre");
    expect(result.transactions.items).toEqual([]);
  });
});
