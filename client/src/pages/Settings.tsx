import { Database, LockKeyhole, UserRound } from "lucide-react";
import MansaShell from "@/components/MansaShell";
import { useAuth } from "@/_core/hooks/useAuth";
import { useAfhubSnapshot } from "@/hooks/useAfhubSnapshot";
import { NoSnapshot, ResourceBadge } from "@/components/afhub/AfhubStatus";
import { resourceLabels } from "@/lib/afhub";
import { AFHUB_ORIGIN, AFHUB_TABLES } from "../../../shared/afhub";

export default function SettingsPage() {
  const query = useAfhubSnapshot();
  const { user } = useAuth();
  return (
    <MansaShell
      title="Paramètres"
      description="Connexion Afhub et session opérateur."
      query={query}
    >
      <div className="grid gap-5 xl:grid-cols-2">
        <section className="rounded-2xl bg-white p-6 shadow-sm">
          <Database className="size-6 text-[#228353]" aria-hidden="true" />
          <h2 className="mt-4 text-lg font-bold">Connexion Afhub</h2>
          <dl className="mt-5 space-y-4 text-sm">
            <div>
              <dt className="text-xs text-[#637083]">Source</dt>
              <dd className="mt-1 break-all font-medium">
                {query.data?.source || AFHUB_ORIGIN}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#637083]">Accès</dt>
              <dd className="mt-1 font-medium">
                Consultation uniquement
                {query.data && (
                  <code className="ml-2 text-xs text-[#637083]">
                    {query.data.mode}
                  </code>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#637083]">État</dt>
              <dd className="mt-1 font-medium">
                {query.isError
                  ? "Dernière mise à jour en échec"
                  : query.isFetching
                    ? "Mise à jour en cours"
                    : query.data
                      ? "Données à jour"
                      : "Aucune donnée reçue"}
              </dd>
            </div>
          </dl>
          <p className="mt-5 rounded-xl bg-[#f5f7f8] p-4 text-xs leading-6 text-[#637083]">
            Les clés restent côté serveur. Le navigateur ne contacte pas
            directement Afhub.
          </p>
        </section>
        <section className="rounded-2xl bg-white p-6 shadow-sm">
          <UserRound className="size-6 text-[#228353]" aria-hidden="true" />
          <h2 className="mt-4 text-lg font-bold">Session opérateur</h2>
          <dl className="mt-5 space-y-4 text-sm">
            <div>
              <dt className="text-xs text-[#637083]">Nom</dt>
              <dd className="mt-1 font-medium">{user?.name || "Non fourni"}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#637083]">E-mail</dt>
              <dd className="mt-1 break-all font-medium">
                {user?.email || "Non fournie"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#637083]">Rôle</dt>
              <dd className="mt-1 font-medium">{user?.role || "Non fourni"}</dd>
            </div>
          </dl>
          <p className="mt-5 rounded-xl bg-[#edf7f1] p-4 text-xs leading-6 text-[#17683d]">
            Les opérateurs Mansa et les clients Afhub sont des comptes
            distincts.
          </p>
        </section>
      </div>

      <section className="rounded-2xl bg-white p-6 shadow-sm">
        <div className="flex items-center gap-3">
          <LockKeyhole className="size-5 text-[#228353]" aria-hidden="true" />
          <h2 className="text-lg font-bold">Diagnostic technique</h2>
        </div>
        <p className="mt-2 text-sm text-[#637083]">
          Détail de la dernière consultation, par rubrique.
        </p>
        {query.data ? (
          <ul className="mt-4 divide-y divide-[#e5e9ed]">
            {AFHUB_TABLES.map(table => {
              const resource = query.data.resources[table];
              return (
                <li key={table} className="py-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold">
                        {resourceLabels[table]}
                      </h3>
                      <code className="text-xs text-[#637083]">{table}</code>
                    </div>
                    <ResourceBadge resource={resource} />
                  </div>
                  <p className="mt-2 text-xs leading-6 text-[#637083]">
                    {resource.message}
                  </p>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="mt-4">
            <NoSnapshot query={query} />
          </div>
        )}
        <p className="mt-4 text-xs leading-6 text-[#637083]">
          Signalements, vérifications et journal d’activité n’ont pas de
          source raccordée pour le moment. Aucune configuration ne peut être
          modifiée depuis cette interface.
        </p>
      </section>
    </MansaShell>
  );
}
