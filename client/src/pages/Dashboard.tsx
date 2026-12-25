import { useState } from "react";
import { Link } from "wouter";
import {
  BarChart3,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  CircleDollarSign,
  FileCheck2,
  Flag,
  Headphones,
  Shield,
  Users,
  WalletCards,
} from "lucide-react";
import MansaShell from "@/components/MansaShell";
import { useAuth } from "@/_core/hooks/useAuth";
import { useAfhubSnapshot } from "@/hooks/useAfhubSnapshot";
import { trpc } from "@/lib/trpc";
import { formatAfhubAmount, formatAfhubDate } from "@/lib/afhub";
import { visibleMetric } from "@/lib/afhub";
import type {
  AfhubClientsPage,
  AfhubPaymentsPage,
  AfhubSnapshot,
} from "../../../shared/afhub";

/**
 * Tableau de bord restauré dans sa disposition initiale (commit 98ece1f) :
 * période, quatre indicateurs, activité de modération, priorités, accès
 * rapides. Aucune donnée de démonstration : chaque indicateur n'affiche une
 * valeur que si une source réelle la fournit, sinon « — » avec l'état de
 * la source. Aucun aperçu d'offres ou de communautés ici : chaque rubrique
 * affiche ses propres informations sur sa page dédiée.
 */

type DashboardPeriod = "Aujourd’hui" | "Cette semaine" | "Ce mois";

const PERIODS: DashboardPeriod[] = ["Aujourd’hui", "Cette semaine", "Ce mois"];

function formatPeriodDate(date: Date) {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

function getPeriodRange(period: DashboardPeriod) {
  const today = new Date();
  if (period === "Aujourd’hui")
    return `Aujourd’hui, ${formatPeriodDate(today)}`;
  if (period === "Cette semaine") {
    const monday = new Date(today);
    monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
    return `${formatPeriodDate(monday)} - ${formatPeriodDate(today)}`;
  }
  return `${formatPeriodDate(new Date(today.getFullYear(), today.getMonth(), 1))} - ${formatPeriodDate(today)}`;
}

function periodStart(period: DashboardPeriod): Date {
  const now = new Date();
  if (period === "Aujourd’hui")
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (period === "Cette semaine") {
    const monday = new Date(now);
    monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    monday.setHours(0, 0, 0, 0);
    return monday;
  }
  return new Date(now.getFullYear(), now.getMonth(), 1);
}

function inPeriod(
  value: string | null | undefined,
  start: Date,
  endExclusive: Date
) {
  if (!value) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date >= start && date < endExclusive;
}

function formatCount(value: number) {
  return new Intl.NumberFormat("fr-FR").format(value);
}

function formatMoneyByCurrency(
  payments: AfhubPaymentsPage["items"],
  start: Date,
  endExclusive: Date
): string | null {
  const totals = new Map<string, number>();
  for (const payment of payments) {
    if (payment.status !== "success" || payment.amount === null) continue;
    const dateValue = payment.confirmedAt || payment.createdAt;
    if (!inPeriod(dateValue, start, endExclusive)) continue;
    const currency = (payment.currency || "").trim().toUpperCase();
    if (!currency) continue;
    totals.set(currency, (totals.get(currency) ?? 0) + payment.amount);
  }
  if (!totals.size) return null;
  return Array.from(totals.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, amount]) =>
      `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 6 }).format(amount)} ${currency}`
    )
    .join(" · ");
}

type MetricState = {
  value: string;
  footnote: string;
};

