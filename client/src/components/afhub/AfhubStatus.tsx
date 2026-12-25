import { AlertCircle, Database, Info, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AfhubResource } from "../../../../shared/afhub";
import type { AfhubSnapshotQuery } from "@/hooks/useAfhubSnapshot";
import { formatAfhubDate, stateLabels } from "@/lib/afhub";

export function SnapshotStatus({ query }: { query: AfhubSnapshotQuery }) {
  return (
    <section
      aria-label="État de consultation Afhub"
      className="mt-4 rounded-2xl border border-[#dfe5e9] bg-white p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <Database
            className="mt-0.5 size-5 shrink-0 text-[#228353]"
            aria-hidden="true"
          />
          <div>
            <p className="text-sm font-semibold">
              Source Afhub · accès public en lecture seule
            </p>
            {query.data ? (
              <p className="mt-1 text-xs leading-5 text-[#637083]">
                Dernière consultation reçue :{" "}
                <time dateTime={query.data.checkedAt}>
                  {formatAfhubDate(query.data.checkedAt, true)}
                </time>
              </p>
            ) : (
              <p className="mt-1 text-xs text-[#637083]">
                Aucune consultation reçue pour le moment.
              </p>
            )}
          </div>
        </div>
        <Button
          variant="outline"
          className="rounded-xl"
          onClick={() => void query.refetch()}
          disabled={query.isFetching}
        >
          <RefreshCw
            className={`size-4 ${query.isFetching ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          {query.isFetching ? "Consultation…" : "Rafraîchir"}
        </Button>
      </div>
      {query.isFetching && (
        <p
          role="status"
          className="mt-3 flex items-center gap-2 text-sm text-[#637083]"
        >
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          {query.data
            ? "Actualisation en cours ; les dernières données reçues restent affichées."
            : "Chargement des ressources Afhub…"}
        </p>
      )}
      {query.isError && (
        <div
          role="alert"
          className="mt-3 flex items-start gap-2 rounded-xl bg-[#fff2ef] p-3 text-sm leading-6 text-[#9d382b]"
        >
          <AlertCircle className="mt-1 size-4 shrink-0" aria-hidden="true" />
          <p>
            La consultation Afhub a échoué. Vérifiez que votre session Mansa
            dispose toujours de l’accès administrateur, puis réessayez.
            {query.data
              ? " Les données affichées proviennent de la dernière consultation réussie, pas de cette tentative."
              : " Aucune donnée ne peut être confirmée."}
          </p>
        </div>
      )}
      <p className="mt-3 text-xs leading-5 text-[#637083]">
        Les comptes concernent uniquement les lignes reçues. Zéro ligne visible
        ne signifie ni zéro ligne en base, ni qu’une politique RLS particulière
        est prouvée.
      </p>
    </section>
  );
}

export function ResourceBadge({ resource }: { resource: AfhubResource }) {
  const color =
    resource.state === "visible"
      ? "bg-[#e9f7ee] text-[#17683d]"
      : resource.state === "empty_or_restricted"
        ? "bg-[#fff6e7] text-[#875814]"
        : "bg-[#f0f2f4] text-[#536174]";
  return (
    <span
      className={`inline-flex rounded-full px-3 py-1.5 text-xs font-semibold ${color}`}
    >
      {stateLabels[resource.state]}
    </span>
  );
}

export function ResourceCoverage({
  resource,
  checkedAt,
}: {
  resource: AfhubResource;
  checkedAt: string;
}) {
  return (
    <section
      aria-label={`Couverture de ${resource.table}`}
      className="rounded-2xl bg-white p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-center gap-3">
        <ResourceBadge resource={resource} />
        <code className="text-xs text-[#637083]">Afhub / {resource.table}</code>
      </div>
      <p className="mt-3 text-sm leading-6 text-[#465568]">
        {resource.message}
      </p>
      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-xs text-[#637083]">
            Lignes reçues dans cet aperçu
          </dt>
          <dd className="mt-1 font-semibold">
            {resource.state === "unavailable" ||
            resource.state === "not_configured"
              ? "Non disponible"
              : resource.rows.length}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-[#637083]">Compte visible communiqué</dt>
          <dd className="mt-1 font-semibold">
            {resource.visibleCount === null
              ? "Non communiqué"
              : resource.visibleCount}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-[#637083]">Consultation</dt>
          <dd className="mt-1">
            <time dateTime={checkedAt}>{formatAfhubDate(checkedAt, true)}</time>
          </dd>
        </div>
      </dl>
      <p
        className={`mt-4 flex items-start gap-2 rounded-xl p-3 text-xs leading-5 ${resource.truncated ? "bg-[#fff6e7] text-[#875814]" : "bg-[#f5f7f8] text-[#637083]"}`}
      >
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        {resource.truncated
          ? "Aperçu limité : d’autres lignes accessibles peuvent exister. La recherche porte uniquement sur les lignes reçues."
          : "La visibilité dépend de l’accès public. Cet aperçu ne prouve pas l’exhaustivité de la table ni ses règles d’accès."}
      </p>
    </section>
  );
}

export function ResourceEmpty({ resource }: { resource: AfhubResource }) {
  const empty =
    resource.state === "empty_or_restricted" || resource.state === "visible";
  const title = empty
    ? "Aucune ligne visible avec cet accès"
    : resource.state === "not_configured"
      ? "Connexion non configurée"
      : "Ressource indisponible";
  return (
    <div className="rounded-2xl border border-dashed border-[#d4dce3] bg-white p-8 text-center">
      <Database className="mx-auto size-8 text-[#8995a4]" aria-hidden="true" />
      <h2 className="mt-4 text-lg font-semibold">{title}</h2>
      <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-[#637083]">
        {empty
          ? "La table peut être vide ou son accès restreint. Aucune conclusion sur le nombre total de lignes ou une politique RLS particulière ne peut être tirée."
          : resource.message}
      </p>
    </div>
  );
}

export function NoSnapshot({ query }: { query: AfhubSnapshotQuery }) {
  return (
    <div
      role="status"
      className="rounded-2xl bg-white p-8 text-center text-sm leading-6 text-[#637083]"
    >
      {query.isFetching
        ? "Les données apparaîtront après réception de la consultation."
        : "Aucune donnée Afhub confirmée à afficher. Utilisez Rafraîchir pour relancer la consultation."}
    </div>
  );
}
