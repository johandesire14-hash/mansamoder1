import { useState } from "react";
import { Link } from "wouter";
import { Building2, Search } from "lucide-react";
import MansaShell from "@/components/MansaShell";
import { useAfhubSnapshot } from "@/hooks/useAfhubSnapshot";
import {
  NoSnapshot,
  ResourceCoverage,
  ResourceEmpty,
} from "@/components/afhub/AfhubStatus";
import { AfhubRowsTable } from "@/components/afhub/AfhubResourcePage";
import {
  businessLabel,
  groupVisibleBusinesses,
  matchesAfhubSearch,
} from "@/lib/afhub";

export default function Businesses() {
  const query = useAfhubSnapshot();
  const [search, setSearch] = useState("");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const resource = query.data?.resources.offers;
  const groups = groupVisibleBusinesses(resource?.rows ?? []);
  const normalizedSearch = search.trim().toLocaleLowerCase("fr");
  const filtered = groups.filter(
    group =>
      !normalizedSearch ||
      `${group.names.join(" ")} ${group.companyId || ""}`
        .toLocaleLowerCase("fr")
        .includes(normalizedSearch) ||
      group.offers.some(offer => matchesAfhubSearch(offer, search))
  );
  const selected =
    filtered.find(group => group.key === selectedKey) ?? filtered[0];
  const unreferenced =
    resource?.rows.filter(row => !row.companyId && !row.companyName).length ??
    0;

  return (
    <MansaShell
      title="Entreprises référencées"
      description="Regroupements dérivés uniquement des champs company_id et company_name des offres Afhub visibles. Ce n’est pas un annuaire exhaustif des entreprises Afhub."
      query={query}
    >
      {resource && query.data ? (
        <>
          <ResourceCoverage
            resource={resource}
            checkedAt={query.data.checkedAt}
          />
          <section className="rounded-2xl bg-white p-5 shadow-sm">
            <h2 className="text-lg font-bold tracking-tight">
              Une vue dérivée des offres
            </h2>
            <p className="mt-2 text-sm leading-6 text-[#637083]">
              Les références avec identifiant sont regroupées par identifiant.
              Sans identifiant, seul le nom source est utilisé, sans certitude
              d’unicité. Aucun propriétaire, membre, statut d’entreprise, KYC ou
              GMV n’est inféré.
            </p>
            {resource.rows.length > 0 && (
              <p className="mt-3 text-sm font-medium">
                {groups.length} groupe(s) référencé(s) dans{" "}
                {resource.rows.length} offre(s) reçue(s) · {unreferenced}{" "}
                offre(s) sans référence entreprise.
              </p>
            )}
          </section>
          {resource.rows.length === 0 ? (
            <ResourceEmpty resource={resource} />
          ) : groups.length === 0 ? (
            <div className="rounded-2xl bg-white p-8 text-center text-sm leading-6 text-[#637083]">
              Aucune référence entreprise n’est fournie dans les offres reçues.
              Cela ne signifie pas qu’Afhub ne contient aucune entreprise.
            </div>
          ) : (
            <>
              <section className="rounded-2xl bg-white p-4 shadow-sm">
                <label className="flex items-center gap-3 rounded-xl border border-[#dfe5e9] px-3 py-2.5 focus-within:ring-2 focus-within:ring-[#228353]">
                  <Search
                    className="size-4 text-[#637083]"
                    aria-hidden="true"
                  />
                  <span className="sr-only">
                    Rechercher une référence entreprise ou une offre visible
                  </span>
                  <input
                    type="search"
                    value={search}
                    onChange={event => setSearch(event.target.value)}
                    placeholder="Rechercher une référence ou une offre visible…"
                    className="min-w-0 flex-1 bg-transparent text-sm outline-none"
                  />
                </label>
                <p role="status" className="mt-2 text-xs text-[#637083]">
                  {filtered.length} résultat(s) sur {groups.length} groupe(s)
                  dérivé(s) · recherche sur cet aperçu uniquement.
                </p>
              </section>
              {selected ? (
                <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,0.8fr)_minmax(0,1.5fr)]">
                  <section
                    aria-label="Références entreprise"
                    className="rounded-2xl bg-white p-4 shadow-sm"
                  >
                    <ul className="space-y-2">
                      {filtered.map(group => (
                        <li key={group.key}>
                          <button
                            type="button"
                            onClick={() => setSelectedKey(group.key)}
                            aria-pressed={selected.key === group.key}
                            className={`flex w-full items-start gap-3 rounded-xl border p-4 text-left transition ${selected.key === group.key ? "border-[#b8dec8] bg-[#edf7f1]" : "border-[#e5e9ed] hover:bg-[#f7f9fa]"}`}
                          >
                            <Building2
                              className="mt-0.5 size-5 shrink-0 text-[#228353]"
                              aria-hidden="true"
                            />
                            <span className="min-w-0">
                              <span className="block break-words text-sm font-semibold">
                                {businessLabel(group)}
                              </span>
                              <span className="mt-1 block break-all text-xs text-[#637083]">
                                {group.companyId ||
                                  "Identifiant entreprise non fourni"}
                              </span>
                              <span className="mt-2 block text-xs text-[#637083]">
                                {group.offers.length} offre(s) visible(s)
                                associée(s)
                              </span>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                  <section
                    aria-label="Offres de la référence sélectionnée"
                    className="min-w-0 rounded-2xl bg-white p-5 shadow-sm"
                  >
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#637083]">
                      Référence sélectionnée
                    </p>
                    <h2 className="mt-2 break-words text-xl font-bold">
                      {businessLabel(selected)}
                    </h2>
                    <p className="mb-5 mt-2 break-all text-sm text-[#637083]">
                      company_id : {selected.companyId || "non fourni"} ·
                      uniquement les offres reçues associées.
                    </p>
                    <AfhubRowsTable table="offers" rows={selected.offers} />
                    <Link
                      href="/offers"
                      className="mt-4 inline-block rounded-xl bg-[#f1f5f3] px-4 py-2.5 text-sm font-semibold text-[#17683d]"
                    >
                      Consulter les détails des offres
                    </Link>
                  </section>
                </div>
              ) : (
                <div
                  role="status"
                  className="rounded-2xl bg-white p-8 text-center text-sm text-[#637083]"
                >
                  Aucune référence trouvée dans les offres reçues pour cette
                  recherche.
                </div>
              )}
            </>
          )}
        </>
      ) : (
        <NoSnapshot query={query} />
      )}
    </MansaShell>
  );
}
