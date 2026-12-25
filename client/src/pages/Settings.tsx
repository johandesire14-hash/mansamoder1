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
      title="Connexion et paramètres"
      description="Informations de consultation du branchement Afhub et de la session opérateur Mansa. Aucun réglage Afhub ne peut être enregistré depuis cette interface."
      query={query}
    >
      <div className="grid gap-5 xl:grid-cols-2">
        <section className="rounded-2xl bg-white p-6 shadow-sm">
          <Database className="size-6 text-[#228353]" aria-hidden="true" />
          <h2 className="mt-4 text-lg font-bold">Branchement Afhub</h2>
          <dl className="mt-5 space-y-4 text-sm">
            <div>
              <dt className="text-xs text-[#637083]">
                Origine fixe de la source
              </dt>
              <dd className="mt-1 break-all font-medium">
                {query.data?.source || AFHUB_ORIGIN}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#637083]">Mode d’accès</dt>
              <dd className="mt-1 font-medium">
                Lecture seule · accès public
                {query.data && (
                  <code className="ml-2 text-xs text-[#637083]">
                    {query.data.mode}
                  </code>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#637083]">Transport</dt>
              <dd className="mt-1 font-medium">
                API Mansa · query tRPC afhub.snapshot · accès administrateur
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#637083]">État de consultation</dt>
              <dd className="mt-1 font-medium">
                {query.isError
                  ? "Dernière tentative en échec"
                  : query.isFetching
                    ? "Consultation en cours"
                    : query.data
                      ? "Snapshot reçu ; couverture par table ci-dessous"
                      : "Aucun snapshot reçu"}
              </dd>
            </div>
          </dl>
          <p className="mt-5 rounded-xl bg-[#f5f7f8] p-4 text-xs leading-6 text-[#637083]">
            La clé publique est utilisée côté serveur et n’est pas transmise à
            cette interface. Le client ne contacte pas directement Supabase et
            ne propose aucune commande d’écriture.
          </p>
        </section>
        <section className="rounded-2xl bg-white p-6 shadow-sm">
          <UserRound className="size-6 text-[#228353]" aria-hidden="true" />
          <h2 className="mt-4 text-lg font-bold">Session opérateur Mansa</h2>
          <dl className="mt-5 space-y-4 text-sm">
            <div>
              <dt className="text-xs text-[#637083]">Identifiant opérateur</dt>
              <dd className="mt-1 break-all font-medium">
                {user?.id ?? "Non fourni"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#637083]">Nom</dt>
              <dd className="mt-1 font-medium">{user?.name || "Non fourni"}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#637083]">
                Adresse e-mail de l’opérateur
              </dt>
              <dd className="mt-1 break-all font-medium">
                {user?.email || "Non fournie"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#637083]">
                Rôle retourné par Mansa
              </dt>
              <dd className="mt-1 font-medium">{user?.role || "Non fourni"}</dd>
            </div>
          </dl>
          <p className="mt-5 rounded-xl bg-[#edf7f1] p-4 text-xs leading-6 text-[#17683d]">
            Les comptes opérateurs Mansa et les profils clients Afhub sont
            distincts. Aucun profil Afhub n’est importé ou promu comme
            opérateur. Le rôle client ne donne pas accès à Mansa.
          </p>
        </section>
      </div>
      <section className="rounded-2xl bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold">Couverture des ressources</h2>
        <p className="mt-2 text-sm leading-6 text-[#637083]">
          Chaque état reflète uniquement la dernière réponse de consultation
          reçue, pas la totalité de la base.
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
                    {resource.truncated
                      ? " Aperçu limité : d’autres lignes accessibles peuvent exister."
                      : ""}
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
      </section>
      <section className="rounded-2xl bg-[#242729] p-6 text-white">
        <div className="flex items-center gap-3">
          <LockKeyhole className="size-5 text-[#85d5a9]" aria-hidden="true" />
          <h2 className="text-lg font-bold">Limites de la connexion</h2>
        </div>
        <p className="mt-3 text-sm leading-7 text-white/80">
          Une réponse vide peut signifier une table vide ou un accès restreint.
          Elle ne prouve pas une politique RLS particulière. Les entreprises
          sont uniquement des références issues des offres visibles.
          Signalements, vérifications et audit n’ont pas de source raccordée.
        </p>
        <p className="mt-3 text-sm leading-7 text-white/80">
          Aucune commission, règle de paiement, maintenance, autorisation ou
          configuration Supabase ne peut être modifiée ici. Aucune action de
          sauvegarde n’est proposée.
        </p>
      </section>
    </MansaShell>
  );
}
