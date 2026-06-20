import { supabase } from "@/integrations/supabase/client";

const NAMES = ["Tião", "Rafa", "Bruno", "Léo", "Igor"];
const SERVICES = [
  { name: "Corte", min: 35, max: 60 },
  { name: "Corte + Barba", min: 55, max: 90 },
  { name: "Barba", min: 25, max: 45 },
  { name: "Pezinho", min: 15, max: 25 },
  { name: "Sobrancelha", min: 15, max: 30 },
  { name: "Platinado", min: 120, max: 220 },
];
const METHODS = ["cash", "pix", "debit", "credit"];

function rand<T>(arr: T[]): T { return arr[Math.floor(Math.random() * arr.length)]; }
function randInt(min: number, max: number) { return Math.floor(Math.random() * (max - min + 1)) + min; }

export async function seedDemoData(shopId: string) {
  // 1) Profissionais
  const { data: existingBarbers } = await supabase
    .from("barbers").select("id").eq("barbershop_id", shopId);

  let barberIds: string[] = (existingBarbers ?? []).map((b) => b.id);

  if (barberIds.length === 0) {
    const rows = NAMES.map((name) => ({
      barbershop_id: shopId,
      name,
      commission_pct: randInt(40, 60),
      active: true,
    }));
    const { data, error } = await supabase.from("barbers").insert(rows).select("id");
    if (error) throw error;
    barberIds = data.map((b) => b.id);
  }

  // 2) Transações dos últimos 30 dias (3-8 por dia)
  const txs: Array<{
    barbershop_id: string;
    barber_id: string;
    amount: number;
    service_name: string;
    payment_method: string;
    occurred_at: string;
  }> = [];

  const now = new Date();
  for (let d = 29; d >= 0; d--) {
    const day = new Date(now);
    day.setDate(now.getDate() - d);
    const count = randInt(3, 8);
    for (let i = 0; i < count; i++) {
      const svc = rand(SERVICES);
      const occurred = new Date(day);
      occurred.setHours(randInt(9, 20), randInt(0, 59), 0, 0);
      txs.push({
        barbershop_id: shopId,
        barber_id: rand(barberIds),
        amount: randInt(svc.min, svc.max),
        service_name: svc.name,
        payment_method: rand(METHODS),
        occurred_at: occurred.toISOString(),
      });
    }
  }

  const { error: txErr } = await supabase.from("transactions").insert(txs);
  if (txErr) throw txErr;

  // 3) Metas do mês corrente para cada barbeiro
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  const fmt = (d: Date) => d.toISOString().slice(0, 10);

  const { data: existingGoals } = await supabase
    .from("goals").select("id").eq("barbershop_id", shopId).eq("period_start", fmt(start));

  if (!existingGoals || existingGoals.length === 0) {
    const goals = barberIds.map((id) => ({
      barbershop_id: shopId,
      barber_id: id,
      period_start: fmt(start),
      period_end: fmt(end),
      target_amount: randInt(4000, 9000),
    }));
    const { error: gErr } = await supabase.from("goals").insert(goals);
    if (gErr) throw gErr;
  }

  return { barbers: barberIds.length, transactions: txs.length };
}
