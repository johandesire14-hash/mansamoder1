import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHash, generateKeyPairSync, verify } from "node:crypto";
import { readAfhubClients } from "./afhubUsers";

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

describe("client interne Afhub (lecture seule)", () => {
  beforeEach(() => {
    configureChannel();
  });

  afterEach(() => {
    for (const key of ENV_KEYS) delete process.env[key];
    vi.restoreAllMocks();
  });

  it("signe la requête exactement comme l'API Afhub l'attend et normalise les profils", async () => {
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
            id: "11111111-2222-3333-4444-555555555555",
            name: "Cliente Test",
            handle: "@cliente.test",
            email: "cliente@example.test",
            joinedAt: "2025-01-01T00:00:00.000Z",
            activityDate: "2025-01-02T00:00:00.000Z",
            status: "Actif",
            role: "Créatrice",
            company: "Boutique Test",
            location: "ML",
            verified: true,
            avatarUrl: "",
            // Champ parasite : ne doit jamais traverser le serveur Mansa.
            secretField: "ne doit pas passer",
          },
        ],
        page: 1,
        pageSize: 25,
        total: 1,
        hasMore: false,
      });
    });

    const result = await readAfhubClients({ page: 1, pageSize: 25, fetcher: fetcher as typeof fetch });

    expect(signed).toBe(true);
    expect(result.state).toBe("visible");
    expect(result.total).toBe(1);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.email).toBe("cliente@example.test");
    expect(result.items[0]).not.toHaveProperty("secretField");
  });

  it("transmet la recherche et la pagination à l'API Afhub", async () => {
    const fetcher = vi.fn(async (input: unknown) => {
      const url = new URL(input as string);
      expect(url.pathname).toBe("/api/internal/v1/users");
      expect(url.searchParams.get("page")).toBe("2");
      expect(url.searchParams.get("pageSize")).toBe("10");
      expect(url.searchParams.get("q")).toBe("amina");
      return fakeResponse(200, { items: [], page: 2, pageSize: 10, total: 0, hasMore: false });
    });

    const result = await readAfhubClients({ page: 2, pageSize: 10, query: "amina", fetcher: fetcher as typeof fetch });

    expect(result.state).toBe("visible");
    expect(result.page).toBe(2);
    expect(result.items).toEqual([]);
  });

  it("retourne not_configured sans appeler Afhub quand la configuration manque", async () => {
    delete process.env.AFHUB_INTERNAL_PRIVATE_KEY;
    const fetcher = vi.fn();

    const result = await readAfhubClients({ page: 1, pageSize: 25, fetcher: fetcher as typeof fetch });

    expect(result.state).toBe("not_configured");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("traduit un refus Afhub en message générique sans retransmettre le corps distant", async () => {
    const fetcher = vi.fn(async () => fakeResponse(403, { error: "Opérateur non autorisé.", interne: "détail à ne pas afficher" }));

    const result = await readAfhubClients({ page: 1, pageSize: 25, fetcher: fetcher as typeof fetch });

    expect(result.state).toBe("unavailable");
    expect(result.message).not.toContain("détail à ne pas afficher");
    expect(result.items).toEqual([]);
  });

  it("accepte une clé privée PEM stockée sur une seule ligne par le formulaire de secrets", async () => {
    const pem = privateKey.export({ type: "pkcs8", format: "pem" }) as string;
    // Format réel du formulaire : marqueurs intacts, corps base64 sur une ligne.
    process.env.AFHUB_INTERNAL_PRIVATE_KEY = pem.replace(/\n/g, "");
    let signed = false;
    const fetcher = vi.fn(async (input: unknown, init?: RequestInit) => {
      signed = verifySignature(input, init);
      return fakeResponse(200, { items: [], page: 1, pageSize: 25, total: 0, hasMore: false });
    });

    const result = await readAfhubClients({ page: 1, pageSize: 25, fetcher: fetcher as typeof fetch });

    expect(result.state).toBe("visible");
    expect(signed).toBe(true);
  });
});
