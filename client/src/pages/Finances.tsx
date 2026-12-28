import { useMemo, useState } from "react";
import {
  AlertCircle,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Clock,
  Eye,
  Flag,
  HandCoins,
  Landmark,
  LoaderCircle,
  Scale,
  RefreshCw,
  Search,
  ShieldCheck,
  TrendingUp,
  UserRound,
  Users,
  WalletCards,
  X,
} from "lucide-react";
import MansaShell from "@/components/MansaShell";
import { Button } from "@/components/ui/button";

/**
 * Maquette visuelle de la future page Finances.
 *
 * Aucun développement fonctionnel : aucun appel API, aucune source Afhub,
 * aucune action financière. Les montants sont des données d’illustration
 * destinées à valider la présentation. Dans la page réelle, chaque
 * indicateur ne montrera une valeur que si une source réelle la fournit.
 * Les montants consolidés en EUR sont des équivalents de reporting :
 * chaque dette reste due dans sa devise d’origine.
 */

const PERIODS = ["Aujourd’hui", "Cette semaine", "Ce mois", "30 derniers jours"] as const;
const PERIOD_RANGES: Record<(typeof PERIODS)[number], string> = {
  "Aujourd’hui": "Aujourd’hui, 28 déc. 2026",
  "Cette semaine": "22 – 28 déc. 2026",
  "Ce mois": "1 – 28 déc. 2026",
  "30 derniers jours": "29 nov. – 28 déc. 2026",
};

function MetricCard({
  label,
  value,
  footnote,
  footnoteAccent,
  icon: Icon,
  dark = false,
}: {
  label: string;
  value: string;
  footnote: string;
  footnoteAccent?: string;
  icon: typeof CircleDollarSign;
  dark?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl p-5 ${dark ? "bg-[#242729] text-white" : "bg-white text-[#172033] shadow-[0_8px_24px_rgba(24,35,52,0.04)]"}`}
    >
      <div className="flex items-start justify-between gap-3">
        <span className={`text-sm ${dark ? "text-white/65" : "text-[#697586]"}`}>
          {label}
        </span>
        <span
          className={`flex size-10 items-center justify-center rounded-xl ${dark ? "bg-white/10 text-white" : "bg-[#f3f5f6] text-[#253044]"}`}
        >
          <Icon className="size-5" aria-hidden="true" />
        </span>
      </div>
      <div className="mt-5 text-[30px] font-bold tracking-[-0.06em]">{value}</div>
      <div
        className={`mt-2 text-xs ${dark ? "text-white/45" : "text-[#98a2b3]"}`}
      >
        {footnoteAccent && (
          <span className="font-semibold text-[#22a45d]">{footnoteAccent}</span>
        )}
        {footnoteAccent ? ` · ${footnote}` : footnote}
      </div>
    </div>
  );
}

type MockStatus = "success" | "pending" | "failed";

const STATUS_LABELS: Record<MockStatus, string> = {
  success: "Confirmé",
  pending: "En attente",
  failed: "Échoué",
};

function StatusBadge({ status }: { status: MockStatus }) {
  const styles =
    status === "success"
      ? "bg-[#e9f7ee] text-[#17683d]"
      : status === "failed"
        ? "bg-[#fff2ef] text-[#9d382b]"
        : "bg-[#fff6e7] text-[#875814]";
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${styles}`}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}

type MockTransaction = {
  id: string;
  offer: string;
  buyer: string;
  creator: string;
  sasPayReference: string;
  date: string;
  time: string;
  currency: "EUR" | "XAF" | "XOF";
  amount: string;
  sasPayFee: string;
  afhubCommission: string;
  affiliateCommission: string;
  creatorShare: string;
  status: MockStatus;
  history: { title: string; detail: string; done: boolean }[];
};

const MOCK_TRANSACTIONS: MockTransaction[] = [
  {
    id: "tx_8f42c1",
    offer: "Formation « Vendre en ligne »",
    buyer: "Non fourni",
    creator: "Studio Mara",
    sasPayReference: "sp_9917",
    date: "28 déc. 2026",
    time: "14:32",
    currency: "XAF",
    amount: "19 023 XAF",
    sasPayFee: "476 XAF",
    afhubCommission: "1 902 XAF",
    affiliateCommission: "—",
    creatorShare: "16 645 XAF",
    status: "success",
    history: [
      { title: "Paiement confirmé et reçu dans le wallet", detail: "19 023 XAF · 28 déc. 2026, 14:32", done: true },
      { title: "Frais SASPay prélevés", detail: "476 XAF à charge du créateur", done: true },
      { title: "Commission Afhub affectée", detail: "1 902 XAF · 10 % du brut", done: true },
      { title: "Dette créateur en attente", detail: "16 645 XAF · disponible après 96 h", done: false },
    ],
  },
  {
    id: "tx_71ab04",
    offer: "E-book « Finances personnelles »",
    buyer: "Non fourni",
    creator: "Johan D.",
    sasPayReference: "sp_8841",
    date: "28 déc. 2026",
    time: "11:07",
    currency: "EUR",
    amount: "29,00 EUR",
    sasPayFee: "1,45 EUR",
    afhubCommission: "2,90 EUR",
    affiliateCommission: "5,22 EUR",
    creatorShare: "19,43 EUR",
    status: "success",
    history: [
      { title: "Paiement confirmé et reçu dans le wallet", detail: "29,00 EUR · 28 déc. 2026, 11:07", done: true },
      { title: "Frais SASPay prélevés", detail: "1,45 EUR à charge du créateur", done: true },
      { title: "Commission Afhub affectée", detail: "2,90 EUR · 10 % du brut", done: true },
      { title: "Commission affilié affectée", detail: "5,22 EUR à l’affilié attribué", done: true },
      { title: "Dette créateur en attente", detail: "19,43 EUR · disponible après 96 h", done: false },
    ],
  },
  {
    id: "tx_3c9d77",
    offer: "Masterclass « Contenu créatif »",
    buyer: "Non fourni",
    creator: "Atelier Koa",
    sasPayReference: "sp_7702",
    date: "27 déc. 2026",
    time: "18:45",
    currency: "XOF",
    amount: "10 000 XOF",
    sasPayFee: "500 XOF",
    afhubCommission: "1 000 XOF",
    affiliateCommission: "2 700 XOF",
    creatorShare: "5 800 XOF",
    status: "pending",
    history: [
      { title: "Paiement reçu, en attente de confirmation", detail: "10 000 XOF · 27 déc. 2026, 18:45", done: false },
    ],
  },
  {
    id: "tx_55e012",
    offer: "Pack « Photo pro »",
    buyer: "Non fourni",
    creator: "Studio Mara",
    sasPayReference: "sp_6610",
    date: "27 déc. 2026",
    time: "09:15",
    currency: "EUR",
    amount: "49,00 EUR",
    sasPayFee: "2,45 EUR",
    afhubCommission: "4,90 EUR",
    affiliateCommission: "—",
    creatorShare: "—",
    status: "failed",
    history: [
      { title: "Paiement échoué", detail: "49,00 EUR · 27 déc. 2026, 09:15 · aucune dette créée", done: false },
    ],
  },
];

