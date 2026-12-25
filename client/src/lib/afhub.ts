import type {
  AfhubPayment,
  AfhubResource,
  AfhubRow,
  AfhubState,
} from "../../../shared/afhub";

export const resourceLabels = {
  offers: "Offres",
  communities: "Communautés",
  profiles: "Profils clients",
  payments: "Paiements",
  private_messages: "Messages privés",
} as const;

export const stateLabels: Record<AfhubState, string> = {
  visible: "Lignes visibles",
  empty_or_restricted: "Vide ou accès restreint",
  unavailable: "Source indisponible",
  not_configured: "Connexion non configurée",
};

export function formatAfhubDate(
  value: string | null | undefined,
  withTime = false
) {
  if (!value) return "Non fournie";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...(withTime
      ? ({ hour: "2-digit", minute: "2-digit", timeZoneName: "short" } as const)
      : {}),
  }).format(date);
}

export function formatAfhubAmount(row: AfhubRow | AfhubPayment) {
  if (row.amount === null) return "Non fourni";
  const amount = new Intl.NumberFormat("fr-FR", {
    maximumFractionDigits: 6,
  }).format(row.amount);
  return `${amount} ${row.currency || "(devise non fournie)"}`;
}

export function rowLabel(row: AfhubRow) {
  return row.name || row.reference || row.id;
}

export function matchesAfhubSearch(row: AfhubRow, search: string) {
  const query = search.trim().toLocaleLowerCase("fr");
  return (
    !query ||
    [
      row.id,
      row.name,
      row.description,
      row.status,
      row.companyId,
      row.companyName,
      row.currency,
      row.pricingType,
      row.billingCycle,
      row.reference,
      row.amount,
    ]
      .filter(value => value !== null)
      .join(" ")
      .toLocaleLowerCase("fr")
      .includes(query)
  );
}

export function visibleMetric(resource: AfhubResource | undefined) {
  if (
    !resource ||
    resource.state === "unavailable" ||
    resource.state === "not_configured"
  )
    return "—";
  return new Intl.NumberFormat("fr-FR").format(resource.rows.length);
}

export type VisibleBusiness = {
  key: string;
  companyId: string | null;
  names: string[];
  offers: AfhubRow[];
};

/** No companies table is queried: groups are only references in visible offers. */
export function groupVisibleBusinesses(rows: AfhubRow[]): VisibleBusiness[] {
  const groups = new Map<string, VisibleBusiness>();
  for (const row of rows) {
    if (!row.companyId && !row.companyName) continue;
    const key = row.companyId
      ? `id:${row.companyId}`
      : `name:${row.companyName}`;
    let group = groups.get(key);
    if (!group) {
      group = { key, companyId: row.companyId, names: [], offers: [] };
      groups.set(key, group);
    }
    if (row.companyName && !group.names.includes(row.companyName))
      group.names.push(row.companyName);
    group.offers.push(row);
  }
  return Array.from(groups.values());
}

export function businessLabel(group: VisibleBusiness) {
  return (
    group.names.join(" / ") || `Entreprise référencée : ${group.companyId}`
  );
}
