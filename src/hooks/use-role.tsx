import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./use-auth";
import { useCurrentShop } from "./use-current-shop";

export type AppRole = "owner" | "manager" | "barber";

/**
 * Retorna o papel do usuário atual na loja atual.
 * - `owner`: dono da loja (barbershops.owner_id)
 * - `manager`: profile.role === 'manager' vinculado à loja
 * - `barber`: caso contrário (profissional comum)
 *
 * `canManage` = pode editar caixa, metas e excluir lançamentos.
 */
export function useRole() {
  const { user } = useAuth();
  const { data: shop } = useCurrentShop();

  const { data: profileRole } = useQuery({
    queryKey: ["profile_role", user?.id],
    enabled: !!user,
    queryFn: async (): Promise<string | null> => {
      const { data, error } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user!.id)
        .maybeSingle();
      if (error) throw error;
      return (data?.role as string | null) ?? null;
    },
  });

  const isOwner = !!user && !!shop && shop.owner_id === user.id;
  const role: AppRole = isOwner
    ? "owner"
    : profileRole === "manager"
      ? "manager"
      : "barber";

  return {
    role,
    isOwner,
    isManager: role === "manager",
    isBarber: role === "barber",
    canManage: role === "owner" || role === "manager",
  };
}