const BALANCES = [
  {
    currency: "EUR",
    badge: "Référence",
    badgeTone: "bg-[#e9f7ee] text-[#17683d]",
    rows: [
      ["Fonds créateurs en attente", "812,40 EUR"],
      ["Fonds créateurs disponibles", "3 104,20 EUR"],
      ["Fonds affiliés dus", "486,00 EUR"],
      ["Retraits en cours", "214,80 EUR"],
      ["Réserves actives", "150,00 EUR"],
    ] as [string, string][],
    equivalent: "Montant réel en EUR — aucune conversion nécessaire.",
  },
  {
    currency: "XAF",
    badge: "Cameroun · Gabon · Congo…",
    badgeTone: "bg-[#f0f2f3] text-[#4b5563]",
    rows: [
      ["Fonds créateurs en attente", "1 240 000 XAF"],
      ["Fonds créateurs disponibles", "4 380 500 XAF"],
      ["Fonds affiliés dus", "612 000 XAF"],
      ["Retraits en cours", "298 500 XAF"],
      ["Réserves actives", "175 000 XAF"],
    ] as [string, string][],
    equivalent: "Équivalent reporting : ≈ 10 516,00 € · taux, source et date conservés avec la conversion.",
  },
  {
    currency: "XOF",
    badge: "Bénin · Sénégal · Côte d’Ivoire…",
    badgeTone: "bg-[#f0f2f3] text-[#4b5563]",
    rows: [
      ["Fonds créateurs en attente", "540 000 XOF"],
      ["Fonds créateurs disponibles", "1 699 000 XOF"],
      ["Fonds affiliés dus", "286 000 XOF"],
      ["Retraits en cours", "129 000 XOF"],
      ["Réserves actives", "80 000 XOF"],
    ] as [string, string][],
    equivalent: "Équivalent reporting : ≈ 4 167,00 € · taux, source et date conservés avec la conversion.",
  },
];

const CHART_BARS = [
  { label: "lun.", sales: 38, commission: 4 },
  { label: "mar.", sales: 56, commission: 6 },
  { label: "mer.", sales: 44, commission: 5 },
  { label: "jeu.", sales: 71, commission: 7 },
  { label: "ven.", sales: 88, commission: 9 },
  { label: "sam.", sales: 63, commission: 6 },
];

const SHARES = {
  sales: [
    { currency: "XAF", value: "19 845 000 XAF", width: 62, tone: "bg-[#228353]" },
    { currency: "EUR", value: "13 050,00 EUR", width: 27, tone: "bg-[#4a7ddb]" },
    { currency: "XOF", value: "3 920 000 XOF", width: 11, tone: "bg-[#e0a53c]" },
  ],
  commissions: [
    { currency: "XAF", value: "1 984 500 XAF", width: 60, tone: "bg-[#228353]" },
    { currency: "EUR", value: "1 305,00 EUR", width: 28, tone: "bg-[#4a7ddb]" },
    { currency: "XOF", value: "392 000 XOF", width: 12, tone: "bg-[#e0a53c]" },
  ],
};

const MOCK_CREATORS = [
  {
    id: "creator-studio-mara",
    name: "Studio Mara",
    currency: "XAF",
    sales: "8 412 000 XAF",
    commissions: "841 200 XAF",
    pending: "620 000 XAF",
    available: "2 140 500 XAF",
    reserved: "175 000 XAF",
    withdrawals: "1",
    withdrawn: "3 900 000 XAF",
    history: [
      { title: "Formation « Vendre en ligne »", detail: "19 023 XAF · 28 déc. 2026 · part créateur 16 645 XAF", done: true },
      { title: "Solde en attente", detail: "620 000 XAF · passage aux disponibles après 96 h, sous réserve des contrôles", done: false },
      { title: "Retrait en cours chez le prestataire", detail: "298 500 XAF réservés · en attente de confirmation SASPay", done: false },
      { title: "Réserve active", detail: "175 000 XAF · motif et historique consultables dans la section Réserves", done: false },
    ],
  },
  {
    id: "creator-johan-d",
    name: "Johan D.",
    currency: "EUR",
    sales: "4 860,00 EUR",
    commissions: "486,00 EUR",
    pending: "812,40 EUR",
    available: "3 104,20 EUR",
    reserved: "150,00 EUR",
    withdrawals: "0",
    withdrawn: "0,00 EUR",
    history: [
      { title: "E-book « Finances personnelles »", detail: "29,00 EUR · 28 déc. 2026 · part créateur 19,43 EUR", done: true },
      { title: "Solde disponible", detail: "3 104,20 EUR · retirable sur demande manuelle", done: true },
    ],
  },
  {
    id: "creator-atelier-koa",
    name: "Atelier Koa",
    currency: "XOF",
    sales: "1 250 000 XOF",
    commissions: "125 000 XOF",
    pending: "540 000 XOF",
    available: "1 699 000 XOF",
    reserved: "80 000 XOF",
    withdrawals: "2",
    withdrawn: "760 000 XOF",
    history: [
      { title: "Masterclass « Contenu créatif »", detail: "10 000 XOF · 27 déc. 2026 · paiement en attente de confirmation", done: false },
      { title: "Solde disponible", detail: "1 699 000 XOF", done: true },
    ],
  },
];

const MOCK_AFFILIATES = [
  {
    id: "affiliate-sara-b",
    name: "Sara B.",
    attributedSales: "46",
    generated: "612 000 XAF",
    pending: "128 000 XAF",
    available: "384 000 XAF",
    cancelled: "18 000 XAF",
    withdrawn: "298 000 XAF",
    due: "214 000 XAF",
    sales: [
      { offer: "E-book « Finances personnelles »", detail: "29,00 EUR · 28 déc. 2026 · commission affilié 5,22 EUR", done: true },
      { offer: "Masterclass « Contenu créatif »", detail: "10 000 XOF · 27 déc. 2026 · commission affilié 2 700 XOF", done: false },
    ],
  },
  {
    id: "affiliate-karim-t",
    name: "Karim T.",
    attributedSales: "12",
    generated: "486,00 EUR",
    pending: "96,00 EUR",
    available: "240,00 EUR",
    cancelled: "0,00 EUR",
    withdrawn: "150,00 EUR",
    due: "240,00 EUR",
    sales: [
      { offer: "Pack « Photo pro »", detail: "49,00 EUR · 27 déc. 2026 · paiement échoué, aucune commission", done: false },
    ],
  },
];

const MOCK_WITHDRAWALS = [
  { id: "wd_1042", beneficiary: "Studio Mara", type: "Créateur", amount: "298 500 XAF", method: "Orange Money ·•• 42", requestedAt: "28 déc. 2026, 09:41", status: "En cours chez le prestataire", tone: "bg-[#fff6e7] text-[#875814]", reference: "po_7781 (en attente de confirmation)" },
  { id: "wd_1041", beneficiary: "Sara B.", type: "Affilié", amount: "96 000 XAF", method: "MTN MoMo ·•• 07", requestedAt: "27 déc. 2026, 16:20", status: "En attente de traitement", tone: "bg-[#f0f2f3] text-[#4b5563]", reference: "Non fourni" },
  { id: "wd_1038", beneficiary: "Atelier Koa", type: "Créateur", amount: "129 000 XOF", method: "Wave ·•• 19", requestedAt: "26 déc. 2026, 12:03", status: "Confirmé", tone: "bg-[#e9f7ee] text-[#17683d]", reference: "po_7710" },
  { id: "wd_1035", beneficiary: "Karim T.", type: "Affilié", amount: "214,80 EUR", method: "Virement ·•• 31", requestedAt: "25 déc. 2026, 10:15", status: "Rejeté ou échoué", tone: "bg-[#fff2ef] text-[#9d382b]", reference: "po_7644" },
] as const;

