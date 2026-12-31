import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Clock,
  Database,
  Landmark,
  LoaderCircle,
  RefreshCw,
  Scale,
  ShieldCheck,
  TrendingUp,
  UserRound,
  Users,
  WalletCards,
} from "lucide-react";
import MansaShell from "@/components/MansaShell";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import type {
  AfhubFinanceTransaction,
  AfhubFinances,
} from "@shared/afhub";

/**
 * Page Finances — données réelles Afhub, en lecture seule.
 *
 * Afhub reste l'unique source de vérité financière : tous les montants,
 * commissions et soldes sont calculés côté serveur Afhub (grand livre) et
 * lus ici via le serveur Mansa (API interne signée, permission
 * « finances.read »). Le navigateur n'accède jamais à Afhub et aucune
 * écriture financière n'est possible depuis cette page.
 *
 * Chaque montant reste dans sa devise d'origine : XAF, XOF et EUR ne sont
 * jamais additionnés. L'équivalent EUR de reporting vaut « Donnée
 * indisponible » tant qu'aucune source de taux officielle n'est configurée.
 * Les retraits, les réserves et le rapprochement SASPay ne sont pas simulés :
 * ils restent explicitement indisponibles.
 */

const PAGE_SIZE = 25;

const PERIODS = [
  { value: "today", label: "Aujourd’hui" },
  { value: "week", label: "Cette semaine" },
  { value: "month", label: "Ce mois" },
  { value: "30d", label: "30 derniers jours" },
  { value: "all", label: "Tout" },
] as const;
type PeriodValue = (typeof PERIODS)[number]["value"];

function periodRange(period: PeriodValue): { from: string; to: string; label: string } {
  const now = new Date();
  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);
  let fromDate: Date;
  if (period === "today") fromDate = startOfDay;
  else if (period === "week") {
    fromDate = new Date(startOfDay);
    fromDate.setDate(fromDate.getDate() - ((startOfDay.getDay() + 6) % 7));
  } else if (period === "month") {
    fromDate = new Date(startOfDay.getFullYear(), startOfDay.getMonth(), 1);
  } else if (period === "30d") {
    fromDate = new Date(startOfDay);
    fromDate.setDate(fromDate.getDate() - 29);
  } else {
    return { from: "", to: "", label: "Toutes les périodes" };
  }
  const fmt = (d: Date) =>
    d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
  return {
    from: fromDate.toISOString(),
    to: now.toISOString(),
    label: `${fmt(fromDate)} – ${fmt(now)}`,
  };
}

function formatMoney(amount: number | null, currency: string): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return "Donnée indisponible";
  const formatted = new Intl.NumberFormat("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
  return currency ? `${formatted} ${currency}` : formatted;
}

function formatDateTime(iso: string): string {
  if (!iso) return "Non fourni";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function MetricCard({
  label,
  value,
  footnote,
  icon: Icon,
  dark = false,
}: {
  label: string;
  value: string;
  footnote: string;
  icon: typeof CircleDollarSign;
  dark?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl p-5 ${dark ? "bg-[#242729] text-white" : "bg-white text-[#172033] shadow-[0_8px_24px_rgba(24,35,52,0.04)]"}`}
    >
      <div className="flex items-start justify-between gap-3">
        <span className={`text-sm ${dark ? "text-white/65" : "text-[#697586]"}`}>{label}</span>
        <span
          className={`flex size-10 items-center justify-center rounded-xl ${dark ? "bg-white/10 text-white" : "bg-[#f3f5f6] text-[#253044]"}`}
        >
          <Icon className="size-5" aria-hidden="true" />
        </span>
      </div>
      <div className="mt-5 break-words text-[26px] font-bold tracking-[-0.04em]">{value}</div>
      <div className={`mt-2 text-xs ${dark ? "text-white/45" : "text-[#98a2b3]"}`}>{footnote}</div>
    </div>
  );
}

function AvailabilityBadge({ status }: { status: AfhubFinanceTransaction["availabilityStatus"] }) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
        status === "available"
          ? "bg-[#e9f7ee] text-[#17683d]"
          : "bg-[#fff6e7] text-[#875814]"
      }`}
    >
      {status === "available" ? "Disponible" : "En attente (96 h)"}
    </span>
  );
}

function feeLabel(tx: AfhubFinanceTransaction): string {
  if (tx.providerFeeStatus === "unavailable") return "Donnée indisponible";
  if (tx.providerFeeStatus === "inconsistent") return "Montant net incohérent";
  if (tx.providerFeeStatus === "buyer_paid") return "Payés par l’acheteur (ADD_ON)";
  if (tx.providerFeeStatus === "net_equals_gross") return formatMoney(tx.providerFeeAmount ?? 0, tx.currency);
  return formatMoney(tx.providerFeeAmount, tx.currency);
}