function MetricCard({
  label,
  value,
  footnote,
  icon: Icon,
  dark = false,
  accent = "green",
}: {
  label: string;
  value: string;
  footnote: string;
  icon: typeof CircleDollarSign;
  dark?: boolean;
  accent?: "green" | "red";
}) {
  return (
    <div
      className={`rounded-2xl p-5 ${dark ? "bg-[#242729] text-white" : "bg-white text-[#172033] shadow-[0_8px_24px_rgba(24,35,52,0.04)]"}`}
    >
      <div className="flex items-start justify-between gap-3">
        <span
          className={`text-sm ${dark ? "text-white/65" : "text-[#697586]"}`}
        >
          {label}
        </span>
        <span
          className={`flex size-10 items-center justify-center rounded-xl ${dark ? "bg-white/10 text-white" : "bg-[#f3f5f6] text-[#253044]"}`}
        >
          <Icon className="size-5" aria-hidden="true" />
        </span>
      </div>
      <div className="mt-5 text-[30px] font-bold tracking-[-0.06em]">
        {value}
      </div>
      <div
        className={`mt-2 text-xs font-semibold ${accent === "red" ? "text-[#e25555]" : "text-[#22a45d]"}`}
      >
        <span className={`font-normal ${dark ? "text-white/45" : "text-[#98a2b3]"}`}>
          {footnote}
        </span>
      </div>
    </div>
  );
}

function QuickAction({
  icon: Icon,
  label,
  count,
  tone,
  href,
}: {
  icon: typeof FileCheck2;
  label: string;
  count?: string;
  tone: "amber" | "green" | "gray" | "dark";
  href?: string;
}) {
  const styles = {
    amber: "bg-[#fff7e8] text-[#bb7d16]",
    green: "bg-[#effaf3] text-[#1c9256]",
    gray: "bg-[#f0f2f3] text-[#475569]",
    dark: "bg-[#242729] text-white",
  };
  const className = `flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold ${styles[tone]}`;
  const content = (
    <>
      <Icon className="size-4" aria-hidden="true" />
      {label}
      {count && (
        <span className="rounded-full bg-white/70 px-1.5 py-0.5 text-[10px]">
          {count}
        </span>
      )}
    </>
  );
  if (!href)
    return (
      <span className={`${className} cursor-not-allowed opacity-55`} aria-disabled="true">
        {content}
      </span>
    );
  return (
    <Link href={href} className={className}>
      {content}
    </Link>
  );
}

