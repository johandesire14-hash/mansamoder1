import { createHash, createPrivateKey, randomUUID, sign } from "node:crypto";
import { ENV } from "./_core/env";
import type {
  AfhubFinanceBeneficiary,
  AfhubFinanceCurrencySummary,
  AfhubFinanceTransaction,
  AfhubFinances,
} from "../shared/afhub";

// Client serveur pour l'API interne Afhub des finances
// (GET /api/internal/v1/finances). Même modèle de sécurité que les canaux
// utilisateurs et paiements (server/afhubPayments.ts) :
// - ce module tourne uniquement côté serveur Mansa ; le navigateur ne voit
//   ni l'URL interne, ni la clé privée, ni les en-têtes de signature ;
// - chaque requête est signée en Ed25519 v2 et identifie l'opérateur Mansa
//   enregistré côté Afhub (permission « finances.read » requise là-bas) ;
// - lecture seule : aucune écriture n'est jamais envoyée à Afhub depuis ici ;
// - les erreurs distantes ne sont jamais retransmises telles quelles.
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 15_000;
const FEE_STATUSES = ["withheld", "buyer_paid", "net_equals_gross", "unavailable", "inconsistent"] as const;

type FinancesOptions = {
  page: number;
  pageSize: number;
  from?: string;
  to?: string;
  currency?: string;
  fetcher?: typeof fetch;
  // Phase A: individual Afhub operator identity of the signed-in Mansa admin.
  operatorId?: string | null;
};

function emptyResult(state: AfhubFinances["state"], message: string): AfhubFinances {
  return {
    state,
    message,
    generatedAt: null,
    environment: null,
    period: { from: null, to: null },
    currency: null,
    currencies: [],
    creators: [],
    affiliates: [],
    transactions: { items: [], page: 1, pageSize: 25, total: null, hasMore: false },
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

function toAmount(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value.trim())) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function toCount(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.trunc(parsed) : 0;
}

function normalizeCurrencySummary(raw: unknown): AfhubFinanceCurrencySummary | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const currency = text(record.currency, 20).toUpperCase();
  if (!currency) return null;
  const eurRateRaw = record.eurRate;
  const eurRate =
    eurRateRaw && typeof eurRateRaw === "object" && !Array.isArray(eurRateRaw)
      ? {
          rate: toAmount((eurRateRaw as Record<string, unknown>).rate) ?? 0,
          source: text((eurRateRaw as Record<string, unknown>).source, 200),
          date: text((eurRateRaw as Record<string, unknown>).date, 80),
        }
      : null;
  return {
    currency,
    grossSalesAmount: toAmount(record.grossSalesAmount) ?? 0,
    salesCount: toCount(record.salesCount),
    afhubCommissionAmount: toAmount(record.afhubCommissionAmount) ?? 0,
    affiliateCommissionAmount: toAmount(record.affiliateCommissionAmount),
    affiliateIncompleteCount: toCount(record.affiliateIncompleteCount),
    creatorPendingAmount: toAmount(record.creatorPendingAmount) ?? 0,
    creatorAvailableAmount: toAmount(record.creatorAvailableAmount) ?? 0,
    affiliatePendingAmount: toAmount(record.affiliatePendingAmount) ?? 0,
    affiliateAvailableAmount: toAmount(record.affiliateAvailableAmount) ?? 0,
    incompleteEntryCount: toCount(record.incompleteEntryCount),
    eurEquivalent: toAmount(record.eurEquivalent),
    eurRate: eurRate && eurRate.rate > 0 && eurRate.source && eurRate.date ? eurRate : null,
  };
}

function normalizeBeneficiary(raw: unknown): AfhubFinanceBeneficiary | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const id = text(record.id, 256);
  const currency = text(record.currency, 20).toUpperCase();
  if (!id || !currency) return null;
  return {
    id,
    currency,
    pendingAmount: toAmount(record.pendingAmount) ?? 0,
    availableAmount: toAmount(record.availableAmount) ?? 0,
    dueAmount: toAmount(record.dueAmount) ?? 0,
    salesCount: toCount(record.salesCount),
    incompleteEntryCount: toCount(record.incompleteEntryCount),
  };
}

