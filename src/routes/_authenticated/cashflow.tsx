import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowUpRight, ArrowDownRight, Loader2, Plus, Trash2, Pencil,
  Banknote, Smartphone, CreditCard, Building2, Users as UsersIcon,
  ShoppingBag, Megaphone, Wrench, Receipt, FileText, ChevronDown,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { useCurrentShop } from "@/hooks/use-current-shop";
import { useRole } from "@/hooks/use-role";
import { brl, compactBrl, monthRange } from "@/lib/format";
import { CashReconciliation } from "@/components/cash-reconciliation";

export const Route = createFileRoute("/_authenticated/cashflow")({
  component: CashFlowPage,
});

type CashRow = {
  id: string;
  type: "in" | "out";
  category: string | null;
  amount: number;
  description: string | null;
  date: string;
  closed_at: string | null;
};




const IN_METHODS = [
  { key: "Dinheiro", icon: Banknote },
  { key: "Pix", icon: Smartphone },
  { key: "Crédito", icon: CreditCard },
  { key: "Débito", icon: CreditCard },
  { key: "Outros", icon: FileText },
] as const;

const OUT_CATEGORIES = [
  { key: "Insumos", icon: ShoppingBag },
  { key: "Aluguel", icon: Building2 },
  { key: "Funcionários", icon: UsersIcon },
  { key: "Marketing", icon: Megaphone },
  { key: "Manutenção", icon: Wrench },
  { key: "Impostos", icon: Receipt },
  { key: "Outros", icon: FileText },
] as const;

function CashFlowPage() {
  const { data: shop, isLoading } = useCurrentShop();
  const { canManage } = useRole();

  if (isLoading) return <div className="grid min-h-[40vh] place-items-center text-sm text-muted-foreground">Carregando…</div>;
  if (!shop) return <div className="text-sm text-muted-foreground">Sem empresa.</div>;

  return <CashFlowInner shopId={shop.id} canManage={canManage} />;
}

