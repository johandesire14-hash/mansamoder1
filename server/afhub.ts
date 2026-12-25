import {
  AFHUB_ORIGIN,
  AFHUB_TABLES,
  type AfhubRow,
  type AfhubResource,
  type AfhubSnapshot,
  type AfhubTable,
} from "../shared/afhub";

const MAX_ROWS = 200;
const MAX_RESPONSE_BYTES = 4 * 1024 * 1024;

type ReaderOptions = {
  publicKey?: string;
  fetcher?: typeof fetch;
};

type RecordValue = Record<string, unknown>;

function text(row: RecordValue, keys: string[], max = 600): string | null {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === "string" && value.trim()) return value.trim().slice(0, max);
  }
  return null;
}

function amount(row: RecordValue): number | null {
  for (const key of ["price_amount", "amount", "total_amount"]) {
    const value = row[key];
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value.trim())) {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return null;
}

function normalizeRow(row: unknown): AfhubRow | null {
  if (!row || typeof row !== "object" || Array.isArray(row)) return null;
  const record = row as RecordValue;
  const id = typeof record.id === "number" ? String(record.id) : text(record, ["id"], 128);
  if (!id) return null;
  // Only display fields leave the server. Never return arbitrary metadata,
  // provider secrets, documents, authentication identifiers or settings.
  return {
    id,
    name: text(record, ["name", "title", "display_name", "full_name", "username"], 200),
    description: text(record, ["description", "content", "body", "message"]),
    status: text(record, ["status"], 80),
    createdAt: text(record, ["created_at"], 80),
    updatedAt: text(record, ["updated_at"], 80),
    companyId: text(record, ["company_id"], 128),
    companyName: text(record, ["company_name"], 200),
    amount: amount(record),
    currency: text(record, ["currency"], 20),
    pricingType: text(record, ["pricing_type"], 80),
    billingCycle: text(record, ["billing_cycle"], 80),
    reference: text(record, ["reference", "transaction_reference", "invoice_number"], 128),
  };
}

function isPublicKey(key: string): boolean {
  if (key.startsWith("sb_publishable_")) return true;
  // Legacy anon JWTs are supported, service_role JWTs are never accepted.
  try {
    const parts = key.split(".");
    if (parts.length !== 3) return false;
    const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    return claims?.role === "anon";
  } catch {
    return false;
  }
}

function emptyResource(
  table: AfhubTable,
  state: AfhubResource["state"],
  message: string,
): AfhubResource {
  return { table, state, message, rows: [], visibleCount: null, truncated: false };
}

async function readTable(table: AfhubTable, options: ReaderOptions): Promise<AfhubResource> {
  const key = options.publicKey ?? process.env.SUPABASE_PUBLISHABLE_KEY ?? "";
  if (!key) return emptyResource(table, "not_configured", "La clé publique Afhub n’est pas disponible dans cet environnement.");
  if (!isPublicKey(key)) {
    return emptyResource(table, "not_configured", "Seule une clé publique Supabase est autorisée pour ce branchement.");
  }
  const url = new URL(`/rest/v1/${table}`, AFHUB_ORIGIN);
  url.searchParams.set("select", "*");
  url.searchParams.set("limit", String(MAX_ROWS));
  try {
    const response = await (options.fetcher ?? fetch)(url, {
      method: "GET",
      headers: { apikey: key, Authorization: `Bearer ${key}`, Prefer: "count=exact" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) {
      const message = response.status === 401 || response.status === 403
        ? "Supabase refuse cette lecture avec la clé publique. Aucun accès privilégié n’est utilisé."
        : response.status === 404
          ? "Cette table n’est pas accessible dans le schéma exposé par Supabase."
          : "La source Afhub est momentanément indisponible. Réessayez avec Actualiser.";
      return emptyResource(table, "unavailable", message);
    }
    // A size ceiling bounds ingestion even if a remote table ignores the row cap.
    if (Number(response.headers.get("content-length") ?? "0") > MAX_RESPONSE_BYTES) {
      return emptyResource(table, "unavailable", "La réponse Afhub dépasse la limite de lecture de cet écran.");
    }
    const raw = await response.text();
    if (Buffer.byteLength(raw, "utf8") > MAX_RESPONSE_BYTES) {
      return emptyResource(table, "unavailable", "La réponse Afhub dépasse la limite de lecture de cet écran.");
    }
    const payload: unknown = JSON.parse(raw);
    if (!Array.isArray(payload)) return emptyResource(table, "unavailable", "La source Afhub a renvoyé une réponse inattendue.");
    const rows = payload.slice(0, MAX_ROWS).map(normalizeRow).filter((row): row is AfhubRow => row !== null);
    const countText = response.headers.get("content-range")?.split("/").at(-1) ?? "";
    const count = /^\d+$/.test(countText) ? Number(countText) : null;
    const visibleCount = count !== null && Number.isSafeInteger(count) ? count : null;
    const truncated = payload.length > MAX_ROWS || (visibleCount !== null ? visibleCount > rows.length : rows.length === MAX_ROWS);
    if (payload.length && !rows.length) {
      return emptyResource(table, "unavailable", "Les lignes reçues ne contiennent pas d’identifiant exploitable.");
    }
    return {
      table,
      state: rows.length ? "visible" : "empty_or_restricted",
      rows,
      visibleCount,
      truncated,
      message: rows.length
        ? "Données Afhub accessibles avec la clé publique, en lecture seule. Les règles Supabase peuvent limiter leur couverture."
        : "Aucune ligne visible avec la clé publique. La table peut être vide ou son contenu masqué par les règles d’accès ; cela ne prouve pas l’absence de données.",
    };
  } catch {
    // Do not forward remote bodies, request headers, tokens or exception dumps.
    return emptyResource(table, "unavailable", "Impossible de lire Afhub pour le moment (connexion, délai ou réponse invalide).");
  }
}

export async function readAfhubSnapshot(options: ReaderOptions = {}): Promise<AfhubSnapshot> {
  const entries = await Promise.all(AFHUB_TABLES.map(async table => [table, await readTable(table, options)] as const));
  return {
    source: AFHUB_ORIGIN,
    mode: "read_only_public",
    checkedAt: new Date().toISOString(),
    resources: Object.fromEntries(entries) as AfhubSnapshot["resources"],
  };
}
