import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { X, Loader2, Gift } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import type { Goal, MetricType } from "./types";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <div className="mt-1">{children}</div>
    </label>
  );
}

export default function EditGoalModal({ goal, metric, onClose, onSaved }: {
  goal: Goal; metric: MetricType | undefined; onClose: () => void; onSaved: () => void;
}) {
  const [title, setTitle] = useState(goal.title ?? "");
  const [target, setTarget] = useState(String(goal.target_amount));
  const [current, setCurrent] = useState(String(goal.current_value ?? 0));
  const [periodStart, setPeriodStart] = useState(goal.period_start);
  const [periodEnd, setPeriodEnd] = useState(goal.period_end);
  const [bonusEnabled, setBonusEnabled] = useState(Number(goal.bonus_amount || 0) > 0);
  const [bonusValue, setBonusValue] = useState(String(goal.bonus_amount || ""));

  const save = useMutation({
    mutationFn: async () => {
      const t = Number(target.replace(",", "."));
      const c = Number(current.replace(",", "."));
      if (!t || t <= 0) throw new Error("Meta inválida");
      if (periodEnd < periodStart) throw new Error("Período inválido");
      const bonusNum = bonusEnabled ? Number(bonusValue.replace(",", ".")) || 0 : 0;
      const { error } = await supabase.from("goals").update({
        title: title.trim() || null,
        target_amount: t,
        current_value: isFinite(c) ? c : 0,
        period_start: periodStart,
        period_end: periodEnd,
        bonus_amount: bonusNum,
      }).eq("id", goal.id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Meta atualizada"); onSaved(); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Erro"),
  });

  return (
    <div className="fixed inset-0 z-40 grid place-items-end bg-black/60 backdrop-blur-sm sm:place-items-center" onClick={onClose}>
      <form
        onSubmit={(e) => { e.preventDefault(); save.mutate(); }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-t-3xl border bg-card p-6 shadow-elevated sm:rounded-2xl"
      >
        <div className="mb-4 flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">Editar meta</p>
            <h3 className="text-lg font-semibold">{metric?.name ?? "Meta"}</h3>
          </div>
          <button type="button" onClick={onClose} className="rounded-full p-1.5 text-muted-foreground hover:bg-muted">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3">
          <Field label="Título (opcional)">
            <input value={title} onChange={(e) => setTitle(e.target.value)} className="input" placeholder="Ex: Meta de novembro" />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label={metric?.unit === "count" ? "Meta (qtd)" : "Meta (R$)"}>
              <input required inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} className="input" />
            </Field>
            <Field label="Progresso atual">
              <input inputMode="decimal" value={current} onChange={(e) => setCurrent(e.target.value)} className="input" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="De"><input required type="date" value={periodStart} onChange={(e) => setPeriodStart(e.target.value)} className="input" /></Field>
            <Field label="Até"><input required type="date" value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} className="input" /></Field>
          </div>

          <div className="rounded-xl border border-dashed bg-background/30 p-3">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={bonusEnabled} onChange={(e) => setBonusEnabled(e.target.checked)} className="h-4 w-4 accent-[color:var(--gold)]" />
              <Gift className="h-3.5 w-3.5 text-gold" />
              <span className="text-xs font-semibold">Habilitar bônus automático</span>
            </label>
            {bonusEnabled && (
              <div className="mt-2">
                <input inputMode="decimal" value={bonusValue} onChange={(e) => setBonusValue(e.target.value)} placeholder="Valor do bônus (R$ 30,00)" className="input" />
                <p className="mt-1 text-[10px] text-muted-foreground">
                  Liberado automaticamente quando a meta atingir 100%.
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="mt-5 flex gap-2">
          <button type="button" onClick={onClose} className="flex-1 rounded-lg border py-2.5 text-sm">Cancelar</button>
          <button type="submit" disabled={save.isPending}
            className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-gold-grad py-2.5 text-sm font-semibold text-gold-foreground shadow-gold disabled:opacity-50">
            {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Salvar
          </button>
        </div>

        <style>{`.input{width:100%;border-radius:.5rem;border:1px solid var(--input);background:var(--background);padding:.55rem .75rem;font-size:.875rem;outline:none;font-family:var(--font-sans)}.input:focus{border-color:color-mix(in oklab,var(--gold) 60%,transparent)}`}</style>
      </form>
    </div>
  );
}
