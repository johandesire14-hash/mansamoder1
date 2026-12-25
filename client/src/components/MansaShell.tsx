import { useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import {
  Activity,
  Building2,
  FileCheck2,
  Flag,
  LayoutDashboard,
  LockKeyhole,
  LogOut,
  Menu,
  MessageSquare,
  Package,
  Settings,
  UserRound,
  Users,
  WalletCards,
} from "lucide-react";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import type { AfhubSnapshotQuery } from "@/hooks/useAfhubSnapshot";
import { SnapshotStatus } from "@/components/afhub/AfhubStatus";

const navigation = [
  { path: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { path: "/offers", label: "Offres", icon: Package },
  { path: "/communities", label: "Communautés", icon: Users },
  { path: "/users", label: "Utilisateurs · profils", icon: UserRound },
  { path: "/payments", label: "Paiements", icon: WalletCards },
  { path: "/businesses", label: "Entreprises référencées", icon: Building2 },
  { path: "/support", label: "Messages privés", icon: MessageSquare },
  { path: "/reports", label: "Signalements", icon: Flag },
  { path: "/verifications", label: "Vérifications", icon: FileCheck2 },
  { path: "/activity", label: "Journal d’activité", icon: Activity },
  { path: "/settings", label: "Paramètres", icon: Settings },
];

function Navigation({ close }: { close?: () => void }) {
  const [location] = useLocation();
  return (
    <div className="flex h-full flex-col px-4 py-7">
      <Link
        href="/dashboard"
        onClick={close}
        className="flex items-center gap-3 px-3"
        aria-label="Mansa Hub — Dashboard"
      >
        <span
          className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-[#1f2326] text-xl font-black text-white"
          aria-hidden="true"
        >
          M
        </span>
        <span className="text-xl font-bold tracking-[-0.05em] text-[#111827]">
          Mansa Hub
        </span>
      </Link>
      <nav className="mt-7 space-y-1" aria-label="Navigation principale">
        {navigation.map(({ path, label, icon: Icon }) => (
          <Link
            key={path}
            href={path}
            onClick={close}
            aria-current={location === path ? "page" : undefined}
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${location === path ? "bg-[#edf5f0] font-semibold text-[#17683d]" : "text-[#576477] hover:bg-[#f5f7f8] hover:text-[#172033]"}`}
          >
            <Icon className="size-[18px] shrink-0" aria-hidden="true" />
            {label}
          </Link>
        ))}
      </nav>
      <div className="mt-auto pt-6">
        <div className="rounded-2xl bg-[#242729] p-4 text-white">
          <LockKeyhole className="size-5 text-[#85d5a9]" aria-hidden="true" />
          <p className="mt-3 text-sm font-semibold">Afhub · Lecture seule</p>
          <p className="mt-2 text-xs leading-5 text-white/75">
            Seules les lignes accessibles avec la connexion publique sont
            consultables.
          </p>
          <Link
            href="/settings"
            onClick={close}
            className="mt-3 inline-block text-xs font-semibold underline underline-offset-4"
          >
            Comprendre la connexion
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function MansaShell({
  title,
  description,
  query,
  children,
}: {
  title: string;
  description: string;
  query?: AfhubSnapshotQuery;
  children: ReactNode;
}) {
  const { user, logout } = useAuth();
  const [, navigate] = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState(false);
  const identity = user?.name || user?.email;
  const initials = user?.name
    ?.trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(part => part[0])
    .join("")
    .toLocaleUpperCase("fr");

  async function signOut() {
    setLoggingOut(true);
    setLogoutError(false);
    try {
      await logout();
      navigate("/login");
    } catch {
      setLogoutError(true);
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#eef1f4] text-[#172033]">
      <title>{title} — Mansa Hub</title>
      <a
        href="#mansa-main"
        className="sr-only z-[70] rounded-lg bg-white p-3 focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Aller au contenu principal
      </a>
      <div className="flex min-h-screen">
        <aside className="sticky top-0 hidden h-screen w-[250px] shrink-0 overflow-y-auto bg-white lg:block">
          <Navigation />
        </aside>
        <main
          id="mansa-main"
          tabIndex={-1}
          className="min-w-0 flex-1 px-4 py-6 outline-none sm:px-7 lg:px-8 lg:py-8"
        >
          <header className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
                <SheetTrigger asChild>
                  <Button
                    variant="outline"
                    size="icon"
                    className="mt-1 shrink-0 rounded-xl bg-white lg:hidden"
                    aria-label="Ouvrir la navigation"
                  >
                    <Menu className="size-5" />
                  </Button>
                </SheetTrigger>
                <SheetContent
                  side="left"
                  className="w-[280px] max-w-[90vw] gap-0 overflow-y-auto bg-white p-0"
                >
                  <SheetTitle className="sr-only">
                    Navigation Mansa Hub
                  </SheetTitle>
                  <SheetDescription className="sr-only">
                    Accéder aux écrans de consultation en lecture seule.
                  </SheetDescription>
                  <Navigation close={() => setMobileOpen(false)} />
                </SheetContent>
              </Sheet>
              <div>
                <p className="mb-1 text-xs font-semibold uppercase tracking-[0.15em] text-[#687486]">
                  Mansa · Espace opérateur
                </p>
                <h1 className="text-[28px] font-bold tracking-[-0.05em] text-[#111827] sm:text-[34px]">
                  {title}
                </h1>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-[#637083]">
                  {description}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 rounded-2xl bg-white p-2.5 shadow-sm">
              <span
                className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#27353d] text-sm font-bold text-white"
                aria-hidden="true"
              >
                {initials || <UserRound className="size-5" />}
              </span>
              <div className="min-w-0 max-w-[180px]">
                <p
                  className="truncate text-sm font-semibold"
                  title={identity || undefined}
                >
                  {identity || "Identité non renseignée"}
                </p>
                <p className="mt-0.5 text-xs text-[#637083]">
                  Opérateur Mansa · {user?.role}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => void signOut()}
                disabled={loggingOut}
                aria-label="Se déconnecter"
                title="Se déconnecter"
              >
                <LogOut className="size-4 text-[#637083]" />
              </Button>
            </div>
          </header>
          {logoutError && (
            <p
              role="alert"
              className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800"
            >
              La déconnexion n’a pas pu être confirmée. Réessayez.
            </p>
          )}
          <div className="mt-6 flex items-center gap-2 text-xs font-semibold text-[#17683d]">
            <LockKeyhole className="size-3.5" aria-hidden="true" />
            Consultation uniquement · aucune modification Afhub
          </div>
          {query && <SnapshotStatus query={query} />}
          <div className="mt-6 space-y-5">{children}</div>
          <footer className="mt-8 flex flex-wrap justify-between gap-2 border-t border-[#dce2e7] pt-4 text-xs leading-5 text-[#637083]">
            <span>Mansa : identités opérateurs · Afhub : données clients</span>
            <span>La visibilité ne constitue pas un inventaire exhaustif.</span>
          </footer>
        </main>
      </div>
    </div>
  );
}
