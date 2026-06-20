import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./use-auth";

export type Shop = {
  id: string;
  name: string;
  owner_id: string;
  plan: string;
  segment: string | null;
  logo_url: string | null;
  phone: string | null;
};

export function useCurrentShop() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["currentShop", user?.id],
    enabled: !!user,
    queryFn: async (): Promise<Shop | null> => {
      const { data, error } = await supabase
        .from("barbershops")
        .select("*")
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data as Shop | null;
    },
  });
}

export const SEGMENTS: Array<{ value: string; label: string }> = [
  { value: "barbershop", label: "Barbearia" },
  { value: "salon", label: "Salão de beleza" },
  { value: "aesthetics", label: "Clínica de estética" },
  { value: "nails", label: "Manicure / Nail" },
  { value: "tattoo", label: "Estúdio de tatuagem" },
  { value: "fitness", label: "Academia / Estúdio" },
  { value: "auto", label: "Oficina / Lava-rápido" },
  { value: "retail", label: "Loja / Varejo" },
  { value: "food", label: "Restaurante / Food" },
  { value: "services", label: "Prestação de serviços" },
  { value: "other", label: "Outro segmento" },
];

export function segmentLabel(value: string | null | undefined) {
  return SEGMENTS.find((s) => s.value === value)?.label ?? "Empresa";
}
