import { AlertCircle, Database, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AfhubResource } from "../../../../shared/afhub";
import type { AfhubSnapshotQuery } from "@/hooks/useAfhubSnapshot";
import { formatAfhubDate, stateLabels } from "@/lib/afhub";

export function SnapshotStatus({ query }: { query: AfhubSnapshotQuery }) {
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <p className="flex items-center gap-2 text-sm text-[#637083]" role="status">
        <Database className="size-4 text-[#228353]" aria-hidden="true" />
        {query.isFetching ? (
          <>
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            Mise à jour…
          </>
        ) : query.data ? (
          <>
            Mis à jour{" "}
            <time dateTime={query.data.checkedAt}>
              {formatAfhubDate(query.data.checkedAt, true)}
            </time>
          </>
        ) : (
          "Données Afhub"
        )}
      </p>
      <Button
        variant="outline"
        size="sm"
        className="rounded-xl"
        onClick={() => void query.refetch()}
        disabled={query.isFetching}
      >
        <RefreshCw
          className={`size-4 ${query.isFetching ? "animate-spin" : ""}`}
          aria-hidden="true"
        />
        Actualiser
      </Button>
      {query.isError && (
        <div
          role="alert"
          className="flex w-full items-start gap-2 rounded-xl bg-[#fff2ef] p-3 text-sm leading-6 text-[#9d382b]"
        >
          <AlertCircle className="mt-1 size-4 shrink-0" aria-hidden="true" />
          <p>
            La mise à jour a échoué. Vérifiez votre accès administrateur, puis
            réessayez.
          </p>
        </div>
      )}
    </div>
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
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-[#637083]">
      <ResourceBadge resource={resource} />
      <span>
        {resource.state === "unavailable" ||
        resource.state === "not_configured"
          ? "Données indisponibles"
          : `${resource.rows.length} élément(s) affiché(s)`}
      </span>
      <time dateTime={checkedAt} className="text-xs">
        {formatAfhubDate(checkedAt, true)}
      </time>
    </div>
  );
}

export function ResourceEmpty({ resource }: { resource: AfhubResource }) {
  const empty =
    resource.state === "empty_or_restricted" || resource.state === "visible";
  const title = empty
    ? "Aucun élément à afficher"
    : resource.state === "not_configured"
      ? "Connexion non configurée"
      : "Ressource indisponible";
  return (
    <div className="rounded-2xl border border-dashed border-[#d4dce3] bg-white p-8 text-center">
      <Database className="mx-auto size-8 text-[#8995a4]" aria-hidden="true" />
      <h2 className="mt-4 text-lg font-semibold">{title}</h2>
      <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-[#637083]">
        {empty
          ? "Aucune donnée n’est actuellement visible ici."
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
        ? "Chargement…"
        : "Aucune donnée à afficher. Utilisez Actualiser pour réessayer."}
    </div>
  );
}