function TransactionDetail({ tx }: { tx: AfhubFinanceTransaction }) {
  const fields: [string, string][] = [
    ["Identifiant de transaction", tx.paymentId],
    ["Référence SASPay", tx.sasPayReference || "Non fourni"],
    ["Offre", tx.offerName || "Non fourni"],
    ["Identifiant offre", tx.offerId || "Non fourni"],
    ["Acheteur", tx.buyerName || tx.buyerId || "Non fourni"],
    ["Créateur bénéficiaire", tx.creatorName || tx.creatorId || "Non fourni"],
    ["Montant brut payé", formatMoney(tx.grossAmount, tx.currency)],
    ["Devise d’origine", tx.currency],
    ["Montant net communiqué par SASPay", formatMoney(tx.providerNetAmount, tx.currency)],
    [
      "Frais SASPay",
      tx.providerFeeStatus === "withheld"
        ? `${formatMoney(tx.providerFeeAmount, tx.currency)} (DEDUCTED — déjà retenus par SASPay)`
        : tx.providerFeeStatus === "buyer_paid"
          ? "Supportés par l’acheteur (ADD_ON) — non déduits du créateur"
          : tx.providerFeeStatus === "net_equals_gross"
            ? "Aucune retenue constatée"
            : tx.providerFeeStatus === "inconsistent"
              ? "Montant net incohérent — frais indisponibles, aucune répartition inventée"
              : "Donnée indisponible",
    ],
    ["Commission Afhub (10 % du brut)", formatMoney(tx.afhubCommissionAmount, tx.currency)],
    [
      "Commission affilié",
      tx.affiliateCommissionAmount === null
        ? tx.affiliateId || tx.affiliateCode
          ? "Donnée indisponible (affilié attribué, taux non résolu côté serveur)"
          : "Donnée indisponible"
        : formatMoney(tx.affiliateCommissionAmount, tx.currency),
    ],
    [
      "Affilié attribué",
      tx.affiliateId || tx.affiliateCode
        ? `${tx.affiliateId || tx.affiliateCode}${tx.affiliateRatePercent !== null ? ` · taux ${tx.affiliateRatePercent} %` : ""}`
        : "Aucun affilié attribué",
    ],
    ["Part nette due au créateur", formatMoney(tx.creatorShareAmount, tx.currency)],
    ["Disponibilité", tx.availabilityStatus === "available" ? "Disponible" : "En attente"],
    ["Confirmation", formatDateTime(tx.confirmedAt)],
    ["Disponible à partir du", formatDateTime(tx.availableAt)],
  ];
  return (
    <aside aria-label="Détail de la transaction" className="min-w-0 rounded-2xl bg-white p-5 shadow-sm sm:p-6">
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#637083]">
        Détail de la transaction
      </p>
      <h3 className="mt-3 break-words text-xl font-bold tracking-tight">
        {tx.offerName || "Offre Afhub"}
      </h3>
      <p className="mt-2 text-xs text-[#17683d]">Consultation uniquement</p>
      <dl className="mt-5 space-y-4">
        {fields.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-[#637083]">{label}</dt>
            <dd className="mt-1 break-words text-sm font-medium">{value || "Non fourni"}</dd>
          </div>
        ))}
      </dl>
      <hr className="my-4 border-[#eef0f2]" />
      <h4 className="text-sm font-bold text-[#111827]">Historique comptable</h4>
      <div className="mt-2">
        <div className="flex gap-2.5 border-t border-[#eef0f2] py-2.5">
          <span className="mt-1 size-2.5 shrink-0 rounded-full bg-[#22a45d]" aria-hidden="true" />
          <div>
            <p className="text-[13px] font-semibold text-[#283343]">Vente confirmée et écrite au grand livre</p>
            <p className="mt-0.5 text-xs leading-[17px] text-[#8993a2]">
              {formatMoney(tx.grossAmount, tx.currency)} · {formatDateTime(tx.confirmedAt)}
            </p>
          </div>
        </div>
        <div className="flex gap-2.5 border-t border-[#eef0f2] py-2.5">
          <span
            className={`mt-1 size-2.5 shrink-0 rounded-full ${tx.availabilityStatus === "available" ? "bg-[#22a45d]" : "bg-[#b6bfca]"}`}
            aria-hidden="true"
          />
          <div>
            <p className="text-[13px] font-semibold text-[#283343]">
              {tx.availabilityStatus === "available"
                ? "Fonds disponibles (96 h écoulées)"
                : "Fonds en attente — disponibles exactement 96 h après confirmation"}
            </p>
            <p className="mt-0.5 text-xs leading-[17px] text-[#8993a2]">
              Disponible à partir du {formatDateTime(tx.availableAt)}
            </p>
          </div>
        </div>
      </div>
    </aside>
  );
}

