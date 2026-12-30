import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Database,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import MansaShell from "@/components/MansaShell";
import ResponsiveDetailSheet from "@/components/ResponsiveDetailSheet";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { formatAfhubAmount, formatAfhubDate } from "@/lib/afhub";
import type { AfhubPayment } from "@shared/afhub";

const PAGE_SIZE = 25;

const STATUS_FILTERS = [
  { value: "", label: "Tous les statuts" },
  { value: "success", label: "Confirmés" },
  { value: "pending", label: "En attente" },
  { value: "failed", label: "Échoués" },
] as const;

function StatusBadge({ status }: { status: AfhubPayment["status"] }) {
  const styles =
    status === "success"
      ? "bg-[#e9f7ee] text-[#17683d]"
      : status === "failed"
        ? "bg-[#fff2ef] text-[#9d382b]"
        : "bg-[#fff6e7] text-[#875814]";
  const labels: Record<string, string> = {
    success: "Confirmé",
    pending: "En attente",
    failed: "Échoué",
  };
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${styles}`}
    >
      {labels[status] ?? status}
    </span>
  );
}

function PaymentDetails({ payment }: { payment: AfhubPayment }) {
  const fields: [string, string][] = [
    ["Client", payment.clientName],
    ["E-mail du client", payment.clientEmail],
    ["Identifiant client", payment.clientId],
    ["Offre", payment.offerName],
    ["Identifiant offre", payment.offerId],
    ["Entreprise référencée", payment.companyName],
    ["Identifiant entreprise", payment.companyId],
    ["Montant", formatAfhubAmount(payment)],
    ["Devise", payment.currency],
    ["Statut", payment.status],
    ["Cycle de facturation", payment.billingCycle],
    ["Fournisseur", payment.provider],
    ["Référence SasPay", payment.sasPayReference],
    ["Création", formatAfhubDate(payment.createdAt, true)],
    ["Confirmation", formatAfhubDate(payment.confirmedAt, true)],
    ["Dernière mise à jour", formatAfhubDate(payment.updatedAt, true)],
  ];
  return (
    <aside
      aria-label="Détail du paiement"
      className="rounded-2xl bg-white p-5 shadow-sm sm:p-6"
    >
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#637083]">
        Détail du paiement
      </p>
      <h2 className="mt-3 break-words text-xl font-bold tracking-tight">
        {payment.offerName}
      </h2>
      <p className="mt-2 text-xs text-[#17683d]">Consultation uniquement</p>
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
    </aside>
  );
}

export default function Payments() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<string>("");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  // Recherche serveur différée : la requête part vers le serveur Mansa, qui
  // appelle l'API interne Afhub. Le navigateur n'accède jamais à Afhub.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const query = trpc.afhub.payments.useQuery(
    { page, pageSize: PAGE_SIZE, q: search, status: status as "" | "pending" | "success" | "failed" },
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
    <MansaShell title="Paiements" description="Paiements Afhub.">
      {!isAdmin ? (
        <div
          role="status"
          className="rounded-2xl bg-white p-8 text-center text-sm leading-6 text-[#637083]"
        >
          Accès réservé aux administrateurs.
        </div>
      ) : (
        <>
          <section
            aria-label="Paiements Afhub"
            className="rounded-2xl bg-white p-5 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <Database
                  className="mt-0.5 size-5 shrink-0 text-[#228353]"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-semibold">Paiements Afhub</p>
                  <p className="mt-1 text-xs leading-5 text-[#637083]">
                    {data
                      ? `Mis à jour ${formatAfhubDate(data.checkedAt, true)}`
                      : "Chargement…"}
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
              <p className="mt-3 text-sm text-[#637083]">{data.message}</p>
            )}
            {query.isError && (
              <div
                role="alert"
                className="mt-3 flex items-start gap-2 rounded-xl bg-[#fff2ef] p-3 text-sm text-[#9d382b]"
              >
                <AlertCircle
                  className="mt-1 size-4 shrink-0"
                  aria-hidden="true"
                />
                <p>
                  La lecture a échoué. Vérifiez votre accès administrateur,
                  puis réessayez.
                </p>
              </div>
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
                  : "Paiements indisponibles pour le moment"}
              </h2>
              <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-[#637083]">
                {data.message}
              </p>
            </div>
          ) : data ? (
            <>
              <section
                aria-label="Rechercher et filtrer les paiements"
                className="rounded-2xl bg-white p-4 shadow-sm"
              >
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex min-w-0 flex-1 items-center gap-3 rounded-xl border border-[#dfe5e9] px-3 py-2.5 focus-within:ring-2 focus-within:ring-[#228353]">
                    <Search
                      className="size-4 shrink-0 text-[#637083]"
                      aria-hidden="true"
                    />
                    <span className="sr-only">
                      Rechercher par client, offre, entreprise ou référence
                    </span>
                    <input
                      type="search"
                      value={searchInput}
                      onChange={event => setSearchInput(event.target.value)}
                      placeholder="Rechercher un client, une offre, une référence…"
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
                  <label className="flex items-center gap-2 text-sm text-[#637083]">
                    <span className="sr-only">Filtrer par statut</span>
                    <select
                      value={status}
                      onChange={event => {
                        setStatus(event.target.value);
                        setPage(1);
                      }}
                      className="rounded-xl border border-[#dfe5e9] bg-white px-3 py-2.5 text-sm text-[#172033] outline-none focus:ring-2 focus:ring-[#228353]"
                    >
                      {STATUS_FILTERS.map(filter => (
                        <option key={filter.value} value={filter.value}>
                          {filter.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p role="status" className="text-xs text-[#637083]">
                    {total !== null
                      ? `${total} paiement(s)`
                      : `${items.length} paiement(s) sur cette page`}
                  </p>
                </div>
              </section>

              {items.length ? (
                <div className="grid items-start gap-5 md:grid-cols-[minmax(0,1.6fr)_minmax(280px,0.9fr)]">
                  <section className="min-w-0 rounded-2xl bg-white p-3 shadow-sm sm:p-5">
                    <div className="overflow-x-auto rounded-xl border border-[#e5e9ed]">
                      <table className="w-full min-w-[680px] text-left text-sm">
                        <caption className="sr-only">
                          Paiements Afhub
                        </caption>
                        <thead className="bg-[#f5f7f8] text-xs text-[#637083]">
                          <tr>
                            <th scope="col" className="px-4 py-3 font-medium">
                              Client · offre
                            </th>
                            <th scope="col" className="px-4 py-3 font-medium">
                              Montant
                            </th>
                            <th scope="col" className="px-4 py-3 font-medium">
                              Statut
                            </th>
                            <th scope="col" className="px-4 py-3 font-medium">
                              Date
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
                                <span className="min-w-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedId(item.id);
                                      setDetailOpen(true);
                                    }}
                                    aria-pressed={selected?.id === item.id}
                                    aria-label={`Consulter le paiement de ${item.clientName}`}
                                    className="block w-full break-words rounded-md text-left font-semibold text-[#17683d] hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#228353]"
                                  >
                                    {item.clientName}
                                  </button>
                                  <span className="mt-0.5 block break-words text-xs font-normal text-[#637083]">
                                    {item.offerName}
                                  </span>
                                  <span className="mt-1 block break-all text-[11px] font-normal text-[#8995a4]">
                                    {item.sasPayReference || item.id}
                                  </span>
                                </span>
                              </th>
                              <td className="whitespace-nowrap px-4 py-4 text-[#465568]">
                                {formatAfhubAmount(item)}
                              </td>
                              <td className="px-4 py-4">
                                <StatusBadge status={item.status} />
                              </td>
                              <td className="whitespace-nowrap px-4 py-4 text-[#465568]">
                                {formatAfhubDate(item.createdAt)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <nav
                      aria-label="Pagination"
                      className="mt-4 flex flex-wrap items-center justify-between gap-3"
                    >
                      <p role="status" className="text-xs text-[#637083]">
                        Page {page}
                        {pageCount !== null ? ` sur ${pageCount}` : ""}
                        {total !== null ? ` · ${total} paiement(s)` : ""}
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
                  {selected && (
                    <div className="hidden md:block">
                      <PaymentDetails payment={selected} />
                    </div>
                  )}
                  {selected && (
                    <ResponsiveDetailSheet
                      open={detailOpen}
                      onClose={() => setDetailOpen(false)}
                      ariaLabel="Détail du paiement"
                    >
                      <PaymentDetails payment={selected} />
                    </ResponsiveDetailSheet>
                  )}
                </div>
              ) : (
                <div
                  role="status"
                  className="rounded-2xl bg-white p-8 text-center text-sm text-[#637083]"
                >
                  Aucun paiement pour cette recherche.
                </div>
              )}
            </>
          ) : (
            <div
              role="status"
              className="rounded-2xl bg-white p-8 text-center text-sm text-[#637083]"
            >
              Chargement des paiements…
            </div>
          )}
        </>
      )}
    </MansaShell>
  );
}
