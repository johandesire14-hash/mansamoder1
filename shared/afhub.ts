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
