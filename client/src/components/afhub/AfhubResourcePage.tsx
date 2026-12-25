import { useState } from "react";
import { Search, X } from "lucide-react";
import MansaShell from "@/components/MansaShell";
import { useAfhubSnapshot } from "@/hooks/useAfhubSnapshot";
import { NoSnapshot, ResourceCoverage, ResourceEmpty } from "./AfhubStatus";
import {
  formatAfhubAmount,
  formatAfhubDate,
  matchesAfhubSearch,
  rowLabel,
} from "@/lib/afhub";
import type { AfhubRow, AfhubTable } from "../../../../shared/afhub";

export const resourcePages: Record<
  AfhubTable,
  {
    title: string;
    description: string;
    nameHeading: string;
    detailHeading: string;
  }
> = {
  offers: {
    title: "Offres",
    description:
      "Consultez les offres Afhub visibles, leurs prix et leurs entreprises référencées. Aucun contenu ne peut être modifié ici.",
    nameHeading: "Offre",
    detailHeading: "Détail de l’offre",
  },
  communities: {
    title: "Communautés",
    description:
      "Explorez les communautés Afhub accessibles avec la connexion publique. Aucun nombre de membres n’est déduit de cet aperçu.",
    nameHeading: "Communauté",
    detailHeading: "Détail de la communauté",
  },
  profiles: {
    title: "Utilisateurs · profils Afhub",
    description:
      "Uniquement les profils clients Afhub visibles. Ces profils ne sont pas les comptes opérateurs Mansa ; aucun rôle, e-mail ou état KYC n’est déduit.",
    nameHeading: "Profil client",
    detailHeading: "Détail du profil Afhub",
  },
  payments: {
    title: "Paiements",
    description:
      "Uniquement les paiements Afhub visibles. Aucun revenu global ni total financier multidevise n’est calculé.",
    nameHeading: "Paiement / référence",
    detailHeading: "Détail du paiement",
  },
  private_messages: {
    title: "Messages privés Afhub",
    description:
      "Consultation des messages privés accessibles avec cet accès. Il ne s’agit pas de tickets de support ; aucune réponse ni résolution n’est possible.",
    nameHeading: "Message privé",
    detailHeading: "Détail du message privé",
  },
};

export function AfhubRowDetails({
  row,
  table,
}: {
  row: AfhubRow;
  table: AfhubTable;
}) {
  const fields: [string, string | null][] = [
    ["Identifiant", row.id],
    ["Nom / titre", row.name],
    ["Statut source", row.status],
    ["Date de création", formatAfhubDate(row.createdAt, true)],
    ["Date de mise à jour", formatAfhubDate(row.updatedAt, true)],
  ];
  if (table === "offers")
    fields.push(
      ["Entreprise référencée", row.companyName],
      ["Identifiant entreprise", row.companyId],
      ["Prix", formatAfhubAmount(row)],
      ["Devise", row.currency],
      ["Type de tarification", row.pricingType],
      ["Cycle de facturation", row.billingCycle]
    );
  if (table === "communities") fields.push(["Devise", row.currency]);
  if (table === "payments")
    fields.push(
      ["Montant", formatAfhubAmount(row)],
      ["Devise", row.currency],
      ["Référence", row.reference],
      ["Entreprise référencée", row.companyName],
      ["Identifiant entreprise", row.companyId]
    );
  if ((table === "profiles" || table === "private_messages") && row.reference)
    fields.push(["Référence source", row.reference]);
  return (
    <aside
      aria-label={resourcePages[table].detailHeading}
      className="rounded-2xl bg-white p-5 shadow-sm sm:p-6"
    >
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#637083]">
        {resourcePages[table].detailHeading}
      </p>
      <h2 className="mt-3 break-words text-xl font-bold tracking-tight">
        {rowLabel(row)}
      </h2>
      <p className="mt-2 text-xs text-[#17683d]">
        Données source · consultation uniquement
      </p>
      <dl className="mt-5 space-y-4">
        {fields.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-[#637083]">{label}</dt>
            <dd className="mt-1 break-words text-sm font-medium">
              {value || "Non fourni"}
            </dd>
          </div>
        ))}
      </dl>
      <div className="mt-5 border-t border-[#e5e9ed] pt-4">
        <h3 className="text-xs text-[#637083]">Description / contenu fourni</h3>
        <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-[#465568]">
          {row.description || "Aucune description fournie par la source."}
        </p>
      </div>
      <p className="mt-5 rounded-xl bg-[#f5f7f8] p-3 text-xs leading-5 text-[#637083]">
        Un champ non fourni reste inconnu. Les statuts sont reproduits tels que
        reçus ; aucune permission ou vérification n’en est déduite.
      </p>
    </aside>
  );
}

