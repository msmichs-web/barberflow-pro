import { useMemo, useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Building2, Users, X, Loader2, Gift, Wallet, ArrowLeft, ArrowRight, CheckCircle2, Calendar } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { brl, monthRange } from "@/lib/format";
import type { Barber, MetricType } from "./types";

type Period = "daily" | "weekly" | "monthly";

function periodRange(p: Period): { start: string; end: string; label: string } {
  const now = new Date();
  if (p === "daily") {
    const s = now.toISOString().slice(0, 10);
    return { start: s, end: s, label: "Hoje" };
  }
  if (p === "weekly") {
    const s = new Date(now); s.setDate(s.getDate() - ((s.getDay() + 6) % 7));
    const e = new Date(s); e.setDate(e.getDate() + 6);
    return { start: s.toISOString().slice(0, 10), end: e.toISOString().slice(0, 10), label: "Esta semana" };
  }
  const { start, end } = monthRange();
  return {
    start: start.toISOString().slice(0, 10),
    end: new Date(end.getTime() - 86400000).toISOString().slice(0, 10),
    label: "Este mês",
  };
}

export default function GoalModal({
  shopId, presetScope, presetBarberId, metricTypes, barbers, monthTx, onClose, onSaved, isOwner = true,
}: {
  shopId: string;
  presetScope: "shop" | "barber";
  presetBarberId?: string;
  metricTypes: MetricType[];
  barbers: Barber[];
  monthTx: { barber_id: string; amount: number }[];
  onClose: () => void;
  onSaved: () => void;
  isOwner?: boolean;
}) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [kind, setKind] = useState<"shop" | "barber">(isOwner ? presetScope : "barber");
  const [barberId, setBarberId] = useState<string>(presetBarberId ?? (!isOwner && barbers[0] ? barbers[0].id : ""));
  const [period, setPeriod] = useState<Period>("monthly");
  const [target, setTarget] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const revenueMt = metricTypes.find((m) => m.key === "revenue") ?? metricTypes[0];
  const [metricId, setMetricId] = useState(revenueMt?.id ?? "");
  const [bonusEnabled, setBonusEnabled] = useState(false);
  const [bonusValue, setBonusValue] = useState("");

  const range = useMemo(() => periodRange(period), [period]);
  const selectedBarber = barbers.find((b) => b.id === barberId);
  const selectedMetric = metricTypes.find((m) => m.id === metricId);

  const m = useMutation({
    mutationFn: async () => {
      const n = Number(target.replace(/\./g, "").replace(",", "."));
      if (!metricId) throw new Error("Selecione um tipo de meta");
      if (!n || n <= 0) throw new Error("Valor inválido");
      if (kind === "barber" && !barberId) throw new Error("Selecione o profissional");
      const bonusNum = bonusEnabled ? Number(bonusValue.replace(/\./g, "").replace(",", ".")) || 0 : 0;
      const { error } = await supabase.from("goals").insert({
        barbershop_id: shopId,
        metric_type_id: metricId,
        target_amount: n,
        period_start: range.start,
        period_end: range.end,
        bonus_amount: bonusNum,
        barber_id: kind === "shop" ? null : barberId,
        type: period === "monthly" ? "monthly" : period,
        title: null,
      });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Meta criada!"); onSaved(); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Erro"),
  });

  const submit = (e: FormEvent) => { e.preventDefault(); m.mutate(); };

  const canProceed1 = isOwner ? !!kind && (kind === "shop" || !!barberId) : !!barberId;
  const canProceed2 = !!target && Number(target.replace(/\./g, "").replace(",", ".")) > 0;

  const targetNum = Number(target.replace(/\./g, "").replace(",", ".")) || 0;

  return (
    <div className="fixed inset-0 z-40 grid place-items-end bg-black/60 backdrop-blur-sm sm:place-items-center" onClick={onClose}>
      <form
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-t-3xl border bg-card p-5 shadow-elevated sm:rounded-2xl"
      >
        {/* Header */}
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            {step > 1 && (
              <button type="button" onClick={() => setStep((s) => (s - 1) as 1 | 2 | 3)} className="grid h-8 w-8 place-items-center rounded-full hover:bg-muted">
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">Passo {step} de 3</p>
              <h3 className="text-lg font-semibold">
                {step === 1 ? "Para quem?" : step === 2 ? "Quanto e quando?" : "Confirmar"}
              </h3>
            </div>
          </div>
          <button type="button" onClick={onClose} className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground hover:bg-muted">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Indicador de progresso */}
        <div className="mb-5 flex gap-1.5">
          {[1, 2, 3].map((s) => (
            <div
              key={s}
              className={`h-1.5 flex-1 rounded-full transition ${
                s <= step ? "bg-gold-grad" : "bg-secondary"
              }`}
            />
          ))}
        </div>

        {/* Step 1 */}
        {step === 1 && (
          <div className="space-y-3">
            {isOwner && (
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setKind("shop")}
                  className={`flex flex-col items-center gap-2 rounded-2xl border p-5 transition ${
                    kind === "shop" ? "border-gold bg-accent shadow-elevated" : "hover:bg-muted"
                  }`}
                >
                  <span className="grid h-12 w-12 place-items-center rounded-2xl bg-amber-100 text-amber-700">
                    <Building2 className="h-6 w-6" />
                  </span>
                  <span className="text-sm font-semibold">Empresa</span>
                  <span className="text-[10px] text-muted-foreground text-center">Meta global da barbearia</span>
                </button>
                <button
                  type="button"
                  onClick={() => setKind("barber")}
                  className={`flex flex-col items-center gap-2 rounded-2xl border p-5 transition ${
                    kind === "barber" ? "border-gold bg-accent shadow-elevated" : "hover:bg-muted"
                  }`}
                >
                  <span className="grid h-12 w-12 place-items-center rounded-2xl bg-sky-100 text-sky-700">
                    <Users className="h-6 w-6" />
                  </span>
                  <span className="text-sm font-semibold">Profissional</span>
                  <span className="text-[10px] text-muted-foreground text-center">Meta individual</span>
                </button>
              </div>
            )}

            {kind === "barber" && (
              <div>
                <p className="mb-2 text-xs font-medium text-muted-foreground">Selecione o profissional</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {barbers.map((b) => {
                    const on = barberId === b.id;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setBarberId(b.id)}
                        className={`flex items-center gap-2 rounded-xl border p-2.5 text-left transition min-h-[56px] ${
                          on ? "border-gold bg-accent" : "hover:bg-muted"
                        }`}
                      >
                        <span
                          className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-[11px] font-bold text-white"
                          style={{ background: b.avatar_color ?? "#94a3b8" }}
                        >
                          {b.name.slice(0, 2).toUpperCase()}
                        </span>
                        <span className="truncate text-xs font-semibold">{b.name.split(" ")[0]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <button
              type="button"
              disabled={!canProceed1}
              onClick={() => setStep(2)}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-gold-grad py-3 text-sm font-semibold text-gold-foreground shadow-gold disabled:opacity-50"
            >
              Próximo <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Step 2 */}
        {step === 2 && (
          <div className="space-y-4">
            <div>
              <label className="mb-2 block text-xs font-medium text-muted-foreground">
                {selectedMetric?.unit === "count" ? "Meta (quantidade)" : "Valor da meta"}
              </label>
              <div className="flex items-center rounded-2xl border border-input bg-background px-4 py-3 focus-within:border-gold">
                {selectedMetric?.unit !== "count" && (
                  <span className="mr-2 text-lg font-semibold text-muted-foreground">R$</span>
                )}
                <input
                  required
                  autoFocus
                  inputMode="decimal"
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                  placeholder={selectedMetric?.unit === "count" ? "10" : "5.000,00"}
                  className="w-full bg-transparent text-2xl font-bold tabular-nums outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-2 block text-xs font-medium text-muted-foreground">Período</label>
              <div className="grid grid-cols-3 gap-2">
                {(["daily", "weekly", "monthly"] as Period[]).map((p) => {
                  const on = period === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPeriod(p)}
                      className={`rounded-xl border py-3 text-sm font-semibold transition min-h-[48px] ${
                        on ? "border-gold bg-accent" : "hover:bg-muted"
                      }`}
                    >
                      {p === "daily" ? "Diária" : p === "weekly" ? "Semanal" : "Mensal"}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 flex items-center gap-1 text-[10px] text-muted-foreground">
                <Calendar className="h-3 w-3" /> {range.label} ({range.start} → {range.end})
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowAdvanced((s) => !s)}
              className="text-[11px] font-semibold text-muted-foreground hover:text-foreground"
            >
              {showAdvanced ? "− Esconder avançado" : "+ Opções avançadas"}
            </button>

            {showAdvanced && (
              <div className="space-y-3 rounded-xl border border-dashed bg-muted/30 p-3">
                <div>
                  <label className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Tipo de métrica</label>
                  <select
                    value={metricId}
                    onChange={(e) => setMetricId(e.target.value)}
                    className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                  >
                    {metricTypes.map((mt) => <option key={mt.id} value={mt.id}>{mt.name}</option>)}
                  </select>
                </div>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bonusEnabled}
                    onChange={(e) => setBonusEnabled(e.target.checked)}
                    className="h-4 w-4 accent-[color:var(--gold)]"
                  />
                  <Gift className="h-3.5 w-3.5 text-gold" />
                  <span className="text-xs font-semibold">Bônus ao bater 100%</span>
                </label>
                {bonusEnabled && (
                  <input
                    inputMode="decimal"
                    value={bonusValue}
                    onChange={(e) => setBonusValue(e.target.value)}
                    placeholder="R$ 100,00"
                    className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                  />
                )}
              </div>
            )}

            <button
              type="button"
              disabled={!canProceed2}
              onClick={() => setStep(3)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gold-grad py-3 text-sm font-semibold text-gold-foreground shadow-gold disabled:opacity-50"
            >
              Revisar <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Step 3 */}
        {step === 3 && (
          <div className="space-y-3">
            <div className="rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 to-amber-100/40 p-5 text-center">
              <span className="grid h-12 w-12 mx-auto mb-2 place-items-center rounded-2xl bg-amber-500 text-white shadow-elevated">
                <CheckCircle2 className="h-6 w-6" />
              </span>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-900/80">Nova meta</p>
              <p className="mt-1 font-num text-3xl font-bold text-amber-700">
                {selectedMetric?.unit === "count" ? Math.round(targetNum) : brl(targetNum)}
              </p>
              <p className="mt-1 text-xs text-amber-900/80">
                {kind === "shop" ? "Empresa" : selectedBarber?.name ?? "—"} · {range.label.toLowerCase()}
              </p>
              {selectedMetric && (
                <p className="mt-1 text-[10px] text-muted-foreground">{selectedMetric.name}</p>
              )}
            </div>

            {bonusEnabled && bonusValue && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                <Gift className="h-3.5 w-3.5" />
                <span>Bônus de <span className="font-semibold tabular-nums">{brl(Number(bonusValue.replace(/\./g, "").replace(",", ".")) || 0)}</span> ao bater 100%</span>
              </div>
            )}

            {kind === "barber" && selectedBarber && selectedMetric?.key === "revenue" && (() => {
              const cur = monthTx.filter((t) => t.barber_id === barberId).reduce((s, t) => s + Number(t.amount || 0), 0);
              const remaining = Math.max(0, targetNum - cur);
              const rates = (selectedBarber.commission_rates ?? {}) as Record<string, number>;
              const pct = rates.revenue ?? selectedBarber.commission_pct ?? 50;
              const salary = (targetNum * pct) / 100 + (bonusEnabled ? Number(bonusValue.replace(/\./g, "").replace(",", ".")) || 0 : 0);
              return (
                <div className="rounded-xl border border-emerald-200/60 bg-emerald-50/40 p-3 text-[11px]">
                  <div className="flex items-center gap-1.5 mb-1.5">
                    <Wallet className="h-3.5 w-3.5 text-emerald-700" />
                    <span className="font-semibold uppercase tracking-wider text-emerald-900">Projeção ao bater 100%</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <Stat label="Atual" value={brl(cur)} />
                    <Stat label="Falta" value={brl(remaining)} />
                    <Stat label="Salário" value={brl(salary)} highlight />
                  </div>
                </div>
              );
            })()}

            <button
              type="submit"
              disabled={m.isPending}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gold-grad py-3.5 text-sm font-semibold text-gold-foreground shadow-gold disabled:opacity-50"
            >
              {m.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              Criar meta
            </button>
          </div>
        )}
      </form>
    </div>
  );
}

function Stat({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className={`rounded-lg p-2 ${highlight ? "bg-emerald-100" : "bg-background/70"}`}>
      <div className="text-[9px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className={`tabular-nums ${highlight ? "font-bold text-emerald-700" : "text-foreground"}`}>{value}</div>
    </div>
  );
}
