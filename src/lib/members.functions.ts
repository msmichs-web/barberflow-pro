import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const CreateMemberInput = z.object({
  barbershop_id: z.string().uuid(),
  name: z.string().min(1).max(120),
  email: z.string().email().max(200),
  password: z.string().min(6).max(72),
  commission_pct: z.number().min(0).max(100).default(50),
  phone: z.string().max(40).optional().nullable(),
  specialty: z.string().max(120).optional().nullable(),
});

export const createTeamMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => CreateMemberInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    // Verifica se é dono da empresa
    const { data: shop, error: shopErr } = await supabase
      .from("barbershops")
      .select("id, owner_id")
      .eq("id", data.barbershop_id)
      .maybeSingle();

    if (shopErr) throw new Error(shopErr.message);
    if (!shop || shop.owner_id !== userId) {
      throw new Error("Você não tem permissão para adicionar membros nesta empresa.");
    }

    // Cria conta de auth via admin
    const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: { full_name: data.name },
    });
    if (createErr || !created.user) {
      throw new Error(createErr?.message ?? "Falha ao criar conta do membro");
    }
    const newUserId = created.user.id;

    // Atualiza profile (auto-criado por trigger) com role/barbershop
    await supabaseAdmin
      .from("profiles")
      .upsert({
        id: newUserId,
        full_name: data.name,
        role: "member",
        barbershop_id: data.barbershop_id,
      });

    // Insere registro de membro vinculado
    const { error: barberErr } = await supabaseAdmin.from("barbers").insert({
      barbershop_id: data.barbershop_id,
      profile_id: newUserId,
      name: data.name,
      commission_pct: data.commission_pct,
      phone: data.phone ?? null,
      specialty: data.specialty ?? null,
      active: true,
    });
    if (barberErr) {
      // Rollback do user se falhar
      await supabaseAdmin.auth.admin.deleteUser(newUserId);
      throw new Error(barberErr.message);
    }

    return { user_id: newUserId, email: data.email };
  });