function normalizeTransaction(raw: unknown): AfhubFinanceTransaction | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const paymentId = text(record.paymentId, 128);
  if (!paymentId) return null;
  const feeStatus = text(record.providerFeeStatus, 40);
  return {
    paymentId,
    sasPayReference: text(record.sasPayReference, 128),
    buyerId: text(record.buyerId, 128),
    buyerName: text(record.buyerName, 200),
    creatorId: text(record.creatorId, 128),
    creatorName: text(record.creatorName, 200),
    companyId: text(record.companyId, 128),
    offerId: text(record.offerId, 128),
    offerName: text(record.offerName, 200),
    affiliateId: text(record.affiliateId, 128) || null,
    affiliateCode: text(record.affiliateCode, 128) || null,
    affiliateRatePercent: toAmount(record.affiliateRatePercent),
    grossAmount: toAmount(record.grossAmount),
    currency: text(record.currency, 20).toUpperCase(),
    providerNetAmount: toAmount(record.providerNetAmount),
    providerFeeAmount: toAmount(record.providerFeeAmount),
    providerFeeMode: text(record.providerFeeMode, 20) || null,
    providerFeeStatus: (FEE_STATUSES as readonly string[]).includes(feeStatus)
      ? (feeStatus as AfhubFinanceTransaction["providerFeeStatus"])
      : "unavailable",
    afhubCommissionAmount: toAmount(record.afhubCommissionAmount),
    affiliateCommissionAmount: toAmount(record.affiliateCommissionAmount),
    creatorShareAmount: toAmount(record.creatorShareAmount),
    environment: text(record.environment, 20),
    availabilityStatus: text(record.availabilityStatus, 20) === "available" ? "available" : "incoming",
    confirmedAt: text(record.confirmedAt, 80),
    availableAt: text(record.availableAt, 80),
  };
}

