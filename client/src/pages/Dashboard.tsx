import { Link } from "wouter";
import { ArrowRight, Database } from "lucide-react";
import MansaShell from "@/components/MansaShell";
import { useAfhubSnapshot } from "@/hooks/useAfhubSnapshot";
import {
  NoSnapshot,
  ResourceBadge,
  ResourceEmpty,
} from "@/components/afhub/AfhubStatus";
import { AfhubRowsTable } from "@/components/afhub/AfhubResourcePage";
import { resourceLabels, visibleMetric } from "@/lib/afhub";
import { AFHUB_TABLES, type AfhubResource } from "../../../shared/afhub";

function Preview({ resource }: { resource: AfhubResource }) {
  const path = resource.table === "offers" ? "/offers" : "/communities";
  return (
    <section className="min-w-0 rounded-2xl bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight">
            {resourceLabels[resource.table]}
          </h2>
          <p className="mt-1 text-xs text-[#637083]">
            Aperçu des premières lignes reçues · aucun classement déduit
          </p>
        </div>
        <Link
          href={path}
          className="flex items-center gap-2 rounded-lg px-2 py-1 text-sm font-semibold text-[#17683d] hover:underline"
        >
          Tout consulter <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
      {resource.rows.length ? (
        <AfhubRowsTable
          rows={resource.rows.slice(0, 3)}
          table={resource.table}
        />
      ) : (
        <ResourceEmpty resource={resource} />
      )}
      {resource.truncated && (
        <p className="mt-3 text-xs text-[#875814]">
          La consultation serveur est limitée ; cet aperçu n’est pas exhaustif.
        </p>
      )}
    </section>
  );
}

export default function Dashboard() {
  const query = useAfhubSnapshot();
  return (
    <MansaShell
      title="Dashboard de consultation"
      description="Une vue des données Afhub effectivement reçues. Les compteurs indiquent des lignes visibles, pas l’activité totale de la plateforme."
      query={query}
    >
      {query.data ? (
        <>
          <section
            aria-label="Compteurs de lignes visibles"
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5"
          >
            {AFHUB_TABLES.map((table, index) => {
              const resource = query.data.resources[table];
              return (
                <article
                  key={table}
                  className={`rounded-2xl p-5 shadow-sm ${index === 0 ? "bg-[#242729] text-white" : "bg-white"}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2
                      className={`text-sm font-medium ${index === 0 ? "text-white/80" : "text-[#637083]"}`}
                    >
                      {resourceLabels[table]}
                    </h2>
                    <Database className="size-4 shrink-0" aria-hidden="true" />
                  </div>
                  <p className="mt-5 text-3xl font-bold tracking-tight">
                    {visibleMetric(resource)}
                  </p>
                  <p
                    className={`mb-3 mt-1 text-xs ${index === 0 ? "text-white/80" : "text-[#637083]"}`}
                  >
                    ligne(s) reçue(s) visible(s)
                  </p>
                  <ResourceBadge resource={resource} />
                </article>
              );
            })}
          </section>
          <div className="grid gap-5 2xl:grid-cols-2">
            <Preview resource={query.data.resources.offers} />
            <Preview resource={query.data.resources.communities} />
          </div>
          <section className="rounded-2xl bg-white p-5 shadow-sm">
            <h2 className="text-lg font-bold tracking-tight">
              Périmètre de cet aperçu
            </h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-[#637083]">
              Aucune tendance, aucun revenu agrégé, aucun ticket et aucun
              événement d’audit n’est déduit de ces lignes. Les profils,
              paiements et messages privés peuvent être vides ou restreints avec
              l’accès public.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link
                href="/businesses"
                className="rounded-xl bg-[#f1f5f3] px-4 py-2.5 text-sm font-semibold text-[#17683d]"
              >
                Entreprises référencées
              </Link>
              <Link
                href="/settings"
                className="rounded-xl bg-[#f1f3f5] px-4 py-2.5 text-sm font-semibold text-[#465568]"
              >
                Connexion et identités
              </Link>
            </div>
          </section>
        </>
      ) : (
        <NoSnapshot query={query} />
      )}
    </MansaShell>
  );
}
