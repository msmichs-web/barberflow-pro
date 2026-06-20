import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Banknote, Smartphone, CreditCard, Loader2, Plus, FileText, Target } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

type Barber = { id: string; name: string };
type MetricType = { id: string; key: string; name: string; unit: string };
type GoalLite = { metric_type_id: string | null; target_amount: number; current_value: number };

const METHODS = [
  { key: "dinheiro", label: "Dinheiro", icon: Banknote },
  { key: "pix", label: "Pix", icon: Smartphone },
  { key: "credito", label: "Crédito", icon: CreditCard },
  { key: "debito", label: "Débito", icon: CreditCard },
  { key: "outros", label: "Outros", icon: FileText },
] as const;

// Mapeia chave técnica → rótulo amigável do tipo de lançamento
const TYPE_LABEL: Record<string, string> = {
  revenue: "Faturamento",
  products: "Produtos",
  packages: "Serviços",
};

export function QuickSaleForm({
  shopId,
  barbers,
  lockedBarberId,
  onSaved,
}: {
  shopId: string;
  barbers: Barber[];
  lockedBarberId?: string | null;
  onSaved?: () => void;
}) {
  const qc = useQueryClient();
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<string>("dinheiro");
  const [barberId, setBarberId] = useState<string>(lockedBarberId ?? barbers[0]?.id ?? "");
  const [description, setDescription] = useState("");
  const [metricTypeId, setMetricTypeId] = useState<string>("");

  const effectiveBarberId = lockedBarberId ?? barberId;

  // Tipos de métrica (BRL) da loja
  const { data: metricTypes = [] } = useQuery<MetricType[]>({
    queryKey: ["metric_types_brl", shopId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("metric_types")
        .select("id, key, name, unit")
        .eq("barbershop_id", shopId)
        .eq("unit", "BRL")
        .eq("active", true)
        .order("sort_order");
      if (error) throw error;
      return (data ?? []) as MetricType[];
    },
    enabled: !!shopId,
  });

  // Metas ativas do profissional no período atual
  const today = new Date().toISOString().slice(0, 10);
  const { data: activeGoals = [] } = useQuery<GoalLite[]>({
    queryKey: ["active_goals_barber", shopId, effectiveBarberId, today],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("goals")
        .select("metric_type_id, target_amount, current_value")
        .eq("barbershop_id", shopId)
        .eq("barber_id", effectiveBarberId)
        .lte("period_start", today)
        .gte("period_end", today);
      if (error) throw error;
      return (data ?? []) as GoalLite[];
    },
    enabled: !!shopId && !!effectiveBarberId,
  });

  const revenueType = useMemo(() => metricTypes.find((m) => m.key === "revenue"), [metricTypes]);

  // Conjunto de metric_type_id que têm meta ativa (null = faturamento)
  const goalMetricIds = useMemo(() => {
    const s = new Set<string>();
    for (const g of activeGoals) {
      s.add(g.metric_type_id ?? (revenueType?.id ?? "revenue"));
    }
    return s;
  }, [activeGoals, revenueType]);

  // Tipos exibidos: prioridade para revenue/products/packages, depois outros BRL com meta
  const visibleTypes = useMemo(() => {
    const pri = ["revenue", "products", "packages"];
    const ordered = [...metricTypes].sort((a, b) => {
      const ai = pri.indexOf(a.key); const bi = pri.indexOf(b.key);
      if (ai === -1 && bi === -1) return 0;
      if (ai === -1) return 1;
      if (bi === -1) return -1;
      return ai - bi;
    });
    return ordered.filter((m) => pri.includes(m.key) || goalMetricIds.has(m.id));
  }, [metricTypes, goalMetricIds]);

  // Default selection = revenue
  useEffect(() => {
    if (!metricTypeId && revenueType) setMetricTypeId(revenueType.id);
  }, [revenueType, metricTypeId]);

  const selectedType = metricTypes.find((m) => m.id === metricTypeId);
  const goalForSelected = activeGoals.find(
    (g) => (g.metric_type_id ?? revenueType?.id) === metricTypeId,
  );

  const m = useMutation({
    mutationFn: async () => {
      const n = Number(amount.replace(",", "."));
      if (!n || n <= 0) throw new Error("Valor inválido");
      if (!effectiveBarberId) throw new Error("Selecione o profissional");
      if (!metricTypeId) throw new Error("Selecione o tipo de lançamento");
      const isRevenue = selectedType?.key === "revenue";
      const { error } = await supabase.from("transactions").insert({
        barbershop_id: shopId,
        barber_id: effectiveBarberId,
        amount: n,
        payment_method: method,
        service_name: selectedType?.name ?? "Lançamento",
        description: description || null,
        // Revenue fica como null para casar com a regra do trigger (NULL OR revenue)
        metric_type_id: isRevenue ? null : metricTypeId,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Lançamento registrado");
      setAmount("");
      setDescription("");
      qc.invalidateQueries();
      onSaved?.();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Erro"),
  });

  const submit = (e: FormEvent) => { e.preventDefault(); m.mutate(); };

  return (
    <form onSubmit={submit} className="rounded-2xl border bg-card p-4 shadow-soft">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">Lançamento operacional</p>
          <h2 className="text-sm font-semibold">Conta nas metas · não no caixa</h2>
        </div>
      </div>

      {/* Tipo de lançamento */}
      {visibleTypes.length > 0 && (
        <div className="mb-2.5">
          <div className="mb-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
            Tipo
          </div>
          <div className="flex flex-wrap gap-1.5">
            {visibleTypes.map((t) => {
              const on = metricTypeId === t.id;
              const hasGoal = goalMetricIds.has(t.id) || (t.key === "revenue" && goalMetricIds.has(t.id));
              const label = TYPE_LABEL[t.key] ?? t.name;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setMetricTypeId(t.id)}
                  className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                    on ? "border-gold bg-gold/10 text-foreground" : "bg-background text-muted-foreground hover:bg-muted"
                  }`}
                >
                  {label}
                  {hasGoal && <Target className="h-3 w-3 text-emerald-500" />}
                </button>
              );
            })}
          </div>
          {goalForSelected && Number(goalForSelected.target_amount) > 0 && (
            <p className="mt-1 text-[10px] text-muted-foreground tabular-nums">
              Meta: R$ {Number(goalForSelected.current_value).toFixed(0)} / R$ {Number(goalForSelected.target_amount).toFixed(0)}
            </p>
          )}
        </div>
      )}

      {/* Método de pagamento (apenas referência operacional) */}
      <div className="grid grid-cols-5 gap-1.5">
        {METHODS.map(({ key, label, icon: Icon }) => {
          const on = method === key;
          return (
            <button
              type="button"
              key={key}
              onClick={() => setMethod(key)}
              className={`flex flex-col items-center gap-0.5 rounded-lg border bg-background px-1 py-2 text-[10px] font-medium transition ${
                on ? "border-gold text-foreground" : "text-muted-foreground hover:bg-muted"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          );
        })}
      </div>

      <div className="mt-2.5 grid grid-cols-3 gap-2">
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
          className="flex items-center justify-center gap-1 rounded-lg bg-gold-grad py-2 text-xs font-semibold text-gold-foreground shadow-gold disabled:opacity-50"
        >
          {m.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
          Lançar
        </button>
      </div>

      {!lockedBarberId ? (
        <select
          value={effectiveBarberId}
          onChange={(e) => setBarberId(e.target.value)}
          className="mt-2 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-gold"
        >
          {barbers.length === 0 && <option value="">Cadastre um profissional</option>}
          {barbers.map((b) => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </select>
      ) : (
        <div className="mt-2 rounded-lg border border-dashed bg-muted/30 px-3 py-2 text-[11px] text-muted-foreground">
          Profissional: <span className="font-semibold text-foreground">{barbers.find(b => b.id === lockedBarberId)?.name ?? "—"}</span>
        </div>
      )}

      <input
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="Observação (opcional)"
        className="mt-2 w-full rounded-lg border border-input bg-background px-3 py-1.5 text-xs outline-none focus:border-gold"
      />
    </form>
  );
}
