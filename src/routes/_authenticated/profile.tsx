import { createFileRoute, Link } from "@tanstack/react-router";
import { LogOut, Users, Building2, ChevronRight, Sliders } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useCurrentShop } from "@/hooks/use-current-shop";

export const Route = createFileRoute("/_authenticated/profile")({
  component: ProfilePage,
});

function ProfilePage() {
  const { user, signOut } = useAuth();
  const { data: shop } = useCurrentShop();
  const initials = (user?.email ?? "U").slice(0, 2).toUpperCase();

  const items = [
    { to: "/barbers", icon: Users, label: "Equipe", desc: "Profissionais e comissões" },
    { to: "/metric-types", icon: Sliders, label: "Tipos de meta", desc: "Faturamento, produtos, reels…" },
    { to: "/onboarding", icon: Building2, label: "Barbearia", desc: shop?.name ?? "Configurar" },
  ] as const;

  return (
    <div className="space-y-6">
      <div className="flex flex-col items-center text-center">
        <div className="grid h-20 w-20 place-items-center rounded-full bg-primary text-2xl font-semibold text-primary-foreground">
          {initials}
        </div>
        <div className="mt-3 text-base font-semibold">{user?.email}</div>
        {shop && <div className="text-xs text-muted-foreground">{shop.name}</div>}
      </div>

      <ul className="space-y-2">
        {items.map((it) => (
          <li key={it.to}>
            <Link
              to={it.to}
              className="flex items-center justify-between rounded-2xl border bg-card px-4 py-3.5 transition hover:border-gold/40"
            >
              <div className="flex items-center gap-3">
                <div className="grid h-9 w-9 place-items-center rounded-xl bg-muted">
                  <it.icon className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-sm font-medium">{it.label}</div>
                  <div className="text-xs text-muted-foreground">{it.desc}</div>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </Link>
          </li>
        ))}
      </ul>

      <button
        onClick={() => signOut()}
        className="flex w-full items-center justify-center gap-2 rounded-2xl border border-destructive/30 bg-destructive/5 py-3 text-sm font-medium text-destructive hover:bg-destructive/10"
      >
        <LogOut className="h-4 w-4" /> Sair
      </button>
    </div>
  );
}
