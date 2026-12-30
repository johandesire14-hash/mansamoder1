import { useState } from "react";
import { Link } from "wouter";
import { Building2, Search } from "lucide-react";
import MansaShell from "@/components/MansaShell";
import ResponsiveDetailSheet from "@/components/ResponsiveDetailSheet";
import { useAfhubSnapshot } from "@/hooks/useAfhubSnapshot";
import { NoSnapshot, ResourceEmpty } from "@/components/afhub/AfhubStatus";
import { AfhubRowsTable } from "@/components/afhub/AfhubResourcePage";
import {
  businessLabel,
  groupVisibleBusinesses,
  matchesAfhubSearch,
} from "@/lib/afhub";

type BusinessGroup = ReturnType<typeof groupVisibleBusinesses>[number];

function BusinessDetails({ selected }: { selected: BusinessGroup }) {
  return (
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
        Identifiant : {selected.companyId || "non fourni"}
      </p>
      <AfhubRowsTable table="offers" rows={selected.offers} />
      <Link
        href="/offers"
        className="mt-4 inline-block rounded-xl bg-[#f1f5f3] px-4 py-2.5 text-sm font-semibold text-[#17683d]"
      >
        Consulter les détails des offres
      </Link>
    </section>
  );
}

export default function Businesses() {
  const query = useAfhubSnapshot();
  const [search, setSearch] = useState("");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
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

  return (
    <MansaShell
      title="Entreprises référencées"
      description="Entreprises référencées dans les offres Afhub."
      query={query}
    >
      {resource && query.data ? (
        <>
          {resource.rows.length > 0 && (
            <p role="status" className="text-sm text-[#637083]">
              {groups.length} entreprise(s) référencée(s) ·{" "}
              {resource.rows.length} offre(s)
            </p>
          )}
          {resource.rows.length === 0 ? (
            <ResourceEmpty resource={resource} />
          ) : groups.length === 0 ? (
            <div className="rounded-2xl bg-white p-8 text-center text-sm leading-6 text-[#637083]">
              Aucune référence entreprise dans les offres affichées.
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
                    Rechercher une entreprise ou une offre
                  </span>
                  <input
                    type="search"
                    value={search}
                    onChange={event => setSearch(event.target.value)}
                    placeholder="Rechercher une entreprise ou une offre…"
                    className="min-w-0 flex-1 bg-transparent text-sm outline-none"
                  />
                </label>
                <p role="status" className="mt-2 text-xs text-[#637083]">
                  {filtered.length} résultat(s)
                </p>
              </section>
              {selected ? (
                <div className="grid items-start gap-5 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.5fr)]">
                  <section
                    aria-label="Références entreprise"
                    className="rounded-2xl bg-white p-4 shadow-sm"
                  >
                    <ul className="space-y-2">
                      {filtered.map(group => (
                        <li key={group.key}>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedKey(group.key);
                              setDetailOpen(true);
                            }}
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
                                {group.offers.length} offre(s)
                              </span>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                  <div className="hidden md:block">
                    <BusinessDetails selected={selected} />
                  </div>
                  <ResponsiveDetailSheet
                    open={detailOpen}
                    onClose={() => setDetailOpen(false)}
                    ariaLabel="Détail de l’entreprise"
                  >
                    <BusinessDetails selected={selected} />
                  </ResponsiveDetailSheet>
                </div>
              ) : (
                <div
                  role="status"
                  className="rounded-2xl bg-white p-8 text-center text-sm text-[#637083]"
                >
                  Aucune entreprise trouvée pour cette recherche.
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
