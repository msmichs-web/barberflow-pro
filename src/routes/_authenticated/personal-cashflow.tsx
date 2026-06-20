import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowDownCircle, ArrowUpCircle, Loader2, Plus, Trash2, Wallet } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useCurrentShop } from "@/hooks/use-current-shop";
import { brl } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/personal-cashflow")({
  component: PersonalCashflow,
});

type Entry = {
  id: string;
  type: "in" | "out";
  amount: number;
  category: string | null;
  description: string | null;
  date: string;
};

function PersonalCashflow() {
  const { user } = useAuth();
  const { data: shop } = useCurrentShop();
  const qc = useQueryClient();

  const [type, setType] = useState<"in" | "out">("out");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");

  const { data: entries = [] } = useQuery({
    queryKey: ["personal_cf", user?.id],
    enabled: !!user,
    queryFn: async (): Promise<Entry[]> => {
      const { data, error } = await supabase
        .from("personal_cash_flow")
        .select("id, type, amount, category, description, date")
        .order("date", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return data as Entry[];
    },
  });

  const totals = entries.reduce(
    (acc, e) => {
      if (e.type === "in") acc.in += Number(e.amount);
      else acc.out += Number(e.amount);
      return acc;
    },
    { in: 0, out: 0 },
  );
  const balance = totals.in - totals.out;

  const add = useMutation({
    mutationFn: async () => {
      if (!user || !shop) throw new Error("Sem sessão");
      const value = Number(amount.replace(",", "."));
      if (!value || value <= 0) throw new Error("Informe um valor válido");
      const { error } = await supabase.from("personal_cash_flow").insert({
        user_id: user.id,
        barbershop_id: shop.id,
        type,
        amount: value,
        category: category || null,
        description: description || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Lançamento registrado");
      setAmount("");
      setCategory("");
      setDescription("");
      qc.invalidateQueries({ queryKey: ["personal_cf"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Erro"),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("personal_cash_flow").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["personal_cf"] }),
  });

  return (
    <div className="space-y-6">
      <header className="flex items-center gap-3">
        <div className="grid h-11 w-11 place-items-center rounded-xl bg-primary-grad text-primary-foreground shadow-soft">
          <Wallet className="h-5 w-5" />
        </div>
        <div>
          <h1 className="font-display text-2xl leading-tight">Carteira</h1>
          <p className="text-xs text-muted-foreground">Seu financeiro pessoal · comissões, ganhos e despesas privadas.</p>
        </div>
      </header>

      <CommissionsBlock />


      <section className="grid grid-cols-3 gap-2">
        <SummaryCard label="Saldo" value={brl(balance)} highlight={balance >= 0 ? "good" : "bad"} />
        <SummaryCard label="Entradas" value={brl(totals.in)} highlight="good" />
        <SummaryCard label="Saídas" value={brl(totals.out)} highlight="bad" />
      </section>

      <form
        onSubmit={(e: FormEvent) => { e.preventDefault(); add.mutate(); }}
        className="space-y-3 rounded-2xl border bg-card p-5"
      >
        <div className="text-sm font-semibold">Novo lançamento</div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setType("in")}
            className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition ${
              type === "in" ? "border-emerald-500/60 bg-emerald-500/10 text-emerald-700" : "text-muted-foreground"
            }`}
          >
            <ArrowUpCircle className="h-4 w-4" /> Entrada
          </button>
          <button
            type="button"
            onClick={() => setType("out")}
            className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition ${
              type === "out" ? "border-destructive/60 bg-destructive/10 text-destructive" : "text-muted-foreground"
            }`}
          >
            <ArrowDownCircle className="h-4 w-4" /> Saída
          </button>
        </div>

        <input
          required value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Valor (R$)"
          inputMode="decimal"
          className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm outline-none focus:border-primary/60"
        />
        <input
          value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Categoria (ex: Almoço, Transporte)"
          className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm outline-none focus:border-primary/60"
        />
        <input
          value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Descrição (opcional)"
          className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm outline-none focus:border-primary/60"
        />

        <button
          disabled={add.isPending}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary-grad py-2.5 text-sm font-semibold text-primary-foreground shadow-soft disabled:opacity-50"
        >
          {add.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          Lançar
        </button>
      </form>

      <section>
        <h2 className="mb-3 text-sm font-semibold text-muted-foreground">Histórico</h2>
        {entries.length === 0 ? (
          <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
            Nenhum lançamento ainda.
          </div>
        ) : (
          <ul className="space-y-2">
            {entries.map((e) => (
              <li key={e.id} className="flex items-center justify-between rounded-xl border bg-card px-4 py-3">
                <div className="flex items-center gap-3">
                  <div className={`grid h-9 w-9 place-items-center rounded-full ${
                    e.type === "in" ? "bg-emerald-500/10 text-emerald-600" : "bg-destructive/10 text-destructive"
                  }`}>
                    {e.type === "in" ? <ArrowUpCircle className="h-4 w-4" /> : <ArrowDownCircle className="h-4 w-4" />}
                  </div>
                  <div>
                    <div className="text-sm font-medium">{brl(Number(e.amount))}</div>
                    <div className="text-xs text-muted-foreground">
                      {e.category ?? "Sem categoria"}
                      {e.description ? ` · ${e.description}` : ""}
                      <span className="ml-1 opacity-70">· {new Date(e.date).toLocaleDateString("pt-BR")}</span>
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => remove.mutate(e.id)}
                  className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-destructive"
                  aria-label="Remover"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function SummaryCard({ label, value, highlight }: { label: string; value: string; highlight: "good" | "bad" | "neutral" }) {
  const color =
    highlight === "good" ? "text-emerald-600" : highlight === "bad" ? "text-destructive" : "text-foreground";
  return (
    <div className="rounded-2xl border bg-card p-3">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className={`mt-1 font-display text-base ${color}`}>{value}</div>
    </div>
  );
}

function CommissionsBlock() {
  const { user } = useAuth();
  const { data: shop } = useCurrentShop();
  const period = new Date().toISOString().slice(0, 7);

  const { data } = useQuery({
    queryKey: ["my_commissions", user?.id, shop?.id, period],
    enabled: !!user && !!shop,
    queryFn: async () => {
      const { data: barber } = await supabase
        .from("barbers")
        .select("id")
        .eq("barbershop_id", shop!.id)
        .eq("profile_id", user!.id)
        .maybeSingle();
      if (!barber) return { total: 0, paid: 0, count: 0 };
      const { data: coms } = await supabase
        .from("commissions")
        .select("commission_value, paid")
        .eq("barber_id", barber.id)
        .eq("period_month", period);
      const rows = coms ?? [];
      const total = rows.reduce((s, c) => s + Number(c.commission_value), 0);
      const paid = rows.filter((c) => c.paid).reduce((s, c) => s + Number(c.commission_value), 0);
      return { total, paid, count: rows.length };
    },
  });

  if (!data || data.count === 0) return null;
  return (
    <section className="rounded-2xl border bg-gradient-to-br from-amber-50 to-card p-4">
      <div className="mb-2 flex items-center justify-between">
        <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Comissões deste mês</div>
        <span className="text-[10px] text-muted-foreground">{data.count} serviços</span>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <SummaryCard label="A receber" value={brl(data.total - data.paid)} highlight="good" />
        <SummaryCard label="Já pagas" value={brl(data.paid)} highlight="neutral" />
        <SummaryCard label="Total mês" value={brl(data.total)} highlight="neutral" />
      </div>
    </section>
  );
}
