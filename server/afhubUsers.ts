import { createHash, createPrivateKey, randomUUID, sign } from "node:crypto";
import { ENV } from "./_core/env";
import type { AfhubClientProfile, AfhubClientsPage } from "../shared/afhub";

// Client serveur pour l'API interne Afhub (GET /api/internal/v1/users).
// Sécurité :
// - ce module tourne uniquement côté serveur Mansa ; le navigateur ne voit
//   ni l'URL interne, ni la clé privée, ni les en-têtes de signature ;
// - chaque requête est signée en Ed25519 (clé privée du serveur Mansa) et
//   identifie l'opérateur Mansa enregistré côté Afhub ;
// - lecture seule : aucune écriture n'est jamais envoyée à Afhub depuis ici ;
// - les erreurs distantes ne sont jamais retransmises telles quelles.
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 15_000;

type UsersOptions = {
  page: number;
  pageSize: number;
  query?: string;
  fetcher?: typeof fetch;
  // Phase A: individual Afhub operator identity of the signed-in Mansa admin.
  // Empty means "no individual operator linked yet".
  operatorId?: string | null;
};

function notConfigured(message: string): AfhubClientsPage {
  return {
    state: "not_configured",
    message,
    items: [],
    page: 1,
    pageSize: 25,
    total: null,
    hasMore: false,
    checkedAt: new Date().toISOString(),
  };
}

function unavailable(message: string): AfhubClientsPage {
  return {
    state: "unavailable",
    message,
    items: [],
    page: 1,
    pageSize: 25,
    total: null,
    hasMore: false,
    checkedAt: new Date().toISOString(),
  };
}

function canonicalQuery(url: URL): string {
  return [...url.searchParams.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join("&");
}

function isHttpsBaseUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

function text(value: unknown, max = 300): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function normalizeItem(raw: unknown): AfhubClientProfile | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const id = text(record.id, 128);
  if (!id) return null;
  return {
    id,
    name: text(record.name, 200) || "Utilisateur",
    handle: text(record.handle, 120) || "—",
    email: text(record.email, 320) || "—",
    joinedAt: text(record.joinedAt, 80),
    activityDate: text(record.activityDate, 80),
    status: record.status === "Suspendu" ? "Suspendu" : "Actif",
    role: text(record.role, 120) || "—",
    company: text(record.company, 200) || "—",
    location: text(record.location, 200) || "—",
    verified: record.verified === true,
    avatarUrl: text(record.avatarUrl, 2000),
  };
}

export async function readAfhubClients(options: UsersOptions): Promise<AfhubClientsPage> {
  const baseUrl = ENV.afhubInternalBaseUrl;
  const keyId = ENV.afhubInternalKeyId;
  const privateKeyPem = ENV.afhubInternalPrivateKey;
  // Phase A identity resolution: prefer the caller's individual operator id;
  // fall back to the generic configured operator only when the temporary
  // fallback is explicitly enabled (each fallback use is logged, no secret).
  const individualOperatorId = (options.operatorId ?? "").trim();
  let operatorId = individualOperatorId;
  if (!operatorId) {
    if (ENV.afhubGenericOperatorFallback) {
      operatorId = ENV.afhubInternalOperatorId;
      console.warn("[AfhubUsers] Generic operator fallback used (temporary Phase A transition).");
    } else {
      return notConfigured(
        "Aucun opérateur Afhub individuel n’est lié à ce compte Mansa et le repli générique temporaire est désactivé.",
      );
    }
  }
  if (!baseUrl || !keyId || !privateKeyPem || !operatorId) {
    return notConfigured(
      "Le canal interne Afhub n’est pas configuré dans cet environnement Mansa. Les secrets du serveur sont requis.",
    );
  }
  if (!isHttpsBaseUrl(baseUrl)) {
    return notConfigured("L’adresse du serveur Afhub configurée n’est pas valide.");
  }

  let privateKey: ReturnType<typeof createPrivateKey>;
  try {
    privateKey = createPrivateKey(privateKeyPem);
  } catch {
    return notConfigured("La clé de signature du serveur Mansa est invalide.");
  }

  const page = Math.max(1, Math.min(Math.trunc(options.page) || 1, 10_000));
  const pageSize = Math.max(1, Math.min(Math.trunc(options.pageSize) || 25, 100));
  const query = (options.query ?? "").trim().slice(0, 120);

  const url = new URL("/api/internal/v1/users", baseUrl);
  url.searchParams.set("page", String(page));
  url.searchParams.set("pageSize", String(pageSize));
  if (query) url.searchParams.set("q", query);

  const timestamp = String(Math.floor(Date.now() / 1000));
  const nonce = randomUUID();
  const bodyHash = createHash("sha256").update("").digest("hex");
  // Phase B v2 : préfixe de domaine "v2" et opérateur inclus dans le message
  // signé. Afhub reconstruit le même message depuis l'en-tête reçu : toute
  // modification de X-Operator-Id après signature est donc détectée (401).
  const message = ["v2", "GET", url.pathname, canonicalQuery(url), bodyHash, timestamp, nonce, keyId, operatorId].join("\n");
  let signature: string;
  try {
    signature = sign(null, Buffer.from(message), privateKey).toString("base64url");
  } catch {
    return notConfigured("La signature du serveur Mansa n’a pas pu être produite.");
  }

  try {
    const response = await (options.fetcher ?? fetch)(url, {
      method: "GET",
      headers: {
        "X-Internal-Key-Id": keyId,
        "X-Internal-Timestamp": timestamp,
        "X-Internal-Nonce": nonce,
        "X-Internal-Signature": signature,
        "X-Internal-Signature-Version": "2",
        "X-Operator-Id": operatorId,
        Accept: "application/json",
      },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        return unavailable(
          "Afhub refuse cet accès serveur. Vérifiez la configuration interne des deux côtés (clé publique Afhub, opérateur Mansa actif).",
        );
      }
      return unavailable("La source Afhub est momentanément indisponible. Réessayez avec Actualiser.");
    }
    if (Number(response.headers.get("content-length") ?? "0") > MAX_RESPONSE_BYTES) {
      return unavailable("La réponse Afhub dépasse la limite de lecture de cet écran.");
    }
    const raw = await response.text();
    if (Buffer.byteLength(raw, "utf8") > MAX_RESPONSE_BYTES) {
      return unavailable("La réponse Afhub dépasse la limite de lecture de cet écran.");
    }
    const payload = JSON.parse(raw) as Record<string, unknown>;
    if (!payload || typeof payload !== "object" || !Array.isArray(payload.items)) {
      return unavailable("La source Afhub a renvoyé une réponse inattendue.");
    }
    const items = payload.items
      .map(normalizeItem)
      .filter((item): item is AfhubClientProfile => item !== null);
    const total = typeof payload.total === "number" && Number.isFinite(payload.total) ? payload.total : null;
    return {
      state: "visible",
      message: "Profils clients Afhub lus depuis le serveur Afhub, en lecture seule.",
      items,
      page: typeof payload.page === "number" ? payload.page : page,
      pageSize: typeof payload.pageSize === "number" ? payload.pageSize : pageSize,
      total,
      hasMore: payload.hasMore === true,
      checkedAt: new Date().toISOString(),
    };
  } catch {
    return unavailable("Impossible de lire Afhub pour le moment (connexion, délai ou réponse invalide).");
  }
}