function CashFlowInner({ shopId, canManage }: { shopId: string; canManage: boolean }) {
  const qc = useQueryClient();
  const today = new Date().toISOString().slice(0, 10);
  const { start, end } = useMemo(() => monthRange(), []);
  const periodStart = start.toISOString().slice(0, 10);
  const monthEndStr = new Date(end.getTime() - 86400000).toISOString().slice(0, 10);

  const [selectedDate, setSelectedDate] = useState<string>(today);

  const { data: monthRows = [] } = useQuery({
    queryKey: ["cf_month", shopId, periodStart, monthEndStr],
    queryFn: async (): Promise<CashRow[]> => {
      const { data, error } = await supabase
        .from("cash_flow")
        .select("id, type, category, amount, description, date, closed_at")
        .eq("barbershop_id", shopId)
        .gte("date", periodStart)
        .lte("date", monthEndStr)
        .order("date", { ascending: false });
      if (error) throw error;
      return (data as CashRow[]) ?? [];
    },
  });
  const dayRows = useMemo(
    () => monthRows.filter((r) => r.date === selectedDate),
    [monthRows, selectedDate],
  );

  const dayIn = dayRows.filter(r => r.type === "in").reduce((s, r) => s + Number(r.amount), 0);
  const dayOut = dayRows.filter(r => r.type === "out").reduce((s, r) => s + Number(r.amount), 0);
  const dayNet = dayIn - dayOut;

  const monthIn = monthRows.filter(r => r.type === "in").reduce((s, r) => s + Number(r.amount), 0);
  const monthOut = monthRows.filter(r => r.type === "out").reduce((s, r) => s + Number(r.amount), 0);
  const monthNet = monthIn - monthOut;


  // Agrupar dias do mês
  const daysSummary = useMemo(() => {
    const map = new Map<string, { in: number; out: number }>();
    for (const r of monthRows) {
      const cur = map.get(r.date) ?? { in: 0, out: 0 };
      if (r.type === "in") cur.in += Number(r.amount);
      else cur.out += Number(r.amount);
      map.set(r.date, cur);
    }
    return Array.from(map.entries())
      .map(([date, v]) => ({ date, ...v, net: v.in - v.out }))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [monthRows]);

  const refresh = () => qc.invalidateQueries({ queryKey: ["cf_month", shopId] });

  return (
    <div className="space-y-5">
      <header className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">Financeiro da empresa</p>
          <h1 className="font-display text-2xl font-semibold tracking-tight md:text-3xl">Caixa Diário</h1>
          <p className="text-xs text-muted-foreground">Registre o dinheiro real do dia. O sistema confere com as vendas lançadas pelos profissionais.</p>
        </div>
        <div className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${
          monthNet >= 0 ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"
        }`}>
          Líquido mês {compactBrl(monthNet)}
        </div>
      </header>

      {/* Conferência caixa × faturamento do dia selecionado */}
      <CashReconciliation shopId={shopId} date={selectedDate} />

      {/* KPIs do mês */}
      <section className="grid grid-cols-3 gap-2">
        <KPI label="Entradas do mês" value={brl(monthIn)} tone="emerald" />
        <KPI label="Despesas do mês" value={brl(monthOut)} tone="rose" />
        <KPI label="Resultado" value={brl(monthNet)} tone={monthNet >= 0 ? "emerald" : "rose"} />
      </section>

      {/* Seletor de data + resumo do dia */}
      <section className="rounded-2xl border bg-card p-5 shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <label className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Data</label>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              max={today}
              className="ml-2 rounded-lg border border-input bg-background px-3 py-1.5 text-sm"
            />
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700">+ {brl(dayIn)}</span>
            <span className="rounded-full bg-rose-50 px-2.5 py-1 font-semibold text-rose-700">− {brl(dayOut)}</span>
            <span className={`rounded-full px-2.5 py-1 font-semibold ${dayNet >= 0 ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"}`}>
              = {brl(dayNet)}
            </span>
          </div>
        </div>

        {canManage ? (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <QuickEntry shopId={shopId} date={selectedDate} type="in" options={IN_METHODS} onSaved={refresh} />
            <QuickEntry shopId={shopId} date={selectedDate} type="out" options={OUT_CATEGORIES} onSaved={refresh} />
          </div>
        ) : (
          <p className="mt-4 rounded-xl border border-dashed p-4 text-center text-xs text-muted-foreground">
            Apenas gestores podem lançar no caixa.
          </p>
        )}


        {/* Lançamentos do dia */}
        <div className="mt-5">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Lançamentos do dia ({dayRows.length})
          </h3>
          {dayRows.length === 0 ? (
            <p className="rounded-xl border border-dashed p-6 text-center text-xs text-muted-foreground">
              Nenhum lançamento neste dia.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {dayRows.map((r) => (
                <EntryRow key={r.id} row={r} canManage={canManage} onChanged={refresh} />
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Histórico mensal */}
      <DetailsCard title="Histórico do mês" hint={`${daysSummary.length} dias com movimento`}>
        {daysSummary.length === 0 ? (
          <p className="rounded-xl border border-dashed p-6 text-center text-xs text-muted-foreground">
            Sem movimentos no mês.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {daysSummary.map((d) => {
              const isSel = d.date === selectedDate;
              const dt = new Date(d.date + "T00:00");
              return (
                <li key={d.date}>
                  <button
                    onClick={() => setSelectedDate(d.date)}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left text-xs transition ${
                      isSel ? "border-gold bg-accent/50" : "hover:bg-muted/40"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold">{dt.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "short" })}</div>
                      <div className="text-[10px] text-muted-foreground">
                        +{compactBrl(d.in)} · −{compactBrl(d.out)}
                      </div>
                    </div>
                    <span className={`shrink-0 text-sm font-semibold tabular-nums ${d.net >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                      {brl(d.net)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </DetailsCard>

      <p className="text-center text-[11px] text-muted-foreground">
        Para lançar resultados de metas, vá em <Link to="/goals" className="text-gold hover:underline">Metas</Link>.
      </p>
    </div>
  );
}

function QuickEntry({ shopId, date, type, options, onSaved }: {
  shopId: string;
  date: string;
  type: "in" | "out";
  options: ReadonlyArray<{ key: string; icon: React.ComponentType<{ className?: string }> }>;
  onSaved: () => void;
}) {
  const [category, setCategory] = useState<string>(options[0].key);
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");

  const m = useMutation({
    mutationFn: async () => {
      const n = Number(amount.replace(",", "."));
      if (!n || n <= 0) throw new Error("Valor inválido");
      const { error } = await supabase.from("cash_flow").insert({
        barbershop_id: shopId,
        type,
        amount: n,
        category,
        description: description || null,
        date,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(type === "in" ? "Entrada lançada" : "Saída lançada");
      setAmount("");
      setDescription("");
      onSaved();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Erro"),
  });

  const submit = (e: FormEvent) => { e.preventDefault(); m.mutate(); };
  const isIn = type === "in";

  return (
    <form onSubmit={submit} className={`rounded-xl border p-3 ${isIn ? "bg-emerald-50/40" : "bg-rose-50/40"}`}>
      <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold">
        {isIn ? <ArrowUpRight className="h-4 w-4 text-emerald-700" /> : <ArrowDownRight className="h-4 w-4 text-rose-700" />}
        <span className={isIn ? "text-emerald-700" : "text-rose-700"}>
          {isIn ? "Nova entrada" : "Nova saída"}
        </span>
      </div>
      <div className="grid grid-cols-3 gap-1 sm:grid-cols-4">
        {options.map(({ key, icon: Icon }) => {
          const on = category === key;
          return (
            <button
              type="button"
              key={key}
              onClick={() => setCategory(key)}
              className={`flex flex-col items-center gap-0.5 rounded-lg border bg-card px-1 py-1.5 text-[10px] font-medium transition ${
                on ? "border-gold text-foreground" : "text-muted-foreground hover:bg-muted"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {key}
            </button>
          );
        })}
      </div>
      <div className="mt-2 grid grid-cols-3 gap-1.5">
        <input
          required
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="R$ 0,00"
          className="col-span-2 rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-gold"
        />
        <button
          disabled={m.isPending}
          className={`flex items-center justify-center gap-1 rounded-lg py-2 text-xs font-semibold text-white shadow-soft disabled:opacity-50 ${
            isIn ? "bg-emerald-600 hover:bg-emerald-700" : "bg-rose-600 hover:bg-rose-700"
          }`}
        >
          {m.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
          Lançar
        </button>
      </div>
      <input
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="Descrição (opcional)"
        className="mt-1.5 w-full rounded-lg border border-input bg-background px-3 py-1.5 text-xs outline-none focus:border-gold"
      />
    </form>
  );
}

function EntryRow({ row, canManage, onChanged }: { row: CashRow; canManage: boolean; onChanged: () => void }) {
  const [editing, setEditing] = useState(false);
  const [amount, setAmount] = useState(String(row.amount).replace(".", ","));
  const [description, setDescription] = useState(row.description ?? "");

  const save = useMutation({
    mutationFn: async () => {
      const n = Number(amount.replace(",", "."));
      if (!n || n <= 0) throw new Error("Valor inválido");
      const { error } = await supabase.from("cash_flow").update({
        amount: n,
        description: description || null,
      }).eq("id", row.id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Atualizado"); setEditing(false); onChanged(); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Erro"),
  });

  const remove = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("cash_flow").delete().eq("id", row.id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Removido"); onChanged(); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Erro"),
  });

  const isIn = row.type === "in";
  return (
    <li className="rounded-xl border bg-background/40 px-3 py-2">
      {editing ? (
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
            {isIn ? "+" : "−"} {row.category ?? "—"}
          </div>
          <input
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            inputMode="decimal"
            className="w-28 rounded-md border border-input bg-background px-2 py-1 text-sm outline-none focus:border-gold"
          />
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="descrição"
            className="min-w-0 flex-1 rounded-md border border-input bg-background px-2 py-1 text-xs outline-none focus:border-gold"
          />
          <button
            onClick={() => save.mutate()}
            disabled={save.isPending}
            className="rounded-md bg-gold-grad px-2.5 py-1 text-[11px] font-semibold text-gold-foreground shadow-gold disabled:opacity-50"
          >
            Salvar
          </button>
          <button onClick={() => setEditing(false)} className="text-[11px] text-muted-foreground hover:text-foreground">
            Cancelar
          </button>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className={`grid h-8 w-8 place-items-center rounded-lg ${isIn ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"}`}>
              {isIn ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <div className="truncate text-xs font-semibold">{row.category ?? "Sem categoria"}</div>
                {row.closed_at && (
                  <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-amber-800">Fechado</span>
                )}
              </div>
              {row.description && <div className="truncate text-[10px] text-muted-foreground">{row.description}</div>}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <span className={`text-sm font-semibold tabular-nums ${isIn ? "text-emerald-700" : "text-rose-700"}`}>
              {isIn ? "+" : "−"}{brl(Number(row.amount))}
            </span>
            {canManage && !row.closed_at && (
              <>
                <button
                  onClick={() => setEditing(true)}
                  className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                  aria-label="Editar"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => { if (confirm("Remover este lançamento?")) remove.mutate(); }}
                  className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  aria-label="Remover"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </>
            )}
            {canManage && row.closed_at && (
              <button
                onClick={() => { if (confirm("Remover esta linha? A venda gerada também será apagada.")) remove.mutate(); }}
                className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                aria-label="Remover"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

        </div>
      )}
    </li>
  );
}

function KPI({ label, value, tone }: { label: string; value: string; tone: "emerald" | "rose" }) {
  const cls = tone === "emerald" ? "text-emerald-700" : "text-rose-700";
  return (
    <div className="rounded-2xl border bg-card p-3 shadow-sm">
      <div className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className={`mt-1 font-display text-base font-semibold tabular-nums ${cls}`}>{value}</div>
    </div>
  );
}

function DetailsCard({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="overflow-hidden rounded-2xl border bg-card shadow-soft">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition hover:bg-muted/40"
      >
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">Detalhe</p>
          <h2 className="truncate text-base font-semibold">{title}</h2>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
          <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
        </div>
      </button>
      {open && <div className="border-t px-5 pb-5 pt-4">{children}</div>}
    </section>
  );
}


