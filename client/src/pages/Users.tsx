import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  BadgeCheck,
  ChevronLeft,
  ChevronRight,
  Database,
  Loader2,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import MansaShell from "@/components/MansaShell";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { formatAfhubDate } from "@/lib/afhub";
import type { AfhubClientProfile } from "@shared/afhub";

const PAGE_SIZE = 25;

function StatusBadge({ status }: { status: AfhubClientProfile["status"] }) {
  const active = status === "Actif";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
        active ? "bg-[#e9f7ee] text-[#17683d]" : "bg-[#f0f2f4] text-[#536174]"
      }`}
    >
      <span
        className={`size-1.5 rounded-full ${active ? "bg-[#228353]" : "bg-[#8995a4]"}`}
        aria-hidden="true"
      />
      {status}
    </span>
  );
}

function Avatar({ profile }: { profile: AfhubClientProfile }) {
  const [failed, setFailed] = useState(false);
  if (profile.avatarUrl && !failed) {
    return (
      <img
        src={profile.avatarUrl}
        alt=""
        className="size-10 shrink-0 rounded-full object-cover"
        onError={() => setFailed(true)}
      />
    );
  }
  const initials = profile.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(part => part.charAt(0).toUpperCase())
    .join("");
  return (
    <span
      className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#edf5f0] text-sm font-bold text-[#17683d]"
      aria-hidden="true"
    >
      {initials || "?"}
    </span>
  );
}

function ProfileDetails({ profile }: { profile: AfhubClientProfile }) {
  const fields: [string, string][] = [
    ["Identifiant client Afhub", profile.id],
    ["Nom affiché", profile.name],
    ["Pseudo", profile.handle],
    ["Adresse e-mail", profile.email],
    ["Type de compte", profile.role],
    ["Entreprise / boutique", profile.company],
    ["Pays", profile.location],
    ["E-mail confirmé ou vérifié", profile.verified ? "Oui" : "Non"],
    ["Inscription", formatAfhubDate(profile.joinedAt, true)],
    ["Dernière activité connue", formatAfhubDate(profile.activityDate, true)],
    ["Statut du compte", profile.status],
  ];
  return (
    <aside
      aria-label="Détail du profil client Afhub"
      className="rounded-2xl bg-white p-5 shadow-sm sm:p-6"
    >
      <div className="flex items-center gap-3">
        <Avatar profile={profile} />
        <div className="min-w-0">
          <h2 className="break-words text-lg font-bold tracking-tight">
            {profile.name}
          </h2>
          <p className="break-all text-xs text-[#637083]">{profile.handle}</p>
        </div>
      </div>
      <p className="mt-3 text-xs font-medium text-[#17683d]">
        Profil client Afhub · consultation uniquement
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
      <p className="mt-5 rounded-xl bg-[#f5f7f8] p-3 text-xs leading-5 text-[#637083]">
        Ce profil est un compte client Afhub. Il ne donne aucun accès
        opérateur Mansa. Aucune action de modification n’est disponible sur
        cet écran.
      </p>
    </aside>
  );
}

export default function Users() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Recherche serveur différée : la requête part vers le serveur Mansa, qui
  // appelle l'API interne Afhub. Le navigateur n'accède jamais à Afhub.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const query = trpc.afhub.users.useQuery(
    { page, pageSize: PAGE_SIZE, q: search },
    {
      enabled: isAdmin,
      retry: false,
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      placeholderData: previous => previous,
    },
  );

  const data = query.data;
  const items = useMemo(() => data?.items ?? [], [data]);
  const selected =
    items.find(item => item.id === selectedId) ?? items[0] ?? null;
  const total = data?.total ?? null;
  const pageCount =
    total !== null ? Math.max(1, Math.ceil(total / PAGE_SIZE)) : null;
  const hasPrevious = page > 1;
  const hasNext = data ? data.hasMore : false;

  return (
    <MansaShell
      title="Utilisateurs · profils clients Afhub"
      description="Vrais profils clients Afhub, lus depuis le serveur Afhub via le canal interne sécurisé. Lecture seule : aucun compte ne peut être modifié, suspendu ou supprimé ici. Ces clients ne sont pas les opérateurs Mansa."
    >
      {!isAdmin ? (
        <div
          role="status"
          className="rounded-2xl bg-white p-8 text-center text-sm leading-6 text-[#637083]"
        >
          Seuls les opérateurs Mansa disposant du rôle administrateur local
          peuvent consulter les profils clients Afhub.
        </div>
      ) : (
        <>
          <section
            aria-label="État du canal utilisateurs Afhub"
            className="rounded-2xl bg-white p-5 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <Database
                  className="mt-0.5 size-5 shrink-0 text-[#228353]"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-semibold">
                    Canal interne Afhub · lecture seule, côté serveur
                  </p>
                  <p className="mt-1 text-xs leading-5 text-[#637083]">
                    {data
                      ? `Dernière lecture serveur : ${formatAfhubDate(data.checkedAt, true)}`
                      : "Aucune lecture serveur reçue pour le moment."}
                  </p>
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
                {query.isFetching ? "Lecture…" : "Actualiser"}
              </Button>
            </div>
            {data && (
              <p className="mt-3 text-sm leading-6 text-[#465568]">
                {data.message}
              </p>
            )}
            {query.isError && (
              <div
                role="alert"
                className="mt-3 flex items-start gap-2 rounded-xl bg-[#fff2ef] p-3 text-sm leading-6 text-[#9d382b]"
              >
                <AlertCircle
                  className="mt-1 size-4 shrink-0"
                  aria-hidden="true"
                />
                <p>
                  La lecture des profils a échoué. Vérifiez que votre session
                  Mansa dispose toujours de l’accès administrateur, puis
                  réessayez.
                </p>
              </div>
            )}
            {query.isFetching && (
              <p
                role="status"
                className="mt-3 flex items-center gap-2 text-sm text-[#637083]"
              >
                <Loader2
                  className="size-4 animate-spin"
                  aria-hidden="true"
                />
                Lecture des profils clients Afhub…
              </p>
            )}
          </section>

          {data?.state === "not_configured" || data?.state === "unavailable" ? (
            <div className="rounded-2xl border border-dashed border-[#d4dce3] bg-white p-8 text-center">
              <Database
                className="mx-auto size-8 text-[#8995a4]"
                aria-hidden="true"
              />
              <h2 className="mt-4 text-lg font-semibold">
                {data.state === "not_configured"
                  ? "Canal interne non configuré"
                  : "Profils indisponibles pour le moment"}
              </h2>
              <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-[#637083]">
                {data.message} Aucune donnée fictive n’est affichée à la
                place.
              </p>
            </div>
          ) : data ? (
            <>
              <section
                aria-label="Rechercher un profil client Afhub"
                className="rounded-2xl bg-white p-4 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="flex min-w-0 flex-1 items-center gap-3 rounded-xl border border-[#dfe5e9] px-3 py-2.5 focus-within:ring-2 focus-within:ring-[#228353]">
                    <Search
                      className="size-4 shrink-0 text-[#637083]"
                      aria-hidden="true"
                    />
                    <span className="sr-only">
                      Rechercher un client Afhub par nom, pseudo, e-mail ou
                      identifiant
                    </span>
                    <input
                      type="search"
                      value={searchInput}
                      onChange={event => setSearchInput(event.target.value)}
                      placeholder="Rechercher un nom, un pseudo, un e-mail…"
                      className="min-w-0 w-full bg-transparent text-sm outline-none"
                    />
                    {searchInput && (
                      <button
                        type="button"
                        onClick={() => setSearchInput("")}
                        aria-label="Effacer la recherche"
                        className="rounded-md p-1 text-[#637083]"
                      >
                        <X className="size-4" />
                      </button>
                    )}
                  </label>
                  <p role="status" className="text-xs text-[#637083]">
                    {total !== null
                      ? `${total} profil(s) client(s) au total`
                      : `${items.length} profil(s) sur cette page`}
                  </p>
                </div>
                <p className="mt-2 text-xs leading-5 text-[#637083]">
                  La recherche est effectuée côté serveur Afhub, sur les
                  vrais comptes clients.
                </p>
              </section>

              {items.length ? (
                <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(280px,0.9fr)]">
                  <section className="min-w-0 rounded-2xl bg-white p-3 shadow-sm sm:p-5">
                    <div className="overflow-x-auto rounded-xl border border-[#e5e9ed]">
                      <table className="w-full min-w-[640px] text-left text-sm">
                        <caption className="sr-only">
                          Profils clients Afhub reçus du serveur Afhub
                        </caption>
                        <thead className="bg-[#f5f7f8] text-xs text-[#637083]">
                          <tr>
                            <th scope="col" className="px-4 py-3 font-medium">
                              Client Afhub
                            </th>
                            <th scope="col" className="px-4 py-3 font-medium">
                              Type
                            </th>
                            <th scope="col" className="px-4 py-3 font-medium">
                              Statut
                            </th>
                            <th scope="col" className="px-4 py-3 font-medium">
                              Inscription
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#edf0f2]">
                          {items.map(item => (
                            <tr
                              key={item.id}
                              className={
                                selected?.id === item.id
                                  ? "bg-[#edf7f1]"
                                  : "bg-white"
                              }
                            >
                              <th
                                scope="row"
                                className="max-w-[300px] px-4 py-4 font-medium"
                              >
                                <span className="flex items-center gap-3">
                                  <Avatar profile={item} />
                                  <span className="min-w-0">
                                    <button
                                      type="button"
                                      onClick={() => setSelectedId(item.id)}
                                      aria-pressed={selected?.id === item.id}
                                      aria-label={`Consulter le profil de ${item.name}`}
                                      className="block w-full break-words rounded-md text-left font-semibold text-[#17683d] hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#228353]"
                                    >
                                      {item.name}
                                    </button>
                                    <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs font-normal text-[#637083]">
                                      <span className="break-all">
                                        {item.handle}
                                      </span>
                                      <span className="break-all">
                                        {item.email}
                                      </span>
                                      {item.verified && (
                                        <span className="inline-flex items-center gap-1 text-[#17683d]">
                                          <BadgeCheck
                                            className="size-3.5"
                                            aria-hidden="true"
                                          />
                                          Vérifié
                                        </span>
                                      )}
                                    </span>
                                    <span className="mt-1 block break-all text-[11px] font-normal text-[#8995a4]">
                                      {item.id}
                                    </span>
                                  </span>
                                </span>
                              </th>
                              <td className="px-4 py-4 text-[#465568]">
                                {item.role}
                              </td>
                              <td className="px-4 py-4">
                                <StatusBadge status={item.status} />
                              </td>
                              <td className="whitespace-nowrap px-4 py-4 text-[#465568]">
                                {formatAfhubDate(item.joinedAt)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <nav
                      aria-label="Pagination des profils clients Afhub"
                      className="mt-4 flex flex-wrap items-center justify-between gap-3"
                    >
                      <p role="status" className="text-xs text-[#637083]">
                        Page {page}
                        {pageCount !== null ? ` sur ${pageCount}` : ""}
                        {total !== null
                          ? ` · ${total} profil(s) au total`
                          : ""}
                      </p>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          className="rounded-xl"
                          disabled={!hasPrevious || query.isFetching}
                          onClick={() => setPage(current => Math.max(1, current - 1))}
                        >
                          <ChevronLeft className="size-4" aria-hidden="true" />
                          Précédent
                        </Button>
                        <Button
                          variant="outline"
                          className="rounded-xl"
                          disabled={!hasNext || query.isFetching}
                          onClick={() => setPage(current => current + 1)}
                        >
                          Suivant
                          <ChevronRight className="size-4" aria-hidden="true" />
                        </Button>
                      </div>
                    </nav>
                  </section>
                  {selected && <ProfileDetails profile={selected} />}
                </div>
              ) : (
                <div
                  role="status"
                  className="rounded-2xl bg-white p-8 text-center text-sm text-[#637083]"
                >
                  Aucun profil client Afhub ne correspond à cette recherche.
                </div>
              )}
            </>
          ) : (
            <div
              role="status"
              className="rounded-2xl bg-white p-8 text-center text-sm text-[#637083]"
            >
              Les profils clients Afhub apparaîtront après la première lecture
              serveur.
            </div>
          )}
        </>
      )}
    </MansaShell>
  );
}