function UnavailableSection({
  title,
  description,
  icon: Icon,
}: {
  title: string;
  description: string;
  icon: typeof Scale;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-[#d4dce3] bg-white p-5 shadow-[0_8px_24px_rgba(24,35,52,0.04)]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-[-0.04em] text-[#111827]">{title}</h2>
          <p className="mt-1 text-xs leading-5 text-[#8993a2]">{description}</p>
        </div>
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#f3f5f6] text-[#253044]">
          <Icon className="size-5" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-4 rounded-xl bg-[#f5f7f8] p-3.5 text-xs leading-5 text-[#637083]">
        <strong className="text-[#283343]">Non disponible.</strong> Aucune donnée
        n’est simulée dans cette section. Elle s’activera uniquement lorsqu’une
        fonctionnalité réelle Afhub la fournira.
      </p>
    </div>
  );
}

export default function Finances() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [period, setPeriod] = useState<PeriodValue>("month");
  const [currencyFilter, setCurrencyFilter] = useState("");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedCreatorKey, setSelectedCreatorKey] = useState<string | null>(null);
  const [selectedAffiliateKey, setSelectedAffiliateKey] = useState<string | null>(null);

  const range = useMemo(() => periodRange(period), [period]);

  useEffect(() => {
    setPage(1);
  }, [period, currencyFilter]);

  const query = trpc.afhub.finances.useQuery(
    { page, pageSize: PAGE_SIZE, from: range.from, to: range.to, currency: currencyFilter },
    {
      enabled: isAdmin,
      retry: false,
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      placeholderData: previous => previous,
    },
  );

  const data: AfhubFinances | undefined = query.data;
  const currencies = data?.currencies ?? [];
  const transactions = data?.transactions.items ?? [];
  const selected =
    transactions.find(tx => tx.paymentId === selectedId) ?? transactions[0] ?? null;
  const creators = data?.creators ?? [];
  const affiliates = data?.affiliates ?? [];
  const selectedCreator =
    creators.find(c => `${c.id}|${c.currency}` === selectedCreatorKey) ?? creators[0] ?? null;
  const selectedAffiliate =
    affiliates.find(a => `${a.id}|${a.currency}` === selectedAffiliateKey) ?? affiliates[0] ?? null;

  const total = data?.transactions.total ?? null;
  const hasPrevious = page > 1;
  const hasNext = data ? data.transactions.hasMore : false;

  // Indicateurs : toujours dans la devise d'origine. Quand une seule devise
  // est sélectionnée (ou une seule existe), la carte montre son montant ;
  // sinon elle annonce le nombre de devises sans jamais les additionner.
  const single = currencies.length === 1 ? currencies[0] : null;
  const pick = (value: (c: (typeof currencies)[number]) => number, ccy: string) =>
    single ? formatMoney(value(single), single.currency) : `Donnée indisponible`;
  const salesCount = currencies.reduce((sum, c) => sum + c.salesCount, 0);
  const incompleteCount = currencies.reduce((sum, c) => sum + c.incompleteEntryCount, 0);

  return (
    <MansaShell
      title="Finances"
      description="Supervisez les finances d’Afhub : ventes, commissions, dettes envers les créateurs et les affiliés, fonds en attente et fonds disponibles."
    >
      {!isAdmin ? (
        <div
          role="status"
          className="rounded-2xl bg-white p-8 text-center text-sm leading-6 text-[#637083]"
        >
          Accès réservé aux administrateurs.
        </div>
      ) : (
        <>
          <div
            role="note"
            className="flex items-start gap-3 rounded-xl border border-[#e5e9ed] bg-white p-3 text-[13px] leading-5 text-[#425066] sm:p-4"
          >
            <Landmark className="mt-0.5 size-[18px] shrink-0" aria-hidden="true" />
            <p>
              <strong>Lecture seule.</strong> Ces montants proviennent du grand
              livre financier Afhub, calculés côté serveur Afhub. Chaque dette
              reste due dans sa devise d’origine ; l’EUR est la devise de
              référence du reporting global, mais aucun équivalent EUR n’est
              affiché tant qu’aucune source de taux officielle n’est configurée.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Période">
              {PERIODS.map(option => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={period === option.value}
                  onClick={() => setPeriod(option.value)}
                  className={`rounded-full px-4 py-2 text-xs font-semibold shadow-sm transition ${period === option.value ? "bg-[#6e7479] text-white" : "bg-white text-[#273142] hover:bg-[#f6f7f8]"}`}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="sr-only" htmlFor="finances-currency">
                Filtrer par devise
              </label>
              <select
                id="finances-currency"
                value={currencyFilter}
                onChange={event => setCurrencyFilter(event.target.value)}
                className="rounded-xl border border-[#dfe5e9] bg-white px-3 py-2.5 text-sm text-[#172033] shadow-sm outline-none focus:ring-2 focus:ring-[#228353]"
              >
                <option value="">Toutes les devises</option>
                <option value="EUR">EUR uniquement</option>
                <option value="XAF">XAF uniquement</option>
                <option value="XOF">XOF uniquement</option>
              </select>
              <span className="flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-xs font-semibold text-[#273142] shadow-sm">
                <CalendarDays className="size-3.5" aria-hidden="true" />
                {range.label}
              </span>
              <Button
                variant="outline"
                className="rounded-full shadow-sm"
                onClick={() => void query.refetch()}
                disabled={query.isFetching}
              >
                <RefreshCw
                  className={`size-3.5 ${query.isFetching ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                {query.isFetching ? "Lecture…" : "Actualiser"}
              </Button>
            </div>
          </div>

          {query.isLoading ? (
            <div
              role="status"
              className="rounded-2xl bg-white p-10 text-center text-sm text-[#637083]"
            >
              <LoaderCircle className="mx-auto size-7 animate-spin" aria-hidden="true" />
              <p className="mt-3">Lecture des données réelles Afhub en cours…</p>
            </div>
          ) : query.isError ? (
            <div role="alert" className="rounded-2xl bg-white p-8 text-center shadow-sm">
              <AlertCircle className="mx-auto size-7 text-[#9d382b]" aria-hidden="true" />
              <h2 className="mt-3 text-base font-semibold text-[#111827]">Erreur de lecture</h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#637083]">
                La lecture des finances Afhub a échoué. Vérifiez votre accès
                administrateur, puis réessayez.
              </p>
              <Button
                variant="outline"
                className="mt-4 rounded-xl"
                onClick={() => void query.refetch()}
              >
                <RefreshCw className="size-3.5" aria-hidden="true" /> Réessayer
              </Button>
            </div>
          ) : data?.state === "not_configured" || data?.state === "unavailable" ? (
            <div className="rounded-2xl border border-dashed border-[#d4dce3] bg-white p-8 text-center">
              <Database className="mx-auto size-8 text-[#8995a4]" aria-hidden="true" />
              <h2 className="mt-4 text-lg font-semibold">
                {data.state === "not_configured"
                  ? "Canal interne non configuré"
                  : "Finances indisponibles pour le moment"}
              </h2>
              <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-[#637083]">
                {data.message}
              </p>
            </div>
          ) : data ? (
            <>
              <section aria-label="Indicateurs financiers" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <MetricCard
                  dark
                  label="Volume des ventes"
                  value={pick(c => c.grossSalesAmount, single?.currency ?? "")}
                  footnote={
                    currencies.length > 1
                      ? `${currencies.length} devises — détail par devise ci-dessous, jamais additionnées`
                      : `${salesCount} vente(s) confirmée(s) au grand livre`
                  }
                  icon={CircleDollarSign}
                />
                <MetricCard
                  label="Commissions Afhub générées"
                  value={pick(c => c.afhubCommissionAmount, single?.currency ?? "")}
                  footnote="10 % du montant brut de chaque vente"
                  icon={TrendingUp}
                />
                <MetricCard
                  label="Dû aux créateurs"
                  value={pick(c => c.creatorPendingAmount + c.creatorAvailableAmount, single?.currency ?? "")}
                  footnote={
                    incompleteCount > 0
                      ? `${incompleteCount} écriture(s) incomplète(s) exclue(s) du total connu`
                      : "En attente + disponible, par devise d’origine"
                  }
                  icon={UserRound}
                />
                <MetricCard
                  label="Dû aux affiliés"
                  value={
                    single
                      ? formatMoney(single.affiliatePendingAmount + single.affiliateAvailableAmount, single.currency)
                      : "Donnée indisponible"
                  }
                  footnote="Uniquement les affiliés réellement attribués"
                  icon={Users}
                />
                <MetricCard
                  label="Fonds créateurs en attente"
                  value={pick(c => c.creatorPendingAmount, single?.currency ?? "")}
                  footnote="Disponibles exactement 96 h après confirmation"
                  icon={Clock}
                />
                <MetricCard
                  label="Fonds créateurs disponibles"
                  value={pick(c => c.creatorAvailableAmount, single?.currency ?? "")}
                  footnote="Dus aux créateurs dans leur devise d’origine"
                  icon={WalletCards}
                />
                <MetricCard
                  label="Fonds affiliés en attente"
                  value={pick(c => c.affiliatePendingAmount, single?.currency ?? "")}
                  footnote="Disponibles exactement 96 h après confirmation"
                  icon={Clock}
                />
                <MetricCard
                  label="Fonds affiliés disponibles"
                  value={pick(c => c.affiliateAvailableAmount, single?.currency ?? "")}
                  footnote="Dus aux affiliés dans leur devise d’origine"
                  icon={WalletCards}
                />
              </section>

              <section
                aria-label="Soldes par devise"
                className="rounded-2xl bg-white p-5 shadow-[0_8px_24px_rgba(24,35,52,0.04)]"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold tracking-[-0.04em] text-[#111827]">
                      Soldes par devise
                    </h2>
                    <p className="mt-1 text-xs text-[#8993a2]">
                      Montants réels dans chaque devise d’origine, et équivalent EUR de reporting
                    </p>
                  </div>
                  <span className="rounded-full bg-[#e9f7ee] px-3 py-1.5 text-[11px] font-semibold text-[#17683d]">
                    EUR = référence de reporting
                  </span>
                </div>
                {currencies.length ? (
                  <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                    {currencies.map(summary => (
                      <div
                        key={summary.currency}
                        className="rounded-2xl border border-[#e5e9ed] bg-[#fbfcfc] p-[18px]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-base font-bold tracking-[-0.02em] text-[#111827]">
                            {summary.currency}
                          </span>
                          <span className="rounded-full bg-[#f0f2f3] px-2.5 py-1 text-[11px] font-semibold text-[#4b5563]">
                            {summary.salesCount} vente(s)
                          </span>
                        </div>
                        <div className="mt-3">
                          {(
                            [
                              ["Volume des ventes", formatMoney(summary.grossSalesAmount, summary.currency)],
                              ["Commissions Afhub", formatMoney(summary.afhubCommissionAmount, summary.currency)],
                              ["Fonds créateurs en attente", formatMoney(summary.creatorPendingAmount, summary.currency)],
                              ["Fonds créateurs disponibles", formatMoney(summary.creatorAvailableAmount, summary.currency)],
                              ["Fonds affiliés en attente", formatMoney(summary.affiliatePendingAmount, summary.currency)],
                              ["Fonds affiliés disponibles", formatMoney(summary.affiliateAvailableAmount, summary.currency)],
                            ] as [string, string][]
                          ).map(([label, value]) => (
                            <div
                              key={label}
                              className="flex items-baseline justify-between gap-3 border-t border-[#eef0f2] py-2 text-[13px] first:border-t-0"
                            >
                              <span className="text-[#637083]">{label}</span>
                              <span className="whitespace-nowrap font-semibold text-[#283343]">{value}</span>
                            </div>
                          ))}
                        </div>
                        <p className="mt-3 rounded-xl bg-[#f5f7f8] p-3 text-xs leading-[18px] text-[#637083]">
                          {summary.currency === "EUR"
                            ? "Montant réel en EUR — aucune conversion nécessaire."
                            : summary.eurEquivalent !== null && summary.eurRate
                              ? `Équivalent reporting : ${formatMoney(summary.eurEquivalent, "EUR")} · taux ${summary.eurRate.rate} · source ${summary.eurRate.source} · ${formatDateTime(summary.eurRate.date)}`
                              : "Équivalent EUR : Donnée indisponible — aucune source de taux officielle configurée."}
                          {summary.incompleteEntryCount > 0 &&
                            ` ${summary.incompleteEntryCount} écriture(s) incomplète(s) signalée(s), sans montant inventé.`}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div role="status" className="mt-4 rounded-2xl bg-white p-8 text-center text-sm text-[#637083]">
                    Aucune écriture au grand livre pour la période et le filtre choisis. Les paiements
                    de test Sandbox ne créent aucune écriture de production.
                  </div>
                )}
                <p className="mt-4 rounded-xl bg-[#f5f7f8] p-3.5 text-xs leading-5 text-[#637083]">
                  <strong className="text-[#283343]">Règle fondamentale :</strong>{" "}
                  l’équivalent EUR ne remplace jamais le montant réel dans la devise
                  d’origine. Les dettes envers les créateurs et les affiliés restent
                  dues dans leur devise d’origine ; l’équivalent EUR sert uniquement à
                  la vue financière globale dans Mansa. Chaque conversion de référence
                  conserve le montant d’origine, le taux utilisé, sa source et sa date.
                </p>
              </section>

              <section
                id="finances-transactions"
                aria-label="Transactions financières Afhub"
                className="rounded-2xl bg-white p-5 shadow-[0_8px_24px_rgba(24,35,52,0.04)]"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold tracking-[-0.04em] text-[#111827]">Transactions</h2>
                    <p className="mt-1 text-xs text-[#8993a2]">
                      Écritures du grand livre Afhub · sélectionnez une ligne pour le détail et l’historique comptable
                    </p>
                  </div>
                  <span className="rounded-full bg-[#f0f2f3] px-3 py-1.5 text-[11px] font-semibold text-[#4b5563]">
                    {total !== null ? `${total} opération(s)` : "—"}
                  </span>
                </div>

                {transactions.length ? (
                  <div className="mt-4 grid items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(280px,0.9fr)]">
                    <div className="min-w-0">
                      <div className="overflow-x-auto rounded-xl border border-[#e5e9ed]">
                        <table className="w-full min-w-[760px] text-left text-[13px]">
                          <caption className="sr-only">Transactions financières Afhub</caption>
                          <thead className="bg-[#f5f7f8] text-xs text-[#637083]">
                            <tr>
                              <th scope="col" className="px-4 py-3 font-medium">Transaction</th>
                              <th scope="col" className="px-4 py-3 font-medium">Date</th>
                              <th scope="col" className="px-4 py-3 font-medium">Montant brut</th>
                              <th scope="col" className="px-4 py-3 font-medium">Frais SASPay</th>
                              <th scope="col" className="px-4 py-3 font-medium">Commission Afhub</th>
                              <th scope="col" className="px-4 py-3 font-medium">Commission affilié</th>
                              <th scope="col" className="px-4 py-3 font-medium">Part créateur</th>
                              <th scope="col" className="px-4 py-3 font-medium">Disponibilité</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#edf0f2]">
                            {transactions.map(tx => (
                              <tr
                                key={tx.paymentId}
                                className={selected?.paymentId === tx.paymentId ? "bg-[#edf7f1]" : "bg-white"}
                              >
                                <th scope="row" className="max-w-[260px] px-4 py-3.5 font-medium">
                                  <button
                                    type="button"
                                    onClick={() => setSelectedId(tx.paymentId)}
                                    aria-pressed={selected?.paymentId === tx.paymentId}
                                    aria-label={`Consulter la transaction ${tx.offerName || tx.paymentId}`}
                                    className="block w-full break-words rounded-md text-left font-semibold text-[#283343] hover:text-[#17683d] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#228353]"
                                  >
                                    {tx.offerName || "Offre Afhub"}
                                  </button>
                                  <span className="mt-0.5 block break-words text-xs font-normal text-[#637083]">
                                    Acheteur : {tx.buyerName || "Non fourni"} · Créateur : {tx.creatorName || tx.creatorId || "Non fourni"}
                                  </span>
                                  <span className="mt-1 block break-all text-[11px] font-normal text-[#8995a4]">
                                    {tx.paymentId} · réf. SASPay {tx.sasPayReference || "Non fourni"}
                                  </span>
                                </th>
                                <td className="whitespace-nowrap px-4 py-3.5 text-[#465568]">
                                  {formatDateTime(tx.confirmedAt)}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3.5 text-[#465568]">
                                  {formatMoney(tx.grossAmount, tx.currency)}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3.5 text-[#465568]">{feeLabel(tx)}</td>
                                <td className="whitespace-nowrap px-4 py-3.5 text-[#465568]">
                                  {formatMoney(tx.afhubCommissionAmount, tx.currency)}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3.5 text-[#465568]">
                                  {tx.affiliateCommissionAmount === null
                                    ? "Donnée indisponible"
                                    : formatMoney(tx.affiliateCommissionAmount, tx.currency)}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3.5 font-semibold text-[#283343]">
                                  {formatMoney(tx.creatorShareAmount, tx.currency)}
                                </td>
                                <td className="px-4 py-3.5">
                                  <AvailabilityBadge status={tx.availabilityStatus} />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <nav aria-label="Pagination" className="mt-4 flex flex-wrap items-center justify-between gap-3">
                        <p role="status" className="text-xs text-[#637083]">
                          Page {data.transactions.page} · {total !== null ? `${total} opération(s)` : "total inconnu"}
                        </p>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="outline"
                            className="rounded-xl"
                            disabled={!hasPrevious || query.isFetching}
                            onClick={() => setPage(p => Math.max(1, p - 1))}
                          >
                            <ChevronLeft className="size-4" aria-hidden="true" /> Précédent
                          </Button>
                          <Button
                            variant="outline"
                            className="rounded-xl"
                            disabled={!hasNext || query.isFetching}
                            onClick={() => setPage(p => p + 1)}
                          >
                            Suivant <ChevronRight className="size-4" aria-hidden="true" />
                          </Button>
                        </div>
                      </nav>
                    </div>
                    {selected && <TransactionDetail tx={selected} />}
                  </div>
                ) : (
                  <div role="status" className="mt-4 rounded-2xl bg-white p-8 text-center text-sm text-[#637083]">
                    Aucune écriture au grand livre pour la période et le filtre choisis.
                  </div>
                )}
              </section>

              <section
                aria-label="Créateurs — engagements financiers"
                className="rounded-2xl bg-white p-5 shadow-[0_8px_24px_rgba(24,35,52,0.04)]"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold tracking-[-0.04em] text-[#111827]">Créateurs</h2>
                    <p className="mt-1 text-xs text-[#8993a2]">
                      Engagements financiers envers les créateurs, par devise d’origine
                    </p>
                  </div>
                  <span className="rounded-full bg-[#f0f2f3] px-3 py-1.5 text-[11px] font-semibold text-[#4b5563]">
                    {creators.length} ligne(s)
                  </span>
                </div>
                {creators.length ? (
                  <div className="mt-4 grid items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(280px,0.9fr)]">
                    <div className="min-w-0 overflow-x-auto rounded-xl border border-[#e5e9ed]">
                      <table className="w-full min-w-[640px] text-left text-[13px]">
                        <caption className="sr-only">Engagements financiers envers les créateurs</caption>
                        <thead className="bg-[#f5f7f8] text-xs text-[#637083]">
                          <tr>
                            <th scope="col" className="px-4 py-3 font-medium">Créateur</th>
                            <th scope="col" className="px-4 py-3 font-medium">Devise</th>
                            <th scope="col" className="px-4 py-3 font-medium">Ventes</th>
                            <th scope="col" className="px-4 py-3 font-medium">En attente</th>
                            <th scope="col" className="px-4 py-3 font-medium">Disponible</th>
                            <th scope="col" className="px-4 py-3 font-medium">Total dû connu</th>
                            <th scope="col" className="px-4 py-3 font-medium">Écritures incomplètes</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#edf0f2]">
                          {creators.map(creator => {
                            const key = `${creator.id}|${creator.currency}`;
                            return (
                              <tr key={key} className={selectedCreator && `${selectedCreator.id}|${selectedCreator.currency}` === key ? "bg-[#edf7f1]" : "bg-white"}>
                                <th scope="row" className="px-4 py-3.5 font-medium">
                                  <button
                                    type="button"
                                    onClick={() => setSelectedCreatorKey(key)}
                                    aria-pressed={selectedCreatorKey === key}
                                    aria-label={`Ouvrir la fiche du créateur ${creator.id}`}
                                    className="font-semibold text-[#283343] hover:text-[#17683d] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#228353]"
                                  >
                                    {creator.id}
                                  </button>
                                </th>
                                <td className="px-4 py-3.5 text-[#465568]">{creator.currency}</td>
                                <td className="px-4 py-3.5 text-[#465568]">{creator.salesCount}</td>
                                <td className="whitespace-nowrap px-4 py-3.5 text-[#465568]">
                                  {formatMoney(creator.pendingAmount, creator.currency)}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3.5 font-semibold text-[#283343]">
                                  {formatMoney(creator.availableAmount, creator.currency)}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3.5 text-[#465568]">
                                  {formatMoney(creator.dueAmount, creator.currency)}
                                </td>
                                <td className="px-4 py-3.5 text-[#465568]">{creator.incompleteEntryCount}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    {selectedCreator && (
                      <aside aria-label="Fiche créateur" className="min-w-0 rounded-2xl bg-white p-5 shadow-sm sm:p-6">
                        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#637083]">Fiche créateur</p>
                        <h3 className="mt-3 break-words text-xl font-bold tracking-tight">{selectedCreator.id}</h3>
                        <p className="mt-2 text-xs text-[#17683d]">Consultation uniquement</p>
                        <dl className="mt-5 space-y-4">
                          {(
                            [
                              ["Devise des opérations", selectedCreator.currency],
                              ["Ventes écriturées", String(selectedCreator.salesCount)],
                              ["Solde en attente (96 h)", formatMoney(selectedCreator.pendingAmount, selectedCreator.currency)],
                              ["Solde disponible", formatMoney(selectedCreator.availableAmount, selectedCreator.currency)],
                              ["Total dû connu", formatMoney(selectedCreator.dueAmount, selectedCreator.currency)],
                              ["Écritures incomplètes", String(selectedCreator.incompleteEntryCount)],
                            ] as [string, string][]
                          ).map(([label, value]) => (
                            <div key={label}>
                              <dt className="text-xs text-[#637083]">{label}</dt>
                              <dd className="mt-1 break-words text-sm font-medium">{value || "Non fourni"}</dd>
                            </div>
                          ))}
                        </dl>
                      </aside>
                    )}
                  </div>
                ) : (
                  <div role="status" className="mt-4 rounded-2xl bg-white p-8 text-center text-sm text-[#637083]">
                    Aucun engagement créateur au grand livre pour la période et le filtre choisis.
                  </div>
                )}
              </section>

              <section
                aria-label="Affiliés — commissions"
                className="rounded-2xl bg-white p-5 shadow-[0_8px_24px_rgba(24,35,52,0.04)]"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold tracking-[-0.04em] text-[#111827]">Affiliés</h2>
                    <p className="mt-1 text-xs text-[#8993a2]">
                      Commissions des affiliés réellement attribués — aucune commission sans attribution
                    </p>
                  </div>
                  <span className="rounded-full bg-[#f0f2f3] px-3 py-1.5 text-[11px] font-semibold text-[#4b5563]">
                    {affiliates.length} ligne(s)
                  </span>
                </div>
                {affiliates.length ? (
                  <div className="mt-4 grid items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(280px,0.9fr)]">
                    <div className="min-w-0 overflow-x-auto rounded-xl border border-[#e5e9ed]">
                      <table className="w-full min-w-[640px] text-left text-[13px]">
                        <caption className="sr-only">Commissions des affiliés</caption>
                        <thead className="bg-[#f5f7f8] text-xs text-[#637083]">
                          <tr>
                            <th scope="col" className="px-4 py-3 font-medium">Affilié</th>
                            <th scope="col" className="px-4 py-3 font-medium">Devise</th>
                            <th scope="col" className="px-4 py-3 font-medium">Ventes attribuées</th>
                            <th scope="col" className="px-4 py-3 font-medium">En attente</th>
                            <th scope="col" className="px-4 py-3 font-medium">Disponible</th>
                            <th scope="col" className="px-4 py-3 font-medium">Total dû connu</th>
                            <th scope="col" className="px-4 py-3 font-medium">Commissions indisponibles</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#edf0f2]">
                          {affiliates.map(affiliate => {
                            const key = `${affiliate.id}|${affiliate.currency}`;
                            return (
                              <tr key={key} className={selectedAffiliate && `${selectedAffiliate.id}|${selectedAffiliate.currency}` === key ? "bg-[#edf7f1]" : "bg-white"}>
                                <th scope="row" className="px-4 py-3.5 font-medium">
                                  <button
                                    type="button"
                                    onClick={() => setSelectedAffiliateKey(key)}
                                    aria-pressed={selectedAffiliateKey === key}
                                    aria-label={`Voir le détail de l’affilié ${affiliate.id}`}
                                    className="font-semibold text-[#283343] hover:text-[#17683d] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#228353]"
                                  >
                                    {affiliate.id}
                                  </button>
                                </th>
                                <td className="px-4 py-3.5 text-[#465568]">{affiliate.currency}</td>
                                <td className="px-4 py-3.5 text-[#465568]">{affiliate.salesCount}</td>
                                <td className="whitespace-nowrap px-4 py-3.5 text-[#465568]">
                                  {formatMoney(affiliate.pendingAmount, affiliate.currency)}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3.5 font-semibold text-[#283343]">
                                  {formatMoney(affiliate.availableAmount, affiliate.currency)}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3.5 text-[#465568]">
                                  {formatMoney(affiliate.dueAmount, affiliate.currency)}
                                </td>
                                <td className="px-4 py-3.5 text-[#465568]">{affiliate.incompleteEntryCount}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    {selectedAffiliate && (
                      <aside aria-label="Détail affilié" className="min-w-0 rounded-2xl bg-white p-5 shadow-sm sm:p-6">
                        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#637083]">Détail affilié</p>
                        <h3 className="mt-3 break-words text-xl font-bold tracking-tight">{selectedAffiliate.id}</h3>
                        <p className="mt-2 text-xs text-[#17683d]">Consultation uniquement</p>
                        <dl className="mt-5 space-y-4">
                          {(
                            [
                              ["Devise des opérations", selectedAffiliate.currency],
                              ["Ventes attribuées", String(selectedAffiliate.salesCount)],
                              ["Commission en attente (96 h)", formatMoney(selectedAffiliate.pendingAmount, selectedAffiliate.currency)],
                              ["Commission disponible", formatMoney(selectedAffiliate.availableAmount, selectedAffiliate.currency)],
                              ["Total dû connu", formatMoney(selectedAffiliate.dueAmount, selectedAffiliate.currency)],
                              ["Commissions indisponibles", String(selectedAffiliate.incompleteEntryCount)],
                            ] as [string, string][]
                          ).map(([label, value]) => (
                            <div key={label}>
                              <dt className="text-xs text-[#637083]">{label}</dt>
                              <dd className="mt-1 break-words text-sm font-medium">{value || "Non fourni"}</dd>
                            </div>
                          ))}
                        </dl>
                        <p className="mt-4 rounded-xl bg-[#f5f7f8] p-3 text-xs leading-5 text-[#637083]">
                          Sans affilié réellement attribué, aucune commission n’est due. Les
                          remboursements ne sont pas activés au lancement ; de futures
                          contre-écritures pourront les représenter sans détruire l’historique.
                        </p>
                      </aside>
                    )}
                  </div>
                ) : (
                  <div role="status" className="mt-4 rounded-2xl bg-white p-8 text-center text-sm text-[#637083]">
                    Aucun affilié attribué au grand livre pour la période et le filtre choisis.
                  </div>
                )}
              </section>

              <section aria-label="Retraits, réserves et rapprochement" className="grid gap-5 xl:grid-cols-3">
                <UnavailableSection
                  title="Retraits"
                  description="Demandes de retrait des créateurs et affiliés — aucune exécution automatique depuis Mansa."
                  icon={WalletCards}
                />
                <UnavailableSection
                  title="Réserves et contrôles financiers"
                  description="Montants bloqués en attente d’examen — aucun montant n’est réservé ou libéré depuis Mansa."
                  icon={ShieldCheck}
                />
                <UnavailableSection
                  title="Rapprochement SASPay"
                  description="Comparaison entre le wallet marchand SASPay, le grand livre Afhub et les paiements confirmés."
                  icon={Scale}
                />
              </section>
            </>
          ) : null}
        </>
      )}
    </MansaShell>
  );
}