export function AfhubRowsTable({
  rows,
  table,
  selectedId,
  onSelect,
}: {
  rows: AfhubRow[];
  table: AfhubTable;
  selectedId?: string;
  onSelect?: (id: string) => void;
}) {
  const withAmount = table === "offers" || table === "payments";
  return (
    <div className="overflow-x-auto rounded-xl border border-[#e5e9ed]">
      <table className="w-full min-w-[620px] text-left text-sm">
        <caption className="sr-only">
          {resourcePages[table].title} : lignes visibles reçues de la source
          Afhub
        </caption>
        <thead className="bg-[#f5f7f8] text-xs text-[#637083]">
          <tr>
            <th scope="col" className="px-4 py-3 font-medium">
              {resourcePages[table].nameHeading}
            </th>
            {table === "offers" && (
              <th scope="col" className="px-4 py-3 font-medium">
                Entreprise
              </th>
            )}
            <th scope="col" className="px-4 py-3 font-medium">
              Statut source
            </th>
            {withAmount && (
              <th scope="col" className="px-4 py-3 font-medium">
                {table === "offers" ? "Prix" : "Montant"}
              </th>
            )}
            {table === "communities" && (
              <th scope="col" className="px-4 py-3 font-medium">
                Devise
              </th>
            )}
            <th scope="col" className="px-4 py-3 font-medium">
              Création
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#edf0f2]">
          {rows.map(row => (
            <tr
              key={row.id}
              className={selectedId === row.id ? "bg-[#edf7f1]" : "bg-white"}
            >
              <th scope="row" className="max-w-[260px] px-4 py-4 font-medium">
                {onSelect ? (
                  <button
                    type="button"
                    onClick={() => onSelect(row.id)}
                    aria-pressed={selectedId === row.id}
                    aria-label={`Consulter ${rowLabel(row)}`}
                    className="block w-full break-words rounded-md text-left font-semibold text-[#17683d] hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#228353]"
                  >
                    {rowLabel(row)}
                  </button>
                ) : (
                  <span className="break-words font-semibold">
                    {rowLabel(row)}
                  </span>
                )}
                <span className="mt-1 block break-all text-[11px] font-normal text-[#637083]">
                  {row.id}
                </span>
              </th>
              {table === "offers" && (
                <td className="max-w-[180px] break-words px-4 py-4 text-[#465568]">
                  {row.companyName || row.companyId || "Non fournie"}
                </td>
              )}
              <td className="px-4 py-4">
                <span className="inline-block rounded-full bg-[#f0f2f4] px-2.5 py-1 text-xs text-[#536174]">
                  {row.status || "Non fourni"}
                </span>
              </td>
              {withAmount && (
                <td className="whitespace-nowrap px-4 py-4 text-[#465568]">
                  {formatAfhubAmount(row)}
                </td>
              )}
              {table === "communities" && (
                <td className="px-4 py-4 text-[#465568]">
                  {row.currency || "Non fournie"}
                </td>
              )}
              <td className="whitespace-nowrap px-4 py-4 text-[#465568]">
                {formatAfhubDate(row.createdAt)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function AfhubResourcePage({ table }: { table: AfhubTable }) {
  const query = useAfhubSnapshot();
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const resource = query.data?.resources[table];
  const rows =
    resource?.rows.filter(row => matchesAfhubSearch(row, search)) ?? [];
  const selected = rows.find(row => row.id === selectedId) ?? rows[0];
  const page = resourcePages[table];

  return (
    <MansaShell title={page.title} description={page.description} query={query}>
      {resource && query.data ? (
        <>
          <ResourceCoverage
            resource={resource}
            checkedAt={query.data.checkedAt}
          />
          {resource.rows.length > 0 ? (
            <>
              <section
                aria-label="Rechercher dans les lignes reçues"
                className="rounded-2xl bg-white p-4 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="flex min-w-0 flex-1 items-center gap-3 rounded-xl border border-[#dfe5e9] px-3 py-2.5 focus-within:ring-2 focus-within:ring-[#228353]">
                    <Search
                      className="size-4 shrink-0 text-[#637083]"
                      aria-hidden="true"
                    />
                    <span className="sr-only">
                      Rechercher dans {page.title.toLocaleLowerCase("fr")}
                    </span>
                    <input
                      type="search"
                      value={search}
                      onChange={event => setSearch(event.target.value)}
                      placeholder="Rechercher dans les lignes visibles…"
                      className="min-w-0 w-full bg-transparent text-sm outline-none"
                    />
                    {search && (
                      <button
                        type="button"
                        onClick={() => setSearch("")}
                        aria-label="Effacer la recherche"
                        className="rounded-md p-1 text-[#637083]"
                      >
                        <X className="size-4" />
                      </button>
                    )}
                  </label>
                  <p role="status" className="text-xs text-[#637083]">
                    {rows.length} résultat(s) sur {resource.rows.length}{" "}
                    ligne(s) reçue(s)
                  </p>
                </div>
                <p className="mt-2 text-xs leading-5 text-[#637083]">
                  Recherche locale sur cet aperçu uniquement. Sélectionnez un
                  nom pour lire les champs disponibles.
                </p>
              </section>
              {rows.length ? (
                <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(280px,0.9fr)]">
                  <section className="min-w-0 rounded-2xl bg-white p-3 shadow-sm sm:p-5">
                    <AfhubRowsTable
                      table={table}
                      rows={rows}
                      selectedId={selected?.id}
                      onSelect={setSelectedId}
                    />
                  </section>
                  {selected && <AfhubRowDetails row={selected} table={table} />}
                </div>
              ) : (
                <div
                  role="status"
                  className="rounded-2xl bg-white p-8 text-center text-sm text-[#637083]"
                >
                  Aucun résultat dans les lignes reçues pour cette recherche.
                  Cela ne concerne pas la totalité de la base.
                </div>
              )}
            </>
          ) : (
            <ResourceEmpty resource={resource} />
          )}
        </>
      ) : (
        <NoSnapshot query={query} />
      )}
    </MansaShell>
  );
}
