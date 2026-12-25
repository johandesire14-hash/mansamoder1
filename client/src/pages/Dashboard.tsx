import { Link } from "wouter";
import { ArrowRight, Database } from "lucide-react";
import MansaShell from "@/components/MansaShell";
import { useAfhubSnapshot } from "@/hooks/useAfhubSnapshot";
import {
  NoSnapshot,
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
    </section>
  );
}

export default function Dashboard() {
  const query = useAfhubSnapshot();
  return (
    <MansaShell
      title="Tableau de bord"
      description="Vue d’ensemble des données Afhub."
      query={query}
    >
      {query.data ? (
        <>
          <section
            aria-label="Résumé Afhub"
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
                  <p className={`mt-1 text-xs ${index === 0 ? "text-white/80" : "text-[#637083]"}`}>
                    visible(s)
                  </p>
                </article>
              );
            })}
          </section>
          <div className="grid gap-5 2xl:grid-cols-2">
            <Preview resource={query.data.resources.offers} />
            <Preview resource={query.data.resources.communities} />
          </div>
        </>
      ) : (
        <NoSnapshot query={query} />
      )}
    </MansaShell>
  );
}
