export const AFHUB_ORIGIN = "https://frbxlfqaovyrflqzpqsg.supabase.co";
export const AFHUB_TABLES = ["offers", "communities", "profiles", "payments", "private_messages"] as const;
export type AfhubTable = typeof AFHUB_TABLES[number];
export type AfhubState = "visible" | "empty_or_restricted" | "unavailable" | "not_configured";
export type AfhubRow = {
  id: string;
  name: string | null;
  description: string | null;
  status: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  companyId: string | null;
  companyName: string | null;
  amount: number | null;
  currency: string | null;
  pricingType: string | null;
  billingCycle: string | null;
  reference: string | null;
};
export type AfhubResource = {
  table: AfhubTable;
  state: AfhubState;
  rows: AfhubRow[];
  visibleCount: number | null;
  truncated: boolean;
  message: string;
};
export type AfhubSnapshot = {
  source: typeof AFHUB_ORIGIN;
  mode: "read_only_public";
  checkedAt: string;
  resources: Record<AfhubTable, AfhubResource>;
};

// --- Canal utilisateurs Afhub (API interne signée, lecture seule) ---
// Le navigateur Mansa ne parle jamais directement à Afhub. Seul le serveur
// Mansa appelle l'API interne Afhub, avec une signature Ed25519, après avoir
// vérifié le rôle administrateur local de l'opérateur connecté.
export type AfhubClientStatus = "Actif" | "Suspendu";
export type AfhubClientProfile = {
  id: string;
  name: string;
  handle: string;
  email: string;
  joinedAt: string;
  activityDate: string;
  status: AfhubClientStatus;
  role: string;
  company: string;
  location: string;
  verified: boolean;
  avatarUrl: string;
};
export type AfhubClientsPage = {
  state: "visible" | "not_configured" | "unavailable";
  message: string;
  items: AfhubClientProfile[];
  page: number;
  pageSize: number;
  total: number | null;
  hasMore: boolean;
  checkedAt: string;
};

// --- Canal paiements Afhub (API interne signée, lecture seule) ---
// Même modèle que le canal utilisateurs : seul le serveur Mansa appelle
// l'API interne Afhub, avec une signature Ed25519, après vérification du
// rôle administrateur local. Aucune écriture n'existe sur ce canal.
export type AfhubPaymentStatus = "pending" | "success" | "failed";
export type AfhubPayment = {
  id: string;
  clientId: string;
  clientName: string;
  clientEmail: string;
  offerId: string;
  offerName: string;
  companyId: string;
  companyName: string;
  amount: number | null;
  currency: string;
  status: AfhubPaymentStatus | string;
  billingCycle: string;
  provider: string;
  sasPayReference: string;
  createdAt: string;
  updatedAt: string;
  confirmedAt: string | null;
};
export type AfhubPaymentsPage = {
  state: "visible" | "not_configured" | "unavailable";
  message: string;
  items: AfhubPayment[];
  page: number;
  pageSize: number;
  total: number | null;
  hasMore: boolean;
  checkedAt: string;
};
