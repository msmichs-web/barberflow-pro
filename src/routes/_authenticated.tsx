import { createFileRoute, Outlet, Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { Home, Target, User, Bell, Users, Settings, LogOut, SlidersHorizontal, Wallet, Sparkles } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useCurrentShop, segmentLabel } from "@/hooks/use-current-shop";

export const Route = createFileRoute("/_authenticated")({
  component: AuthedShell,
});

const primaryTabs = [
  { to: "/dashboard", label: "Home", icon: Home },
  { to: "/goals", label: "Metas", icon: Target },
  { to: "/cashflow", label: "Caixa", icon: Wallet },
  { to: "/personal-cashflow", label: "Carteira", icon: Wallet },
] as const;

const desktopExtra = [
  { to: "/barbers", label: "Equipe", icon: Users },
  { to: "/profile", label: "Perfil", icon: User },
  { to: "/metric-types", label: "Tipos de Meta", icon: SlidersHorizontal },
  { to: "/onboarding", label: "Empresa", icon: Settings },
] as const;

function AuthedShell() {
  const { user, loading, signOut } = useAuth();
  const { data: shop } = useCurrentShop();
  const nav = useNavigate();
  const loc = useLocation();

  useEffect(() => {
    if (!loading && !user) nav({ to: "/login" });
  }, [loading, user, nav]);

  if (loading || !user) {
    return <div className="grid min-h-dvh place-items-center text-sm text-muted-foreground">Carregando…</div>;
  }

  const initials = (user.email ?? "U").slice(0, 2).toUpperCase();
  const isActive = (to: string) => loc.pathname === to;
  const shopName = shop?.name ?? "Zaltto";

  return (
    <div className="min-h-dvh bg-app md:flex">
      {/* Sidebar — tablet & desktop */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-border/60 glass md:flex lg:w-72">
        <div className="flex items-center gap-2.5 px-5 py-5">
          {shop?.logo_url ? (
            <img src={shop.logo_url} alt={shopName} className="h-10 w-10 rounded-2xl object-cover shadow-soft" />
          ) : (
            <div className="grid h-10 w-10 place-items-center rounded-2xl bg-primary-grad shadow-soft">
              <Sparkles className="h-4 w-4 text-primary-foreground" />
            </div>
          )}
          <div className="min-w-0">
            <div className="truncate font-display text-lg leading-none">{shopName}</div>
            <div className="text-[11px] text-muted-foreground">{segmentLabel(shop?.segment)} · Zaltto</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
          <p className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Navegação</p>
          {primaryTabs.map((t) => (
            <SideLink key={t.to} to={t.to} label={t.label} Icon={t.icon} active={isActive(t.to)} />
          ))}
          <p className="px-3 pb-1 pt-4 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Gestão</p>
          {desktopExtra.map((t) => (
            <SideLink key={t.to} to={t.to} label={t.label} Icon={t.icon} active={isActive(t.to)} />
          ))}
        </nav>

        <div className="border-t border-border/60 p-3">
          <div className="mb-2 flex items-center gap-2.5 rounded-2xl bg-muted/50 px-3 py-2">
            <div className="grid h-9 w-9 place-items-center rounded-full bg-primary-grad text-[11px] font-semibold text-primary-foreground shadow-soft">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-medium">{user.email}</div>
              <div className="text-[10px] text-muted-foreground">Sessão ativa</div>
            </div>
          </div>
          <button
            onClick={() => signOut()}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            <LogOut className="h-4 w-4" /> Sair
          </button>
        </div>
      </aside>

      {/* Main area */}
      <div className="flex min-h-dvh flex-1 flex-col">
        {/* Mobile header */}
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-border/60 glass px-5 py-3 md:hidden">
          <div className="flex items-center gap-2.5">
            {shop?.logo_url ? (
              <img src={shop.logo_url} alt={shopName} className="h-9 w-9 rounded-full object-cover" />
            ) : (
              <div className="grid h-9 w-9 place-items-center rounded-full bg-primary-grad text-[11px] font-semibold text-primary-foreground shadow-soft">
                {initials}
              </div>
            )}
            <span className="truncate text-sm font-medium">{shopName}</span>
          </div>
          <button className="rounded-full p-2 text-muted-foreground hover:bg-muted" aria-label="Notificações">
            <Bell className="h-4 w-4" />
          </button>
        </header>

        {/* Desktop topbar */}
        <header className="sticky top-0 z-20 hidden items-center justify-between border-b border-border/60 glass px-8 py-4 md:flex">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Olá, Chefe</p>
            <h2 className="font-display text-lg leading-tight">{currentLabel(loc.pathname)}</h2>
          </div>
          <button className="rounded-full p-2 text-muted-foreground hover:bg-muted" aria-label="Notificações">
            <Bell className="h-4 w-4" />
          </button>
        </header>

        <main className="flex-1 px-4 py-5 pb-28 sm:px-5 md:px-8 md:py-8 md:pb-12">
          <div className="mx-auto w-full max-w-6xl">
            <Outlet />
          </div>
        </main>

        {/* Bottom nav — mobile */}
        <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-border/60 glass md:hidden">
          <div className="mx-auto grid max-w-[430px] grid-cols-4">
            {primaryTabs.map((t) => {
              const active = isActive(t.to);
              return (
                <Link key={t.to} to={t.to} className="flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium">
                  <div
                    className={`grid h-9 w-9 place-items-center rounded-2xl transition ${
                      active ? "bg-primary-grad text-primary-foreground shadow-soft" : "text-muted-foreground"
                    }`}
                  >
                    <t.icon className="h-4 w-4" />
                  </div>
                  <span className={active ? "text-foreground" : "text-muted-foreground"}>{t.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}

function SideLink({
  to, label, Icon, active,
}: { to: string; label: string; Icon: React.ComponentType<{ className?: string }>; active: boolean }) {
  return (
    <Link
      to={to}
      className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
        active
          ? "bg-primary-grad text-primary-foreground shadow-elevated"
          : "text-muted-foreground hover:bg-muted hover:text-foreground"
      }`}
    >
      <Icon className="h-4 w-4" />
      <span>{label}</span>
    </Link>
  );
}

function currentLabel(path: string) {
  const all = [...primaryTabs, ...desktopExtra];
  return all.find((t) => t.to === path)?.label ?? "Painel";
}