function PriorityRow({
  tone,
  title,
  subtitle,
  count,
  status,
}: {
  tone: "red" | "amber" | "gray";
  title: string;
  subtitle: string;
  count: string;
  status: string;
}) {
  const colors = {
    red: "bg-[#fff0f0] text-[#db4b4b]",
    amber: "bg-[#fff7e8] text-[#c78b2b]",
    gray: "bg-[#f0f2f3] text-[#4b5563]",
  };
  return (
    <div className="flex items-center gap-3 py-4">
      <div
        className={`flex size-9 shrink-0 items-center justify-center rounded-full ${colors[tone]}`}
      >
        <span className="text-sm font-bold" aria-hidden="true">
          {tone === "red" ? "!" : tone === "amber" ? "⚑" : "▣"}
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-[#283343]">{title}</p>
        <p className="mt-0.5 truncate text-[11px] text-[#929ba7]">{subtitle}</p>
      </div>
      <span className="text-sm font-bold text-[#283343]">{count}</span>
      <span
        className={`rounded-full px-3 py-1.5 text-[11px] font-semibold ${colors[tone]}`}
      >
        {status}
      </span>
    </div>
  );
}

type ChartRange = "6 derniers jours" | "30 derniers jours";

export default function Dashboard() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [period, setPeriod] = useState<DashboardPeriod>("Ce mois");
  const [periodMenuOpen, setPeriodMenuOpen] = useState(false);
  const [chartRange, setChartRange] = useState<ChartRange>("6 derniers jours");
  const [chartMenuOpen, setChartMenuOpen] = useState(false);

  const snapshotQuery = useAfhubSnapshot();
  const snapshot: AfhubSnapshot | undefined = snapshotQuery.data;

  // Vrais paiements confirmés (canal interne signé) : seule source réelle
  // pour « Argent généré ». Lecture seule, aucune écriture.
  const paymentsQuery = trpc.afhub.payments.useQuery(
    { page: 1, pageSize: 100, q: "", status: "success" },
    {
      enabled: isAdmin,
      retry: false,
      staleTime: 60_000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
    }
  );
  const payments: AfhubPaymentsPage | undefined = paymentsQuery.data;

  // Vrais profils clients (canal interne signé) : source réelle pour
  // « Utilisateurs actifs ». Le total serveur fait foi quand il est fourni.
  const usersQuery = trpc.afhub.users.useQuery(
    { page: 1, pageSize: 100, q: "" },
    {
      enabled: isAdmin,
      retry: false,
      staleTime: 60_000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
    }
  );
  const clients: AfhubClientsPage | undefined = usersQuery.data;

  const start = periodStart(period);
  const endExclusive = new Date(start.getFullYear(), start.getMonth() + 1, 1);
  // « Ce mois » couvre le mois civil complet de la période sélectionnée ;
  // pour « Aujourd'hui » et « Cette semaine », fin au lendemain de la fin
  // de semaine est bornée par la date du jour dans les données réelles.
  const rangeEnd =
    period === "Ce mois"
      ? endExclusive
      : new Date(Date.now() + 24 * 60 * 60 * 1000);

  // --- Indicateur : Argent généré ---
  let moneyMetric: MetricState = {
    value: "—",
    footnote: "Source paiements non disponible",
  };
  if (payments) {
    if (payments.state === "visible") {
      const formatted = formatMoneyByCurrency(
        payments.items,
        start,
        rangeEnd
      );
      moneyMetric = formatted
        ? {
            value: formatted,
            footnote: `Paiements confirmés · ${getPeriodRange(period)}`,
          }
        : {
            value: "—",
            footnote:
              payments.items.length > 0
                ? `Aucun paiement confirmé sur ${getPeriodRange(period)}`
                : "Aucun paiement confirmé visible",
          };
    } else {
      moneyMetric = {
        value: "—",
        footnote:
          payments.state === "not_configured"
            ? "Canal paiements non configuré"
            : "Paiements indisponibles pour le moment",
      };
    }
  } else if (paymentsQuery.isLoading) {
    moneyMetric = { value: "…", footnote: "Lecture des paiements…" };
  }

  // --- Indicateur : Utilisateurs actifs ---
  let usersMetric: MetricState = {
    value: "—",
    footnote: "Source profils non disponible",
  };
  if (clients) {
    if (clients.state === "visible") {
      const active = clients.items.filter(
        item => item.status === "Actif"
      ).length;
      const total =
        clients.total !== null
          ? `${formatCount(clients.total)} profil(s) au total`
          : `${formatCount(active)} actif(s) sur la page lue`;
      usersMetric = {
        value: formatCount(active),
        footnote: `Profils clients actifs · ${total}`,
      };
    } else {
      usersMetric = {
        value: "—",
        footnote:
          clients.state === "not_configured"
            ? "Canal profils non configuré"
            : "Profils indisponibles pour le moment",
      };
    }
  } else if (usersQuery.isLoading) {
    usersMetric = { value: "…", footnote: "Lecture des profils…" };
  }

  // --- Indicateur : Vérifications à traiter ---
  // Aucune source de demandes de vérification n'est raccordée : l'emplacement
  // initial est conservé, sans aucun chiffre inventé.
  const verificationsMetric: MetricState = {
    value: "—",
    footnote: "Aucune source de vérification raccordée",
  };

  // --- Indicateur : Revenus des créateurs ---
  // Aucune ventilation par créateur n'est fournie par Afhub pour le moment :
  // l'emplacement initial est conservé, sans chiffre fictif.
  const creatorMetric: MetricState = {
    value: "—",
    footnote: "Ventilation par créateur non disponible",
  };

  const isRefreshing =
    snapshotQuery.isFetching ||
    paymentsQuery.isFetching ||
    usersQuery.isFetching;

  function refreshAll() {
    void snapshotQuery.refetch();
    void paymentsQuery.refetch();
    void usersQuery.refetch();
  }

  // --- Graphique d'activité de modération ---
  // Source réelle disponible la plus proche : paiements confirmés par jour.
  // Sans paiement visible, le graphique reste vide plutôt qu'inventé.
  const chartDays = chartRange === "6 derniers jours" ? 6 : 30;
  const chartBuckets: { label: string; count: number }[] = [];
  {
    const now = new Date();
    const counts = new Array<number>(chartDays).fill(0);
    const items = payments?.state === "visible" ? payments.items : [];
    for (const payment of items) {
      const raw = payment.confirmedAt || payment.createdAt;
      if (!raw) continue;
      const date = new Date(raw);
      if (Number.isNaN(date.getTime())) continue;
      const dayDiff = Math.floor(
        (new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() -
          new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()) /
          (24 * 60 * 60 * 1000)
      );
      if (dayDiff >= 0 && dayDiff < chartDays)
        counts[chartDays - 1 - dayDiff] += 1;
    }
    const max = Math.max(...counts, 0);
    for (let index = 0; index < chartDays; index += 1) {
      const day = new Date(now);
      day.setDate(now.getDate() - (chartDays - 1 - index));
      const label =
        chartRange === "6 derniers jours"
          ? new Intl.DateTimeFormat("fr-FR", { weekday: "short" }).format(day)
          : `S${Math.floor(index / 5) + 1}`;
      chartBuckets.push({
        label,
        count: counts[index],
      });
    }
    void max;
  }
  const chartMax = Math.max(...chartBuckets.map(bucket => bucket.count), 0);
  const chartHasData =
    payments?.state === "visible" &&
    chartBuckets.some(bucket => bucket.count > 0);
  const chartLabels =
    chartRange === "6 derniers jours"
      ? chartBuckets.map(bucket => bucket.label)
      : ["S1", "S2", "S3", "S4", "S5", "S6"];
  const chartHeights =
    chartRange === "6 derniers jours"
      ? chartBuckets.map(bucket =>
          chartMax > 0 ? Math.max(4, Math.round((bucket.count / chartMax) * 100)) : 0
        )
      : ["S1", "S2", "S3", "S4", "S5", "S6"].map((_, weekIndex) => {
          const week = chartBuckets.slice(weekIndex * 5, weekIndex * 5 + 5);
          const total = week.reduce((sum, bucket) => sum + bucket.count, 0);
          return chartMax > 0
            ? Math.max(4, Math.round((total / Math.max(chartMax * 5, 1)) * 100))
            : 0;
        });

  const visibleOffers = snapshot
    ? visibleMetric(snapshot.resources.offers)
    : "—";
  const visibleCommunities = snapshot
    ? visibleMetric(snapshot.resources.communities)
    : "—";
  const visiblePayments = snapshot
    ? visibleMetric(snapshot.resources.payments)
    : "—";

  return (
    <MansaShell
      title="Dashboard de modération"
      description="Supervisez l’activité de Mansa en un coup d’œil."
      query={snapshotQuery}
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
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-2" role="group" aria-label="Période">
              {PERIODS.map(option => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={period === option}
                  onClick={() => {
                    setPeriod(option);
                    setPeriodMenuOpen(false);
                  }}
                  className={`rounded-full px-4 py-2 text-xs font-semibold shadow-sm transition ${period === option ? "bg-[#6e7479] text-white" : "bg-white text-[#273142] hover:bg-[#f6f7f8]"}`}
                >
                  {option}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={refreshAll}
                disabled={isRefreshing}
                className="flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-xs font-semibold text-[#273142] shadow-sm disabled:opacity-60"
              >
                {isRefreshing ? "Actualisation…" : "Actualiser"}
              </button>
              <div className="relative">
                <button
                  type="button"
                  aria-expanded={periodMenuOpen}
                  onClick={() => setPeriodMenuOpen(open => !open)}
                  className="flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-xs font-semibold text-[#273142] shadow-sm"
                >
                  <CalendarDays className="size-3.5" aria-hidden="true" />
                  {getPeriodRange(period)}
                  <ChevronDown className="size-3.5" aria-hidden="true" />
                </button>
                {periodMenuOpen && (
                  <div className="absolute right-0 z-20 mt-2 w-48 rounded-xl border border-[#e7eaed] bg-white p-1.5 shadow-xl">
                    {PERIODS.map(option => (
                      <button
                        key={option}
                        type="button"
                        onClick={() => {
                          setPeriod(option);
                          setPeriodMenuOpen(false);
                        }}
                        className="w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-[#f5f6f7]"
                      >
                        {option}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <section
            aria-label="Indicateurs clés"
            className="grid gap-4 xl:grid-cols-4"
          >
            <MetricCard
              dark
              label="Argent généré"
              value={moneyMetric.value}
              footnote={moneyMetric.footnote}
              icon={CircleDollarSign}
            />
            <MetricCard
              label="Utilisateurs actifs"
              value={usersMetric.value}
              footnote={usersMetric.footnote}
              icon={Users}
            />
            <MetricCard
              label="Vérifications à traiter"
              value={verificationsMetric.value}
              footnote={verificationsMetric.footnote}
              icon={FileCheck2}
              accent="red"
            />
            <MetricCard
              label="Revenus des créateurs"
              value={creatorMetric.value}
              footnote={creatorMetric.footnote}
              icon={Users}
            />
          </section>

          <section className="grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
            <div className="rounded-2xl bg-white p-5 shadow-[0_8px_24px_rgba(24,35,52,0.04)]">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold tracking-[-0.04em] text-[#111827]">
                    Activité de modération
                  </h2>
                  <p className="mt-1 text-xs text-[#8993a2]">
                    Paiements confirmés Afhub sur la période
                  </p>
                </div>
                <div className="relative">
                  <button
                    type="button"
                    aria-expanded={chartMenuOpen}
                    onClick={() => setChartMenuOpen(open => !open)}
                    className="flex items-center gap-1 rounded-full bg-[#f4f6f7] px-3 py-2 text-xs font-semibold text-[#425066]"
                  >
                    {chartRange}
                    <ChevronDown className="size-3.5" aria-hidden="true" />
                  </button>
                  {chartMenuOpen && (
                    <div className="absolute right-0 z-20 mt-2 w-44 rounded-xl border border-[#e7eaed] bg-white p-1.5 shadow-xl">
                      {(["6 derniers jours", "30 derniers jours"] as const).map(
                        range => (
                          <button
                            key={range}
                            type="button"
                            onClick={() => {
                              setChartRange(range);
                              setChartMenuOpen(false);
                            }}
                            className="w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-[#f5f6f7]"
                          >
                            {range}
                          </button>
                        )
                      )}
                    </div>
                  )}
                </div>
              </div>
              {chartHasData ? (
                <div className="mt-8 flex h-[205px] items-end gap-4 border-b border-[#edf0f2] px-4 sm:gap-8">
                  <div className="flex h-full flex-col justify-between py-1 text-[10px] text-[#9aa3af]">
                    <span>{chartMax}</span>
                    <span>{Math.round(chartMax * 0.75)}</span>
                    <span>{Math.round(chartMax * 0.5)}</span>
                    <span>{Math.round(chartMax * 0.25)}</span>
                    <span>0</span>
                  </div>
                  <div className="flex h-full flex-1 items-end justify-around gap-3 pb-0">
                    {chartHeights.map((height, index) => (
                      <div
                        key={`${chartLabels[index]}-${index}`}
                        className="flex h-full flex-1 flex-col justify-end"
                      >
                        <div
                          className="mx-auto w-full max-w-[56px] rounded-t-xl bg-[#4a4c4e]"
                          style={{ height: `${height}%` }}
                        />
                        <span className="mt-3 text-center text-xs text-[#7d8795]">
                          {chartLabels[index]}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div
                  role="status"
                  className="mt-8 flex h-[205px] items-center justify-center rounded-xl border border-dashed border-[#dfe5e9] px-4 text-center text-sm leading-6 text-[#637083]"
                >
                  {payments?.state === "visible"
                    ? "Aucun paiement confirmé sur cette période pour le moment."
                    : payments?.state === "not_configured"
                      ? "Canal paiements non configuré : l’activité ne peut pas encore être lue."
                      : payments?.state === "unavailable"
                        ? "Paiements indisponibles pour le moment."
                        : "Lecture des paiements en cours…"}
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-white p-5 shadow-[0_8px_24px_rgba(24,35,52,0.04)]">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold tracking-[-0.04em] text-[#111827]">
                  Priorités
                </h2>
                <Link
                  href="/reports"
                  className="flex items-center gap-1 text-xs font-semibold text-[#758196] hover:text-[#273142]"
                >
                  Tout voir <ChevronRight className="size-3.5" aria-hidden="true" />
                </Link>
              </div>
              <div className="mt-5 divide-y divide-[#eef0f2]">
                <PriorityRow
                  tone="amber"
                  title="Vérifications"
                  subtitle="Dossiers de vérification"
                  count={verificationsMetric.value}
                  status="Source non raccordée"
                />
                <PriorityRow
                  tone="gray"
                  title="Paiements"
                  subtitle="Paiements Afhub visibles"
                  count={visiblePayments}
                  status={
                    payments?.state === "visible"
                      ? `${payments.items.length} confirmé(s) lu(s)`
                      : "Source non disponible"
                  }
                />
                <PriorityRow
                  tone="gray"
                  title="Offres et communautés"
                  subtitle="Lignes visibles Afhub"
                  count={`${visibleOffers} · ${visibleCommunities}`}
                  status="Voir les rubriques"
                />
              </div>
              <p className="mt-4 text-xs leading-5 text-[#8993a2]">
                Les priorités sans source réelle sont indiquées comme non
                raccordées, sans compteur inventé.
              </p>
            </div>
          </section>

          <section className="rounded-2xl bg-white p-5 shadow-[0_8px_24px_rgba(24,35,52,0.04)]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold tracking-[-0.04em] text-[#111827]">
                  Accès rapides
                </h2>
                <p className="mt-1 text-xs text-[#8993a2]">
                  Ouvrez les espaces opérationnels prioritaires.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <QuickAction
                  icon={FileCheck2}
                  label="Vérifications"
                  count={verificationsMetric.value}
                  tone="amber"
                  href="/verifications"
                />
                <QuickAction
                  icon={Flag}
                  label="Signalements"
                  tone="gray"
                  href="/reports"
                />
                <QuickAction
                  icon={WalletCards}
                  label="Paiements"
                  count={visiblePayments}
                  tone="dark"
                  href="/payments"
                />
                <QuickAction
                  icon={Shield}
                  label="Sécurité & audit"
                  tone="gray"
                />
                <QuickAction
                  icon={BarChart3}
                  label="Statistiques"
                  tone="green"
                />
                <QuickAction
                  icon={Headphones}
                  label="Support client"
                  tone="dark"
                  href="/support"
                />
              </div>
            </div>
            <p className="mt-4 text-xs leading-5 text-[#8993a2]">
              Dernière lecture Afhub :{" "}
              {snapshot
                ? formatAfhubDate(snapshot.checkedAt, true)
                : "non disponible"}
              . Les montants sont additionnés par devise uniquement, sans
              total multidevise.
            </p>
          </section>
        </>
      )}
    </MansaShell>
  );
}
