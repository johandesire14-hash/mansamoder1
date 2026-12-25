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
        <Unplug className="size-9 text-[#8995a4]" aria-hidden="true" />
        <h2 className="mt-4 text-xl font-bold tracking-tight">
          Aucune donnée disponible ici pour le moment
        </h2>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-[#637083]">
          {explanation}
        </p>
        <div className="mt-6">
          <Link
            href="/dashboard"
            className="inline-block rounded-xl bg-[#242729] px-4 py-2.5 text-sm font-semibold text-white"
          >
            Retour au tableau de bord
          </Link>
        </div>
      </section>
    </MansaShell>
  );
}