export async function readAfhubFinances(options: FinancesOptions): Promise<AfhubFinances> {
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
      console.warn("[AfhubFinances] Generic operator fallback used (temporary Phase A transition).");
    } else {
      return emptyResult(
        "not_configured",
        "Aucun opérateur Afhub individuel n’est lié à ce compte Mansa et le repli générique temporaire est désactivé.",
      );
    }
  }
  if (!baseUrl || !keyId || !privateKeyPem || !operatorId) {
    return emptyResult(
      "not_configured",
      "Le canal interne Afhub n’est pas configuré dans cet environnement Mansa. Les secrets du serveur sont requis.",
    );
  }
  if (!isHttpsBaseUrl(baseUrl)) {
    return emptyResult("not_configured", "L’adresse du serveur Afhub configurée n’est pas valide.");
  }

  let privateKey: ReturnType<typeof createPrivateKey>;
  try {
    privateKey = createPrivateKey(privateKeyPem);
  } catch {
    return emptyResult("not_configured", "La clé de signature du serveur Mansa est invalide.");
  }

  const page = Math.max(1, Math.min(Math.trunc(options.page) || 1, 10_000));
  const pageSize = Math.max(1, Math.min(Math.trunc(options.pageSize) || 25, 100));
  const currency = (options.currency ?? "").trim().toUpperCase();
  const validCurrency = /^[A-Z]{3,8}$/.test(currency) ? currency : "";
  const from = (options.from ?? "").trim();
  const to = (options.to ?? "").trim();
  const validFrom = from && Number.isFinite(Date.parse(from)) ? new Date(Date.parse(from)).toISOString() : "";
  const validTo = to && Number.isFinite(Date.parse(to)) ? new Date(Date.parse(to)).toISOString() : "";

  const url = new URL("/api/internal/v1/finances", baseUrl);
  url.searchParams.set("page", String(page));
  url.searchParams.set("pageSize", String(pageSize));
  if (validFrom) url.searchParams.set("from", validFrom);
  if (validTo) url.searchParams.set("to", validTo);
  if (validCurrency) url.searchParams.set("currency", validCurrency);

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
    return emptyResult("not_configured", "La signature du serveur Mansa n’a pas pu être produite.");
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
        return emptyResult(
          "unavailable",
          "Afhub refuse cet accès serveur. Vérifiez la configuration interne des deux côtés (clé publique Afhub, opérateur Mansa actif avec la permission finances en lecture).",
        );
      }
      if (response.status === 503) {
        return emptyResult(
          "unavailable",
          "Le grand livre financier Afhub est indisponible pour le moment. Aucune donnée n’est affichée à la place.",
        );
      }
      return emptyResult("unavailable", "La source Afhub est momentanément indisponible. Réessayez avec Actualiser.");
    }
    if (Number(response.headers.get("content-length") ?? "0") > MAX_RESPONSE_BYTES) {
      return emptyResult("unavailable", "La réponse Afhub dépasse la limite de lecture de cet écran.");
    }
    const raw = await response.text();
    if (Buffer.byteLength(raw, "utf8") > MAX_RESPONSE_BYTES) {
      return emptyResult("unavailable", "La réponse Afhub dépasse la limite de lecture de cet écran.");
    }
    const payload = JSON.parse(raw) as Record<string, unknown>;
    if (!payload || typeof payload !== "object" || !Array.isArray(payload.currencies)) {
      return emptyResult("unavailable", "La source Afhub a renvoyé une réponse inattendue.");
    }
    const transactionsRaw =
      payload.transactions && typeof payload.transactions === "object" && !Array.isArray(payload.transactions)
        ? (payload.transactions as Record<string, unknown>)
        : {};
    const items = Array.isArray(transactionsRaw.items)
      ? transactionsRaw.items.map(normalizeTransaction).filter((item): item is AfhubFinanceTransaction => item !== null)
      : [];
    const periodRaw =
      payload.period && typeof payload.period === "object" && !Array.isArray(payload.period)
        ? (payload.period as Record<string, unknown>)
        : {};
    return {
      state: "visible",
      message: "Finances Afhub lues depuis le serveur Afhub, en lecture seule.",
      generatedAt: text(payload.generatedAt, 80) || null,
      environment: text(payload.environment, 20) === "production" ? "production" : null,
      period: {
        from: text(periodRaw.from, 80) || null,
        to: text(periodRaw.to, 80) || null,
      },
      currency: text(payload.currency, 20).toUpperCase() || null,
      currencies: payload.currencies
        .map(normalizeCurrencySummary)
        .filter((item): item is AfhubFinanceCurrencySummary => item !== null),
      creators: Array.isArray(payload.creators)
        ? payload.creators.map(normalizeBeneficiary).filter((item): item is AfhubFinanceBeneficiary => item !== null)
        : [],
      affiliates: Array.isArray(payload.affiliates)
        ? payload.affiliates.map(normalizeBeneficiary).filter((item): item is AfhubFinanceBeneficiary => item !== null)
        : [],
      transactions: {
        items,
        page: typeof transactionsRaw.page === "number" ? transactionsRaw.page : page,
        pageSize: typeof transactionsRaw.pageSize === "number" ? transactionsRaw.pageSize : pageSize,
        total:
          typeof transactionsRaw.total === "number" && Number.isFinite(transactionsRaw.total)
            ? transactionsRaw.total
            : null,
        hasMore: transactionsRaw.hasMore === true,
      },
      checkedAt: new Date().toISOString(),
    };
  } catch {
    return emptyResult("unavailable", "Impossible de lire Afhub pour le moment (connexion, délai ou réponse invalide).");
  }
}