const MOCK_RESERVES = [
  { beneficiary: "Studio Mara", amount: "175 000 XAF", motif: "Contrôle de risque — vente supérieure au seuil individuel", start: "27 déc. 2026", review: "10 janv. 2027", status: "Active", tone: "bg-[#fff6e7] text-[#875814]", history: "Créée le 27 déc. 2026 · en attente d’examen" },
  { beneficiary: "Johan D.", amount: "150,00 EUR", motif: "Vérification KYC en cours (seuil 300 € équivalent)", start: "26 déc. 2026", review: "9 janv. 2027", status: "Active", tone: "bg-[#fff6e7] text-[#875814]", history: "Créée le 26 déc. 2026 · justification demandée" },
] as const;

const MOCK_RECONCILIATION = [
  { label: "Paiement confirmé — Formation « Vendre en ligne »", wallet: "19 023 XAF reçus", ledger: "19 023 XAF écriturés", status: "Rapproché", tone: "bg-[#e9f7ee] text-[#17683d]" },
  { label: "Payout créateur — Studio Mara", wallet: "298 500 XAF en cours chez SASPay", ledger: "298 500 XAF réservés", status: "En attente de confirmation", tone: "bg-[#fff6e7] text-[#875814]" },
  { label: "Conversion XAF → EUR — part créateur", wallet: "EUR non encore crédité", ledger: "Dette créateur suivie en XAF", status: "À examiner", tone: "bg-[#fff7e8] text-[#c78b2b]" },
] as const;

