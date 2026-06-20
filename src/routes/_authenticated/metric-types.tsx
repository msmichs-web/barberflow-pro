import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Plus, Power, Trash2 } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { useCurrentShop } from "@/hooks/use-current-shop";

export const Route = createFileRoute("/_authenticated/metric-types")({
  component: MetricTypesPage,
});

type MetricType = {
  id: string;
  key: string;
  name: string;
  unit: "BRL" | "count" | "avg";
  active: boolean;
  sort_order: number;
};

function MetricTypesPage() {
  const { data: shop } = useCurrentShop();
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [unit, setUnit] = useState<"BRL" | "count" | "avg">("BRL");

  const { data: types = [] } = useQuery({
    queryKey: ["metric_types", shop?.id],
    enabled: !!shop,
    queryFn: async (): Promise<MetricType[]> => {
      const { data, error } = await supabase
        .from("metric_types")
        .select("id, key, name, unit, active, sort_order")
        .eq("barbershop_id", shop!.id)
        .order("sort_order");
      if (error) throw error;
      return data as MetricType[];
    },
  });

  const create = useMutation({
    mutationFn: async () => {
      const trimmed = name.trim();
      if (!trimmed) throw new Error("Informe um nome");
      const key = trimmed.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "_").slice(0, 40);
      const nextOrder = (types[types.length - 1]?.sort_order ?? 0) + 1;
      const { error } = await supabase.from("metric_types").insert({
        barbershop_id: shop!.id,
        name: trimmed,
        key,
        unit,
        sort_order: nextOrder,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setName("");
      setUnit("BRL");
      toast.success("Tipo de meta criado");
      qc.invalidateQueries({ queryKey: ["metric_types"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Erro"),
  });

  const toggle = useMutation({
    mutationFn: async (t: MetricType) => {
      const { error } = await supabase.from("metric_types").update({ active: !t.active }).eq("id", t.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["metric_types"] }),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("metric_types").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Removido");
      qc.invalidateQueries({ queryKey: ["metric_types"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Não foi possível remover (em uso?)"),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate();
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <Link to="/profile" className="rounded-full p-1 text-muted-foreground hover:bg-muted">
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <h1 className="text-2xl">Tipos de meta</h1>
      </div>
      <p className="-mt-2 text-xs text-muted-foreground">
        Defina o que sua barbearia mede: faturamento, produtos, pacotes, ticket médio, agendamentos, reels…
      </p>

      <form onSubmit={submit} className="rounded-2xl border bg-card p-4 space-y-3">
        <div>
          <label className="text-xs font-medium text-muted-foreground">Nome do tipo</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex: Vendas de produtos"
            className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-gold/60"
          />
        </div>
        <div>
          <label className="text-xs font-medium text-muted-foreground">Unidade</label>
          <div className="mt-1 grid grid-cols-3 gap-2">
            {(["BRL", "count", "avg"] as const).map((u) => (
              <button
                type="button"
                key={u}
                onClick={() => setUnit(u)}
                className={`rounded-lg border px-2 py-2 text-xs font-medium transition ${
                  unit === u ? "border-gold bg-gold/10 text-primary" : "border-input text-muted-foreground"
                }`}
              >
                {u === "BRL" ? "R$" : u === "count" ? "Quantidade" : "Ticket médio"}
              </button>
            ))}
          </div>
        </div>
        <button
          disabled={create.isPending}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-gold-grad py-2.5 text-sm font-semibold text-gold-foreground disabled:opacity-60"
        >
          <Plus className="h-4 w-4" /> Adicionar tipo
        </button>
      </form>

      <ul className="space-y-2">
        {types.map((t) => (
          <li
            key={t.id}
            className={`flex items-center justify-between rounded-2xl border bg-card px-4 py-3 ${
              t.active ? "" : "opacity-50"
            }`}
          >
            <div>
              <div className="text-sm font-medium">{t.name}</div>
              <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
                {t.unit === "BRL" ? "Em reais" : t.unit === "count" ? "Quantidade" : "Ticket médio"}
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => toggle.mutate(t)}
                className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted"
                title={t.active ? "Desativar" : "Ativar"}
              >
                <Power className="h-4 w-4" />
              </button>
              <button
                onClick={() => {
                  if (confirm(`Remover "${t.name}"?`)) remove.mutate(t.id);
                }}
                className="grid h-8 w-8 place-items-center rounded-lg text-destructive hover:bg-destructive/10"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
