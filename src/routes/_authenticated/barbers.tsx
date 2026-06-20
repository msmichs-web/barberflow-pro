import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { KeyRound, Loader2, Pencil, Plus, Save, Trash2, X, Percent, ChevronDown, Archive } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { useCurrentShop } from "@/hooks/use-current-shop";
import { createTeamMember } from "@/lib/members.functions";

export const Route = createFileRoute("/_authenticated/barbers")({
  component: BarbersPage,
});

type Barber = {
  id: string;
  name: string;
  commission_pct: number;
  active: boolean;
  phone: string | null;
  specialty: string | null;
  commission_rates: Record<string, number> | null;
};

type MetricType = { id: string; key: string; name: string; unit: string };

function initials(name: string) {
  return name.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");
}

function BarbersPage() {
  const { data: shop } = useCurrentShop();
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [showInactive, setShowInactive] = useState(false);
  const [name, setName] = useState("");
  const [commission, setCommission] = useState("50");
  const [phone, setPhone] = useState("");
  const [specialty, setSpecialty] = useState("");
  const [createLogin, setCreateLogin] = useState(false);
  const [memberEmail, setMemberEmail] = useState("");
  const [memberPassword, setMemberPassword] = useState("");
  const [editing, setEditing] = useState<Barber | null>(null);
  const inviteMember = useServerFn(createTeamMember);

  const { data: metricTypes = [] } = useQuery({
    queryKey: ["metric_types_active", shop?.id],
    enabled: !!shop,
    queryFn: async (): Promise<MetricType[]> => {
      const { data, error } = await supabase
        .from("metric_types")
        .select("id, key, name, unit")
        .eq("barbershop_id", shop!.id).eq("active", true).order("sort_order");
      if (error) throw error;
      return data as MetricType[];
    },
  });

  const { data: list = [] } = useQuery({
    queryKey: ["barbers", shop?.id],
    enabled: !!shop,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("barbers").select("*").eq("barbershop_id", shop!.id).order("created_at");
      if (error) throw error;
      return data as Barber[];
    },
  });

  const add = useMutation({
    mutationFn: async () => {
      if (!shop) throw new Error("Sem empresa");
      if (createLogin) {
        await inviteMember({
          data: {
            barbershop_id: shop.id,
            name,
            email: memberEmail.trim(),
            password: memberPassword,
            commission_pct: Number(commission),
            phone: phone || null,
            specialty: specialty || null,
          },
        });
      } else {
        const { error } = await supabase.from("barbers").insert({
          barbershop_id: shop.id,
          name,
          commission_pct: Number(commission),
          phone: phone || null,
          specialty: specialty || null,
        });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success(createLogin ? "Membro cadastrado com login" : "Membro adicionado");
      setName(""); setCommission("50"); setPhone(""); setSpecialty("");
      setMemberEmail(""); setMemberPassword(""); setCreateLogin(false);
      setShowForm(false);
      qc.invalidateQueries({ queryKey: ["barbers"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Erro"),
  });

  const save = useMutation({
    mutationFn: async (b: Barber) => {
      const { error } = await supabase.from("barbers").update({
        name: b.name,
        commission_pct: b.commission_pct,
        phone: b.phone,
        specialty: b.specialty,
        active: b.active,
        commission_rates: b.commission_rates ?? {},
      }).eq("id", b.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Atualizado");
      setEditing(null);
      qc.invalidateQueries({ queryKey: ["barbers"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Erro"),
  });

  const remove = useMutation({
    mutationFn: async (b: Barber) => {
      // Verifica histórico antes de excluir
      const { count } = await supabase
        .from("transactions")
        .select("id", { count: "exact", head: true })
        .eq("barber_id", b.id);
      if ((count ?? 0) > 0) {
        // Preserva histórico → arquiva
        const { error } = await supabase
          .from("barbers")
          .update({ active: false })
          .eq("id", b.id);
        if (error) throw error;
        return { archived: true };
      }
      const { error } = await supabase.from("barbers").delete().eq("id", b.id);
      if (error) throw error;
      return { archived: false };
    },
    onSuccess: (res) => {
      toast.success(res.archived ? "Profissional arquivado (histórico preservado)" : "Profissional excluído");
      setEditing(null);
      qc.invalidateQueries({ queryKey: ["barbers"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Erro ao excluir"),
  });

  const visible = list.filter((b) => showInactive ? true : b.active);
  const inactiveCount = list.filter((b) => !b.active).length;

  return (
    <div className="mx-auto max-w-2xl space-y-5 pb-20">
      <header className="flex items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl">Equipe</h1>
          <p className="text-xs text-muted-foreground">
            {list.filter((b) => b.active).length} ativos
            {inactiveCount > 0 ? ` · ${inactiveCount} arquivados` : ""}
          </p>
        </div>
        <button
          onClick={() => setShowForm((v) => !v)}
          className="flex items-center gap-1.5 rounded-lg bg-primary-grad px-3 py-2 text-xs font-semibold text-primary-foreground shadow-soft"
        >
          {showForm ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
          {showForm ? "Fechar" : "Novo"}
        </button>
      </header>

      {showForm && (
        <form
          onSubmit={(e: FormEvent) => { e.preventDefault(); add.mutate(); }}
          className="space-y-3 rounded-2xl border bg-card p-4"
        >
          <input
            required value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome"
            className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm outline-none focus:border-primary/60"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number" min={0} max={100} value={commission} required
              onChange={(e) => setCommission(e.target.value)} placeholder="Comissão %"
              className="rounded-lg border border-input bg-background px-3 py-2.5 text-sm outline-none focus:border-primary/60"
            />
            <input
              value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Telefone"
              className="rounded-lg border border-input bg-background px-3 py-2.5 text-sm outline-none focus:border-primary/60"
            />
          </div>
          <input
            value={specialty} onChange={(e) => setSpecialty(e.target.value)} placeholder="Especialidade (opcional)"
            className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm outline-none focus:border-primary/60"
          />

          <label className="flex items-center gap-2 rounded-lg border border-dashed bg-muted/30 p-2.5 text-xs">
            <input
              type="checkbox" checked={createLogin}
              onChange={(e) => setCreateLogin(e.target.checked)}
              className="accent-[var(--primary)]"
            />
            <KeyRound className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Criar acesso (login)</span>
          </label>

          {createLogin && (
            <div className="space-y-2 rounded-lg border bg-background p-2.5">
              <input
                required type="email" value={memberEmail}
                onChange={(e) => setMemberEmail(e.target.value)}
                placeholder="E-mail"
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary/60"
              />
              <input
                required type="text" value={memberPassword}
                onChange={(e) => setMemberPassword(e.target.value)}
                placeholder="Senha provisória (mín. 6)" minLength={6}
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary/60"
              />
            </div>
          )}

          <button
            disabled={add.isPending}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary-grad py-2.5 text-sm font-semibold text-primary-foreground shadow-soft disabled:opacity-50"
          >
            {add.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            Adicionar
          </button>
        </form>
      )}

      {list.length === 0 ? (
        <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          Ninguém ainda. Adicione o primeiro acima.
        </div>
      ) : (
        <ul className="divide-y divide-border/60 overflow-hidden rounded-2xl border bg-card">
          {visible.map((b) => editing?.id === b.id ? (
            <li key={b.id} className="space-y-2.5 bg-muted/20 p-4">
              <input
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                placeholder="Nome"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number" min={0} max={100} value={editing.commission_pct}
                  onChange={(e) => setEditing({ ...editing, commission_pct: Number(e.target.value) })}
                  className="rounded-lg border border-input bg-background px-3 py-2 text-sm"
                  placeholder="Comissão %"
                />
                <input
                  value={editing.phone ?? ""} placeholder="Telefone"
                  onChange={(e) => setEditing({ ...editing, phone: e.target.value })}
                  className="rounded-lg border border-input bg-background px-3 py-2 text-sm"
                />
              </div>
              <input
                value={editing.specialty ?? ""} placeholder="Especialidade"
                onChange={(e) => setEditing({ ...editing, specialty: e.target.value })}
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
              />

              <details className="rounded-lg border border-dashed bg-background/60 p-2.5">
                <summary className="flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <Percent className="h-3 w-3" /> Comissão por tipo
                  <ChevronDown className="ml-auto h-3 w-3" />
                </summary>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {metricTypes.filter((mt) => mt.unit === "BRL").map((mt) => {
                    const rates = (editing.commission_rates ?? {}) as Record<string, number>;
                    const v = rates[mt.key] ?? "";
                    return (
                      <label key={mt.id} className="block">
                        <span className="text-[10px] text-muted-foreground">{mt.name}</span>
                        <div className="mt-0.5 flex items-center rounded-lg border border-input bg-background">
                          <input
                            type="number" min={0} max={100} step={1}
                            placeholder={String(editing.commission_pct)}
                            value={v}
                            onChange={(e) => {
                              const next = { ...rates };
                              if (e.target.value === "") delete next[mt.key];
                              else next[mt.key] = Number(e.target.value);
                              setEditing({ ...editing, commission_rates: next });
                            }}
                            className="w-full bg-transparent px-2 py-1.5 text-sm outline-none"
                          />
                          <span className="px-2 text-xs text-muted-foreground">%</span>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </details>

              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox" checked={editing.active}
                  onChange={(e) => setEditing({ ...editing, active: e.target.checked })}
                  className="accent-[var(--gold)]"
                />
                Ativo
              </label>

              <div className="flex gap-2 pt-1">
                <button
                  onClick={() => save.mutate(editing)}
                  disabled={save.isPending}
                  className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-gold-grad py-2 text-xs font-semibold text-gold-foreground"
                >
                  {save.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
                  Salvar
                </button>
                <button
                  onClick={() => setEditing(null)}
                  className="rounded-lg border px-3 py-2 text-xs"
                >
                  Cancelar
                </button>
                <button
                  onClick={() => {
                    if (confirm(`Excluir "${editing.name}"?\n\nSe houver histórico financeiro, o profissional será arquivado para preservar os dados.`)) {
                      remove.mutate(editing);
                    }
                  }}
                  disabled={remove.isPending}
                  className="flex items-center justify-center gap-1 rounded-lg border border-destructive/40 px-3 py-2 text-xs text-destructive hover:bg-destructive/10"
                  aria-label="Excluir"
                >
                  {remove.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}
                </button>
              </div>
            </li>
          ) : (
            <li key={b.id} className={`flex items-center gap-3 px-4 py-3 ${!b.active ? "opacity-60" : ""}`}>
              <span
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-[11px] font-semibold text-white"
                style={{ background: "var(--muted-foreground)" }}
              >
                {initials(b.name)}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-sm font-medium">{b.name}</span>
                  {!b.active && (
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[9px] font-medium uppercase text-muted-foreground">
                      Arquivado
                    </span>
                  )}
                </div>
                <div className="truncate text-[11px] text-muted-foreground">
                  {b.commission_pct}%{b.specialty ? ` · ${b.specialty}` : ""}{b.phone ? ` · ${b.phone}` : ""}
                </div>
              </div>
              <button
                onClick={() => setEditing(b)}
                className="rounded-lg p-2 text-muted-foreground hover:bg-muted"
                aria-label="Editar"
              >
                <Pencil className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {inactiveCount > 0 && (
        <button
          onClick={() => setShowInactive((v) => !v)}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed py-2 text-[11px] text-muted-foreground hover:bg-muted/30"
        >
          <Archive className="h-3 w-3" />
          {showInactive ? "Ocultar arquivados" : `Mostrar arquivados (${inactiveCount})`}
        </button>
      )}
    </div>
  );
}