export default function Finances() {
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>("Ce mois");
  const [searchInput, setSearchInput] = useState("");
  const [currencyFilter, setCurrencyFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [selectedId, setSelectedId] = useState(MOCK_TRANSACTIONS[0].id);
  const [selectedCreatorId, setSelectedCreatorId] = useState(MOCK_CREATORS[0].id);
  const [selectedAffiliateId, setSelectedAffiliateId] = useState(MOCK_AFFILIATES[0].id);
  const [selectedWithdrawalId, setSelectedWithdrawalId] = useState<string>(MOCK_WITHDRAWALS[0].id);

  const visibleTransactions = useMemo(() => {
    const query = searchInput.trim().toLocaleLowerCase("fr");
    return MOCK_TRANSACTIONS.filter(tx => {
      if (currencyFilter && tx.currency !== currencyFilter) return false;
      if (statusFilter && tx.status !== statusFilter) return false;
      if (!query) return true;
      return [tx.id, tx.offer, tx.buyer, tx.creator, tx.sasPayReference]
        .join(" ")
        .toLocaleLowerCase("fr")
        .includes(query);
    });
  }, [searchInput, currencyFilter, statusFilter]);

  const selected =
    visibleTransactions.find(tx => tx.id === selectedId) ??
    visibleTransactions[0] ??
    null;
  const selectedCreator =
    MOCK_CREATORS.find(creator => creator.id === selectedCreatorId) ?? MOCK_CREATORS[0];
  const selectedAffiliate =
    MOCK_AFFILIATES.find(affiliate => affiliate.id === selectedAffiliateId) ?? MOCK_AFFILIATES[0];
  const selectedWithdrawal =
    MOCK_WITHDRAWALS.find(item => item.id === selectedWithdrawalId) ?? MOCK_WITHDRAWALS[0];

  return (
    <MansaShell
      title="Finances"
      description="Supervisez les finances d’Afhub : ventes, commissions, dettes envers les créateurs et les affiliés, fonds en attente et retraits en cours."
    >
      <div
        role="note"
        className="flex items-start gap-3 rounded-xl border border-[#f3e3bb] bg-[#fff7e8] p-3 text-[13px] leading-5 text-[#7a5a12] sm:p-4"
      >
        <Landmark className="mt-0.5 size-[18px] shrink-0" aria-hidden="true" />
        <p>
          <strong>Maquette visuelle — aucun développement fonctionnel.</strong>{" "}
          Les montants sont des données d’illustration destinées à valider la
          présentation. Dans la page réelle, chaque indicateur ne montrera une
          valeur que si une source Afhub réelle la fournit. Les montants
          consolidés en EUR sont des équivalents de reporting : l’EUR est la
          devise de référence de la vue globale Mansa, mais chaque dette reste
          due dans sa devise d’origine.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Période">
          {PERIODS.map(option => (
            <button
              key={option}
              type="button"
              aria-pressed={period === option}
              onClick={() => setPeriod(option)}
              className={`rounded-full px-4 py-2 text-xs font-semibold shadow-sm transition ${period === option ? "bg-[#6e7479] text-white" : "bg-white text-[#273142] hover:bg-[#f6f7f8]"}`}
            >
              {option}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="finances-currency">
            Filtrer par devise
          </label>
          <select
            id="finances-currency"
            defaultValue=""
            className="rounded-xl border border-[#dfe5e9] bg-white px-3 py-2.5 text-sm text-[#172033] shadow-sm outline-none focus:ring-2 focus:ring-[#228353]"
          >
            <option value="">Toutes les devises</option>
            <option value="EUR">EUR uniquement</option>
            <option value="XAF">XAF uniquement</option>
            <option value="XOF">XOF uniquement</option>
          </select>
          <span className="flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-xs font-semibold text-[#273142] shadow-sm">
            <CalendarDays className="size-3.5" aria-hidden="true" />
            {PERIOD_RANGES[period]}
          </span>
          <Button
            variant="outline"
            className="rounded-full shadow-sm"
            disabled
            title="Maquette — actualisation non fonctionnelle"
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            Actualiser
          </Button>
        </div>
      </div>

      <section aria-label="Indicateurs financiers" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          dark
          label="Volume total des ventes"
          value="48 210,00 €"
          footnoteAccent="Équivalent EUR · reporting"
          footnote="312 ventes confirmées"
          icon={CircleDollarSign}
        />
        <MetricCard
          label="Commissions Afhub générées"
          value="4 821,00 €"
          footnoteAccent="Équivalent EUR · reporting"
          footnote="10 % du brut"
          icon={TrendingUp}
        />
        <MetricCard
          label="Dû aux créateurs"
          value="12 460,50 €"
          footnote="Équivalent EUR · détail par devise ci-dessous"
          icon={UserRound}
        />
        <MetricCard
          label="Dû aux affiliés"
          value="1 930,00 €"
          footnote="Équivalent EUR · affiliés attribués"
          icon={Users}
        />
        <MetricCard
          label="Fonds en attente de disponibilité"
          value="3 275,80 €"
          footnote="Équivalent EUR · compensation 96 h"
          icon={Clock}
        />
        <MetricCard
          label="Fonds disponibles"
          value="9 184,70 €"
          footnote="Équivalent EUR · retirables par les créateurs"
          icon={WalletCards}
        />
        <MetricCard
          label="Retraits en cours"
          value="7"
          footnote="642,30 € réservés"
          icon={RefreshCw}
        />
        <MetricCard
          label="Réserves financières actives"
          value="2"
          footnote="montants bloqués"
          icon={ShieldCheck}
        />
      </section>

      <section className="grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
        <div className="rounded-2xl bg-white p-5 shadow-[0_8px_24px_rgba(24,35,52,0.04)]">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold tracking-[-0.04em] text-[#111827]">
                Évolution des ventes et des commissions
              </h2>
              <p className="mt-1 text-xs text-[#8993a2]">
                Équivalents EUR de reporting · paiements confirmés
              </p>
            </div>
            <span className="flex items-center gap-1 rounded-full bg-[#f4f6f7] px-3 py-2 text-xs font-semibold text-[#425066]">
              6 derniers jours
              <ChevronDown className="size-3.5" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-8 flex h-[205px] items-end gap-4 border-b border-[#edf0f2] px-4 sm:gap-8" aria-hidden="true">
            <div className="flex h-full flex-col justify-between py-1 text-[10px] text-[#9aa3af]">
              <span>€ 12k</span>
              <span>9k</span>
              <span>6k</span>
              <span>3k</span>
              <span>0</span>
            </div>
            <div className="flex h-full flex-1 items-end justify-around gap-3">
              {CHART_BARS.map(bar => (
                <div key={bar.label} className="flex h-full flex-1 flex-col justify-end">
                  <div className="mx-auto flex w-full max-w-[56px] items-end justify-center gap-1">
                    <div className="w-full max-w-6 rounded-t-lg bg-[#4a4c4e]" style={{ height: `${bar.sales}%`, minHeight: 6 }} />
                    <div className="w-full max-w-3 rounded-t-lg bg-[#22a45d]" style={{ height: `${bar.commission}%`, minHeight: 3 }} />
                  </div>
                  <span className="mt-3 text-center text-xs text-[#7d8795]">{bar.label}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-3.5 flex flex-wrap gap-5 text-xs text-[#637083]">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block size-2.5 rounded-[3px] bg-[#4a4c4e]" aria-hidden="true" />
              Ventes (équiv. EUR)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block size-2.5 rounded-[3px] bg-[#22a45d]" aria-hidden="true" />
              Commissions Afhub (équiv. EUR)
            </span>
          </div>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-[0_8px_24px_rgba(24,35,52,0.04)]">
          <h2 className="text-lg font-bold tracking-[-0.04em] text-[#111827]">
            Répartition par devise
          </h2>
          <p className="mt-1 text-xs text-[#8993a2]">
            Montants réels par devise d’origine
          </p>
          <div className="mt-4">
            <p className="text-xs font-semibold text-[#637083]">Ventes par devise</p>
            {SHARES.sales.map(row => (
              <div key={`sales-${row.currency}`} className="flex items-center gap-3 border-b border-[#eef0f2] py-2.5 last:border-0">
                <span className="w-10 text-[13px] font-bold text-[#283343]">{row.currency}</span>
                <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#eef1f4]">
                  <span className={`block h-full rounded-full ${row.tone}`} style={{ width: `${row.width}%` }} />
                </span>
                <span className="w-36 text-right text-[13px] text-[#465568]">{row.value}</span>
              </div>
            ))}
            <p className="mt-4 text-xs font-semibold text-[#637083]">
              Commissions Afhub par devise
            </p>
            {SHARES.commissions.map(row => (
              <div key={`commissions-${row.currency}`} className="flex items-center gap-3 border-b border-[#eef0f2] py-2.5 last:border-0">
                <span className="w-10 text-[13px] font-bold text-[#283343]">{row.currency}</span>
                <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#eef1f4]">
                  <span className={`block h-full rounded-full ${row.tone}`} style={{ width: `${row.width}%` }} />
                </span>
                <span className="w-36 text-right text-[13px] text-[#465568]">{row.value}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="grid gap-5 xl:grid-cols-2">
        <div className="rounded-2xl bg-white p-5 shadow-[0_8px_24px_rgba(24,35,52,0.04)]">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold tracking-[-0.04em] text-[#111827]">
                Dernières opérations financières
              </h2>
              <p className="mt-1 text-xs text-[#8993a2]">
                Paiements confirmés les plus récents
              </p>
            </div>
            <a href="#finances-transactions" className="flex items-center gap-1 text-xs font-semibold text-[#758196] hover:text-[#273142]">
              Tout voir <ChevronRight className="size-3.5" aria-hidden="true" />
            </a>
          </div>
          <div className="mt-2 divide-y divide-[#eef0f2]">
            {MOCK_TRANSACTIONS.slice(0, 3).map(tx => (
              <div key={tx.id} className="flex items-center gap-3 py-4">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#f0f2f3] text-[#4b5563]">
                  <CircleDollarSign className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[#283343]">
                    {tx.offer} — {tx.amount}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-[#929ba7]">
                    {tx.date} {tx.time} · commission Afhub {tx.afhubCommission}
                  </p>
                </div>
                <StatusBadge status={tx.status} />
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-[0_8px_24px_rgba(24,35,52,0.04)]">
          <h2 className="text-lg font-bold tracking-[-0.04em] text-[#111827]">
            Interventions administratives
          </h2>
          <p className="mt-1 text-xs text-[#8993a2]">
            Opérations nécessitant une attention
          </p>
          <div className="mt-2 divide-y divide-[#eef0f2]">
            <div className="flex items-center gap-3 py-4">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#fff0f0] text-[#db4b4b]">
                <Flag className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-[#283343]">Retraits en attente de confirmation</p>
                <p className="mt-0.5 truncate text-[11px] text-[#929ba7]">Payouts SASPay non confirmés</p>
              </div>
              <span className="text-sm font-bold text-[#283343]">7</span>
              <span className="rounded-full bg-[#fff0f0] px-3 py-1.5 text-[11px] font-semibold text-[#db4b4b]">À traiter</span>
            </div>
            <div className="flex items-center gap-3 py-4">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#fff7e8] text-[#c78b2b]">
                <ShieldCheck className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-[#283343]">Réserves financières actives</p>
                <p className="mt-0.5 truncate text-[11px] text-[#929ba7]">Montants bloqués à examiner</p>
              </div>
              <span className="text-sm font-bold text-[#283343]">2</span>
              <span className="rounded-full bg-[#fff7e8] px-3 py-1.5 text-[11px] font-semibold text-[#c78b2b]">À examiner</span>
            </div>
            <div className="flex items-center gap-3 py-4">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#f0f2f3] text-[#4b5563]">
                <Clock className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-[#283343]">Fonds en attente de disponibilité</p>
                <p className="mt-0.5 truncate text-[11px] text-[#929ba7]">Compensation 96 heures en cours</p>
              </div>
              <span className="text-sm font-bold text-[#283343]">18</span>
              <span className="rounded-full bg-[#f0f2f3] px-3 py-1.5 text-[11px] font-semibold text-[#4b5563]">En cours</span>
            </div>
          </div>
        </div>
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
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {BALANCES.map(balance => (
            <div key={balance.currency} className="rounded-2xl border border-[#e5e9ed] bg-[#fbfcfc] p-[18px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-base font-bold tracking-[-0.02em] text-[#111827]">
                  {balance.currency}
                </span>
                <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${balance.badgeTone}`}>
                  {balance.badge}
                </span>
              </div>
              <div className="mt-3">
                {balance.rows.map(([label, value]) => (
                  <div key={label} className="flex items-baseline justify-between gap-3 border-t border-[#eef0f2] py-2 text-[13px] first:border-t-0">
                    <span className="text-[#637083]">{label}</span>
                    <span className="whitespace-nowrap font-semibold text-[#283343]">{value}</span>
                  </div>
                ))}
              </div>
              <p className="mt-3 rounded-xl bg-[#edf5f0] p-3 text-xs leading-[18px] text-[#17683d]">
                {balance.equivalent}
              </p>
            </div>
          ))}
          <div className="rounded-2xl border border-dashed border-[#d4dce3] bg-white p-[18px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-base font-bold tracking-[-0.02em] text-[#111827]">
                Autres devises
              </span>
              <span className="rounded-full bg-[#f0f2f3] px-2.5 py-1 text-[11px] font-semibold text-[#4b5563]">
                Emplacement prévu
              </span>
            </div>
            <p className="mt-3 text-[13px] leading-5 text-[#637083]">
              Aucune autre devise dans cette maquette. Chaque devise prise en
              charge par Afhub aura sa propre carte, avec ses montants réels
              et son équivalent EUR de reporting.
            </p>
            <p className="mt-3 rounded-xl bg-[#f5f7f8] p-3 text-xs leading-[18px] text-[#637083]">
              Montant réel : — · Équivalent EUR : — · Taux, source et date : —
            </p>
          </div>
        </div>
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
            <h2 className="text-lg font-bold tracking-[-0.04em] text-[#111827]">
              Transactions
            </h2>
            <p className="mt-1 text-xs text-[#8993a2]">
              Ensemble des opérations financières Afhub · sélectionnez une ligne pour le détail et l’historique comptable
            </p>
          </div>
          <span className="rounded-full bg-[#f0f2f3] px-3 py-1.5 text-[11px] font-semibold text-[#4b5563]">
            {visibleTransactions.length} opération(s) dans la maquette
          </span>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <label className="flex min-w-0 flex-1 items-center gap-3 rounded-xl border border-[#dfe5e9] px-3 py-2.5 focus-within:ring-2 focus-within:ring-[#228353]">
            <Search className="size-4 shrink-0 text-[#637083]" aria-hidden="true" />
            <span className="sr-only">
              Rechercher par identifiant, acheteur, créateur ou offre
            </span>
            <input
              type="search"
              value={searchInput}
              onChange={event => setSearchInput(event.target.value)}
              placeholder="Rechercher un identifiant, un acheteur, un créateur, une offre…"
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
            <span className="sr-only">Filtrer par devise</span>
            <select
              value={currencyFilter}
              onChange={event => setCurrencyFilter(event.target.value)}
              className="rounded-xl border border-[#dfe5e9] bg-white px-3 py-2.5 text-sm text-[#172033] outline-none focus:ring-2 focus:ring-[#228353]"
            >
              <option value="">Toutes les devises</option>
              <option value="EUR">EUR</option>
              <option value="XAF">XAF</option>
              <option value="XOF">XOF</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm text-[#637083]">
            <span className="sr-only">Filtrer par statut</span>
            <select
              value={statusFilter}
              onChange={event => setStatusFilter(event.target.value)}
              className="rounded-xl border border-[#dfe5e9] bg-white px-3 py-2.5 text-sm text-[#172033] outline-none focus:ring-2 focus:ring-[#228353]"
            >
              <option value="">Tous les statuts</option>
              <option value="success">Confirmés</option>
              <option value="pending">En attente</option>
              <option value="failed">Échoués</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm text-[#637083]">
            <span className="sr-only">Filtrer par période</span>
            <select
              defaultValue="Ce mois"
              className="rounded-xl border border-[#dfe5e9] bg-white px-3 py-2.5 text-sm text-[#172033] outline-none focus:ring-2 focus:ring-[#228353]"
            >
              <option>Ce mois</option>
              <option>30 derniers jours</option>
              <option>Cette semaine</option>
              <option>Aujourd’hui</option>
            </select>
          </label>
        </div>

        {visibleTransactions.length ? (
          <div className="mt-4 grid items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(280px,0.9fr)]">
            <div className="min-w-0">
              <div className="overflow-x-auto rounded-xl border border-[#e5e9ed]">
                <table className="w-full min-w-[720px] text-left text-[13px]">
                  <caption className="sr-only">Transactions financières Afhub (maquette)</caption>
                  <thead className="bg-[#f5f7f8] text-xs text-[#637083]">
                    <tr>
                      <th scope="col" className="px-4 py-3 font-medium">Transaction</th>
                      <th scope="col" className="px-4 py-3 font-medium">Date</th>
                      <th scope="col" className="px-4 py-3 font-medium">Montant payé</th>
                      <th scope="col" className="px-4 py-3 font-medium">Frais SASPay</th>
                      <th scope="col" className="px-4 py-3 font-medium">Commission Afhub</th>
                      <th scope="col" className="px-4 py-3 font-medium">Commission affilié</th>
                      <th scope="col" className="px-4 py-3 font-medium">Part créateur</th>
                      <th scope="col" className="px-4 py-3 font-medium">Statut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#edf0f2]">
                    {visibleTransactions.map(tx => (
                      <tr key={tx.id} className={selected?.id === tx.id ? "bg-[#edf7f1]" : "bg-white"}>
                        <th scope="row" className="max-w-[260px] px-4 py-3.5 font-medium">
                          <button
                            type="button"
                            onClick={() => setSelectedId(tx.id)}
                            aria-pressed={selected?.id === tx.id}
                            aria-label={`Consulter la transaction ${tx.offer}`}
                            className="block w-full break-words rounded-md text-left font-semibold text-[#283343] hover:text-[#17683d] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#228353]"
                          >
                            {tx.offer}
                          </button>
                          <span className="mt-0.5 block break-words text-xs font-normal text-[#637083]">
                            Acheteur : {tx.buyer} · Créateur : {tx.creator}
                          </span>
                          <span className="mt-1 block break-all text-[11px] font-normal text-[#8995a4]">
                            {tx.id} · réf. SASPay {tx.sasPayReference}
                          </span>
                        </th>
                        <td className="whitespace-nowrap px-4 py-3.5 text-[#465568]">
                          {tx.date}
                          <span className="block text-xs text-[#8993a2]">{tx.time}</span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-[#465568]">{tx.amount}</td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-[#465568]">{tx.sasPayFee}</td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-[#465568]">{tx.afhubCommission}</td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-[#465568]">{tx.affiliateCommission}</td>
                        <td className="whitespace-nowrap px-4 py-3.5 font-semibold text-[#283343]">{tx.creatorShare}</td>
                        <td className="px-4 py-3.5"><StatusBadge status={tx.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <nav aria-label="Pagination" className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <p role="status" className="text-xs text-[#637083]">
                  Page 1 · {visibleTransactions.length} opération(s) dans la maquette
                </p>
                <div className="flex items-center gap-2">
                  <Button variant="outline" className="rounded-xl" disabled>
                    <ChevronLeft className="size-4" aria-hidden="true" />
                    Précédent
                  </Button>
                  <Button variant="outline" className="rounded-xl" disabled>
                    Suivant
                    <ChevronRight className="size-4" aria-hidden="true" />
                  </Button>
                </div>
              </nav>
            </div>

            {selected && (
              <aside aria-label="Détail de la transaction" className="min-w-0 rounded-2xl bg-white p-5 shadow-sm sm:p-6">
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#637083]">
                  Détail de la transaction
                </p>
                <h3 className="mt-3 break-words text-xl font-bold tracking-tight">
                  {selected.offer}
                </h3>
                <p className="mt-2 text-xs text-[#17683d]">Consultation uniquement</p>
                <dl className="mt-5 space-y-4">
                  {(
                    [
                      ["Identifiant de transaction", selected.id],
                      ["Date", `${selected.date} · ${selected.time}`],
                      ["Acheteur / référence", selected.buyer],
                      ["Créateur bénéficiaire", selected.creator],
                      ["Montant payé", selected.amount],
                      ["Devise", selected.currency],
                      ["Frais SASPay (à charge du créateur)", selected.sasPayFee],
                      ["Commission Afhub (10 % du brut)", selected.afhubCommission],
                      ["Commission affilié", selected.affiliateCommission === "—" ? "Aucun affilié attribué" : selected.affiliateCommission],
                      ["Part revenant au créateur", selected.creatorShare],
                      ["Statut du paiement", STATUS_LABELS[selected.status]],
                      ["Référence SASPay", selected.sasPayReference],
                    ] as [string, string][]
                  ).map(([label, value]) => (
                    <div key={label}>
                      <dt className="text-xs text-[#637083]">{label}</dt>
                      <dd className="mt-1 break-words text-sm font-medium">{value || "Non fourni"}</dd>
                    </div>
                  ))}
                </dl>
                <hr className="my-1 border-[#eef0f2]" />
                <div className="mt-5">
                  <h4 className="text-sm font-bold text-[#111827]">Historique comptable</h4>
                  <div className="mt-2">
                    {selected.history.map(step => (
                      <div key={step.title} className="flex gap-2.5 border-t border-[#eef0f2] py-2.5 first:border-t-0">
                        <span className={`mt-1 size-2.5 shrink-0 rounded-full ${step.done ? "bg-[#22a45d]" : "bg-[#b6bfca]"}`} aria-hidden="true" />
                        <div>
                          <p className="text-[13px] font-semibold text-[#283343]">{step.title}</p>
                          <p className="mt-0.5 text-xs leading-[17px] text-[#8993a2]">{step.detail}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </aside>
            )}
          </div>
        ) : (
          <div role="status" className="mt-4 rounded-2xl bg-white p-8 text-center text-sm text-[#637083]">
            Aucune opération dans la maquette pour cette recherche.
          </div>
        )}
      </section>

      <section
        aria-label="Créateurs — engagements financiers"
        className="rounded-2xl bg-white p-5 shadow-[0_8px_24px_rgba(24,35,52,0.04)]"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold tracking-[-0.04em] text-[#111827]">
              Créateurs
            </h2>
            <p className="mt-1 text-xs text-[#8993a2]">
              Engagements financiers envers les créateurs, par devise d’origine
            </p>
          </div>
          <span className="rounded-full bg-[#f0f2f3] px-3 py-1.5 text-[11px] font-semibold text-[#4b5563]">
            {MOCK_CREATORS.length} créateur(s) dans la maquette
          </span>
        </div>
        <div className="mt-4 grid items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(280px,0.9fr)]">
          <div className="min-w-0 overflow-x-auto rounded-xl border border-[#e5e9ed]">
            <table className="w-full min-w-[720px] text-left text-[13px]">
              <caption className="sr-only">Engagements financiers envers les créateurs (maquette)</caption>
              <thead className="bg-[#f5f7f8] text-xs text-[#637083]">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">Créateur</th>
                  <th scope="col" className="px-4 py-3 font-medium">Devise</th>
                  <th scope="col" className="px-4 py-3 font-medium">Total des ventes</th>
                  <th scope="col" className="px-4 py-3 font-medium">Commissions Afhub</th>
                  <th scope="col" className="px-4 py-3 font-medium">En attente</th>
                  <th scope="col" className="px-4 py-3 font-medium">Disponible</th>
                  <th scope="col" className="px-4 py-3 font-medium">Réservé</th>
                  <th scope="col" className="px-4 py-3 font-medium">Retraits en cours</th>
                  <th scope="col" className="px-4 py-3 font-medium">Déjà retiré</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf0f2]">
                {MOCK_CREATORS.map(creator => (
                  <tr key={creator.id} className={selectedCreator.id === creator.id ? "bg-[#edf7f1]" : "bg-white"}>
                    <th scope="row" className="px-4 py-3.5 font-medium">
                      <button
                        type="button"
                        onClick={() => setSelectedCreatorId(creator.id)}
                        aria-pressed={selectedCreator.id === creator.id}
                        aria-label={`Ouvrir la fiche de ${creator.name}`}
                        className="font-semibold text-[#283343] hover:text-[#17683d] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#228353]"
                      >
                        {creator.name}
                      </button>
                    </th>
                    <td className="px-4 py-3.5 text-[#465568]">{creator.currency}</td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-[#465568]">{creator.sales}</td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-[#465568]">{creator.commissions}</td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-[#465568]">{creator.pending}</td>
                    <td className="whitespace-nowrap px-4 py-3.5 font-semibold text-[#283343]">{creator.available}</td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-[#465568]">{creator.reserved}</td>
                    <td className="px-4 py-3.5 text-[#465568]">{creator.withdrawals}</td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-[#465568]">{creator.withdrawn}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <aside aria-label="Fiche créateur" className="min-w-0 rounded-2xl bg-white p-5 shadow-sm sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#637083]">Fiche créateur</p>
            <h3 className="mt-3 break-words text-xl font-bold tracking-tight">{selectedCreator.name}</h3>
            <p className="mt-2 text-xs text-[#17683d]">Consultation uniquement</p>
            <dl className="mt-5 space-y-4">
              {(
                [
                  ["Devise des opérations", selectedCreator.currency],
                  ["Total des ventes", selectedCreator.sales],
                  ["Commissions Afhub", selectedCreator.commissions],
                  ["Solde en attente", selectedCreator.pending],
                  ["Solde disponible", selectedCreator.available],
                  ["Montant réservé", selectedCreator.reserved],
                  ["Retraits en cours", selectedCreator.withdrawals],
                  ["Total déjà retiré", selectedCreator.withdrawn],
                ] as [string, string][]
              ).map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-[#637083]">{label}</dt>
                  <dd className="mt-1 break-words text-sm font-medium">{value || "Non fourni"}</dd>
                </div>
              ))}
            </dl>
            <hr className="my-1 border-[#eef0f2]" />
            <div className="mt-5">
              <h4 className="text-sm font-bold text-[#111827]">Historique et mouvements comptables</h4>
              <div className="mt-2">
                {selectedCreator.history.map(step => (
                  <div key={step.title} className="flex gap-2.5 border-t border-[#eef0f2] py-2.5 first:border-t-0">
                    <span className={`mt-1 size-2.5 shrink-0 rounded-full ${step.done ? "bg-[#22a45d]" : "bg-[#b6bfca]"}`} aria-hidden="true" />
                    <div>
                      <p className="text-[13px] font-semibold text-[#283343]">{step.title}</p>
                      <p className="mt-0.5 text-xs leading-[17px] text-[#8993a2]">{step.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </div>
      </section>

      <section
        aria-label="Affiliés — commissions"
        className="rounded-2xl bg-white p-5 shadow-[0_8px_24px_rgba(24,35,52,0.04)]"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold tracking-[-0.04em] text-[#111827]">
              Affiliés
            </h2>
            <p className="mt-1 text-xs text-[#8993a2]">
              Commissions des affiliés attribués — un seul affilié par vente, aucune commission sans attribution
            </p>
          </div>
          <span className="rounded-full bg-[#f0f2f3] px-3 py-1.5 text-[11px] font-semibold text-[#4b5563]">
            {MOCK_AFFILIATES.length} affilié(s) dans la maquette
          </span>
        </div>
        <div className="mt-4 grid items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(280px,0.9fr)]">
          <div className="min-w-0 overflow-x-auto rounded-xl border border-[#e5e9ed]">
            <table className="w-full min-w-[720px] text-left text-[13px]">
              <caption className="sr-only">Commissions des affiliés (maquette)</caption>
              <thead className="bg-[#f5f7f8] text-xs text-[#637083]">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">Affilié</th>
                  <th scope="col" className="px-4 py-3 font-medium">Ventes attribuées</th>
                  <th scope="col" className="px-4 py-3 font-medium">Commissions générées</th>
                  <th scope="col" className="px-4 py-3 font-medium">En attente</th>
                  <th scope="col" className="px-4 py-3 font-medium">Disponibles</th>
                  <th scope="col" className="px-4 py-3 font-medium">Annulées</th>
                  <th scope="col" className="px-4 py-3 font-medium">Retraits effectués</th>
                  <th scope="col" className="px-4 py-3 font-medium">Solde restant dû</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf0f2]">
                {MOCK_AFFILIATES.map(affiliate => (
                  <tr key={affiliate.id} className={selectedAffiliate.id === affiliate.id ? "bg-[#edf7f1]" : "bg-white"}>
                    <th scope="row" className="px-4 py-3.5 font-medium">
                      <button
                        type="button"
                        onClick={() => setSelectedAffiliateId(affiliate.id)}
                        aria-pressed={selectedAffiliate.id === affiliate.id}
                        aria-label={`Voir les ventes de ${affiliate.name}`}
                        className="font-semibold text-[#283343] hover:text-[#17683d] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#228353]"
                      >
                        {affiliate.name}
                      </button>
                    </th>
                    <td className="px-4 py-3.5 text-[#465568]">{affiliate.attributedSales}</td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-[#465568]">{affiliate.generated}</td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-[#465568]">{affiliate.pending}</td>
                    <td className="whitespace-nowrap px-4 py-3.5 font-semibold text-[#283343]">{affiliate.available}</td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-[#465568]">{affiliate.cancelled}</td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-[#465568]">{affiliate.withdrawn}</td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-[#465568]">{affiliate.due}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <aside aria-label="Ventes associées à l’affilié" className="min-w-0 rounded-2xl bg-white p-5 shadow-sm sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#637083]">Ventes associées</p>
            <h3 className="mt-3 break-words text-xl font-bold tracking-tight">{selectedAffiliate.name}</h3>
            <p className="mt-2 text-xs text-[#17683d]">Consultation uniquement</p>
            <div className="mt-4">
              {selectedAffiliate.sales.map(sale => (
                <div key={sale.offer} className="flex gap-2.5 border-t border-[#eef0f2] py-2.5 first:border-t-0">
                  <span className={`mt-1 size-2.5 shrink-0 rounded-full ${sale.done ? "bg-[#22a45d]" : "bg-[#b6bfca]"}`} aria-hidden="true" />
                  <div>
                    <p className="text-[13px] font-semibold text-[#283343]">{sale.offer}</p>
                    <p className="mt-0.5 text-xs leading-[17px] text-[#8993a2]">{sale.detail}</p>
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-4 rounded-xl bg-[#f5f7f8] p-3 text-xs leading-5 text-[#637083]">
              En cas de remboursement, la commission de l’affilié attribué est
              annulée. Sans affilié attribué, aucune commission n’est due.
            </p>
          </aside>
        </div>
      </section>

      <section
        aria-label="Retraits"
        className="rounded-2xl bg-white p-5 shadow-[0_8px_24px_rgba(24,35,52,0.04)]"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold tracking-[-0.04em] text-[#111827]">
              Retraits
            </h2>
            <p className="mt-1 text-xs text-[#8993a2]">
              Demandes manuelles des créateurs et affiliés — aucune exécution automatique dans cette maquette
            </p>
          </div>
          <span className="rounded-full bg-[#f0f2f3] px-3 py-1.5 text-[11px] font-semibold text-[#4b5563]">
            {MOCK_WITHDRAWALS.length} demande(s) dans la maquette
          </span>
        </div>
        <div className="mt-4 grid items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(280px,0.9fr)]">
          <div className="min-w-0 overflow-x-auto rounded-xl border border-[#e5e9ed]">
            <table className="w-full min-w-[720px] text-left text-[13px]">
              <caption className="sr-only">Demandes de retrait (maquette)</caption>
              <thead className="bg-[#f5f7f8] text-xs text-[#637083]">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">Retrait</th>
                  <th scope="col" className="px-4 py-3 font-medium">Bénéficiaire</th>
                  <th scope="col" className="px-4 py-3 font-medium">Montant</th>
                  <th scope="col" className="px-4 py-3 font-medium">Moyen de réception</th>
                  <th scope="col" className="px-4 py-3 font-medium">Date de demande</th>
                  <th scope="col" className="px-4 py-3 font-medium">Statut</th>
                  <th scope="col" className="px-4 py-3 font-medium">Référence payout SASPay</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf0f2]">
                {MOCK_WITHDRAWALS.map(item => (
                  <tr key={item.id} className={selectedWithdrawal.id === item.id ? "bg-[#edf7f1]" : "bg-white"}>
                    <th scope="row" className="px-4 py-3.5 font-medium">
                      <button
                        type="button"
                        onClick={() => setSelectedWithdrawalId(item.id)}
                        aria-pressed={selectedWithdrawal.id === item.id}
                        aria-label={`Consulter le retrait ${item.id}`}
                        className="font-semibold text-[#283343] hover:text-[#17683d] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#228353]"
                      >
                        {item.id}
                      </button>
                    </th>
                    <td className="px-4 py-3.5 text-[#465568]">
                      <span className="font-semibold text-[#283343]">{item.beneficiary}</span>
                      <span className="mt-0.5 block text-xs text-[#637083]">{item.type}</span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-[#465568]">{item.amount}</td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-[#465568]">{item.method}</td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-[#465568]">{item.requestedAt}</td>
                    <td className="px-4 py-3.5">
                      <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${item.tone}`}>{item.status}</span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-[#465568]">{item.reference}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <aside aria-label="Détail du retrait" className="min-w-0 rounded-2xl bg-white p-5 shadow-sm sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#637083]">Détail du retrait</p>
            <h3 className="mt-3 break-words text-xl font-bold tracking-tight">{selectedWithdrawal.id}</h3>
            <p className="mt-2 text-xs text-[#17683d]">Consultation uniquement</p>
            <dl className="mt-5 space-y-4">
              {(
                [
                  ["Bénéficiaire", `${selectedWithdrawal.beneficiary} (${selectedWithdrawal.type})`],
                  ["Montant", selectedWithdrawal.amount],
                  ["Moyen de réception", selectedWithdrawal.method],
                  ["Date de demande", selectedWithdrawal.requestedAt],
                  ["Statut", selectedWithdrawal.status],
                  ["Référence du payout SASPay", selectedWithdrawal.reference],
                ] as [string, string][]
              ).map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-[#637083]">{label}</dt>
                  <dd className="mt-1 break-words text-sm font-medium">{value || "Non fourni"}</dd>
                </div>
              ))}
            </dl>
            <hr className="my-1 border-[#eef0f2]" />
            <div className="mt-5">
              <h4 className="text-sm font-bold text-[#111827]">Événements et justificatifs</h4>
              <p className="mt-2 text-xs leading-5 text-[#8993a2]">
                Demande reçue le {selectedWithdrawal.requestedAt}. Les
                événements du prestataire et les justificatifs associés
                s’afficheront ici dans la version réelle.
              </p>
              <div className="mt-4 flex flex-wrap gap-2" aria-label="Actions administratives envisagées (non opérationnelles)">
                <Button variant="outline" size="sm" className="rounded-xl" disabled>
                  <Eye className="size-3.5" aria-hidden="true" /> Examiner
                </Button>
                <Button variant="outline" size="sm" className="rounded-xl" disabled>
                  <HandCoins className="size-3.5" aria-hidden="true" /> Traiter manuellement
                </Button>
                <Button variant="outline" size="sm" className="rounded-xl" disabled>
                  Rejeter
                </Button>
              </div>
              <p className="mt-2 text-[11px] text-[#8993a2]">Actions prévues — non fonctionnelles dans la maquette.</p>
            </div>
          </aside>
        </div>
      </section>

      <section className="grid gap-5 xl:grid-cols-2">
        <div className="rounded-2xl bg-white p-5 shadow-[0_8px_24px_rgba(24,35,52,0.04)]">
          <h2 className="text-lg font-bold tracking-[-0.04em] text-[#111827]">
            Réserves et contrôles financiers
          </h2>
          <p className="mt-1 text-xs text-[#8993a2]">
            Montants bloqués en attente d’examen — actions prévues, non connectées
          </p>
          <div className="mt-2 divide-y divide-[#eef0f2]">
            {MOCK_RESERVES.map(reserve => (
              <div key={reserve.beneficiary} className="py-4">
                <div className="flex items-center gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#fff7e8] text-[#c78b2b]">
                    <ShieldCheck className="size-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-[#283343]">{reserve.beneficiary} — {reserve.amount}</p>
                    <p className="mt-0.5 truncate text-[11px] text-[#929ba7]">{reserve.motif}</p>
                  </div>
                  <span className={`rounded-full px-3 py-1.5 text-[11px] font-semibold ${reserve.tone}`}>{reserve.status}</span>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div><dt className="text-[#637083]">Date de début</dt><dd className="mt-0.5 font-medium text-[#283343]">{reserve.start}</dd></div>
                  <div><dt className="text-[#637083]">Date de révision</dt><dd className="mt-0.5 font-medium text-[#283343]">{reserve.review}</dd></div>
                </dl>
                <p className="mt-2 text-xs text-[#8993a2]">Historique : {reserve.history}</p>
                <div className="mt-3 flex flex-wrap gap-2" aria-label="Actions futures sur les réserves (non opérationnelles)">
                  <Button variant="outline" size="sm" className="rounded-xl" disabled><Eye className="size-3.5" aria-hidden="true" /> Examiner</Button>
                  <Button variant="outline" size="sm" className="rounded-xl" disabled>Ajouter une justification</Button>
                  <Button variant="outline" size="sm" className="rounded-xl" disabled>Libérer</Button>
                  <Button variant="outline" size="sm" className="rounded-xl" disabled>Maintenir</Button>
                  <Button variant="outline" size="sm" className="rounded-xl" disabled>Contestation</Button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-[0_8px_24px_rgba(24,35,52,0.04)]">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold tracking-[-0.04em] text-[#111827]">
                Rapprochement SASPay et comptabilité Afhub
              </h2>
              <p className="mt-1 text-xs text-[#8993a2]">
                Comparaison prévue entre wallet marchand, grand livre et paiements confirmés — non encore disponible
              </p>
            </div>
            <span className="rounded-full bg-[#f0f2f3] px-3 py-1.5 text-[11px] font-semibold text-[#4b5563]">À venir</span>
          </div>
          <div className="mt-3 divide-y divide-[#eef0f2]">
            {MOCK_RECONCILIATION.map(row => (
              <div key={row.label} className="flex items-center gap-3 py-4">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#f0f2f3] text-[#4b5563]">
                  <Scale className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[#283343]">{row.label}</p>
                  <p className="mt-0.5 truncate text-[11px] text-[#929ba7]">Wallet SASPay : {row.wallet} · Grand livre Afhub : {row.ledger}</p>
                </div>
                <span className={`rounded-full px-3 py-1.5 text-[11px] font-semibold ${row.tone}`}>{row.status}</span>
              </div>
            ))}
          </div>
          <p className="mt-2 rounded-xl bg-[#f5f7f8] p-3.5 text-xs leading-5 text-[#637083]">
            Le wallet SASPay est collectif : les soldes individuels des
            créateurs et des affiliés sont des engagements suivis dans le
            grand livre Afhub, pas des sous-portefeuilles SASPay. Les statuts
            prévus sont : Rapproché, En attente de confirmation, Écart
            détecté, À examiner.
          </p>
        </div>
      </section>

      <section aria-label="États de la future page" className="grid gap-5 md:grid-cols-3">
        <div role="status" className="rounded-2xl border border-dashed border-[#d4dce3] bg-white p-6 text-center">
          <Search className="mx-auto size-7 text-[#8995a4]" aria-hidden="true" />
          <h2 className="mt-3 text-base font-semibold text-[#111827]">État vide</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[#637083]">
            Aucune opération pour les filtres choisis, sans aucun montant inventé.
          </p>
        </div>
        <div role="status" className="rounded-2xl bg-white p-6 text-center shadow-sm">
          <LoaderCircle className="mx-auto size-7 animate-spin text-[#8995a4]" aria-hidden="true" />
          <h2 className="mt-3 text-base font-semibold text-[#111827]">Chargement</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[#637083]">
            Lecture des données réelles Afhub en cours, une seule actualisation par rubrique.
          </p>
        </div>
        <div role="alert" className="rounded-2xl bg-white p-6 text-center shadow-sm">
          <AlertCircle className="mx-auto size-7 text-[#9d382b]" aria-hidden="true" />
          <h2 className="mt-3 text-base font-semibold text-[#111827]">Erreur de lecture</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[#637083]">
            Message clair sans secret exposé, avec possibilité de réessayer.
          </p>
        </div>
      </section>
    </MansaShell>
  );
}
