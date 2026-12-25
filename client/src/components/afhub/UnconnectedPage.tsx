import { Link } from "wouter";
import { Unplug } from "lucide-react";
import MansaShell from "@/components/MansaShell";

export default function UnconnectedPage({
  title,
  description,
  explanation,
}: {
  title: string;
  description: string;
  explanation: string;
}) {
  return (
    <MansaShell title={title} description={description}>
      <section className="rounded-2xl bg-white p-6 shadow-sm sm:p-8">
        <span className="inline-flex rounded-full bg-[#f0f2f4] px-3 py-1.5 text-xs font-semibold text-[#536174]">
          Source non raccordée
        </span>
        <Unplug className="mt-7 size-9 text-[#8995a4]" aria-hidden="true" />
        <h2 className="mt-4 text-xl font-bold tracking-tight">
          Aucune donnée confirmée pour cette section
        </h2>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-[#637083]">
          {explanation}
        </p>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-[#637083]">
          Le branchement actuel consulte uniquement les offres, communautés,
          profils, paiements et messages privés Afhub. L’absence de source
          raccordée ne signifie pas qu’il n’existe aucune donnée dans le système
          principal.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/dashboard"
            className="rounded-xl bg-[#242729] px-4 py-2.5 text-sm font-semibold text-white"
          >
            Consulter le dashboard
          </Link>
          <Link
            href="/settings"
            className="rounded-xl bg-[#f1f3f5] px-4 py-2.5 text-sm font-semibold"
          >
            Voir le périmètre de connexion
          </Link>
        </div>
      </section>
    </MansaShell>
  );
}
