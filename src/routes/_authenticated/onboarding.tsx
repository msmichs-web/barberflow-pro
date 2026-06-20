import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent, type ChangeEvent } from "react";
import { toast } from "sonner";
import { Building2, Camera, Loader2, Save } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useCurrentShop, SEGMENTS } from "@/hooks/use-current-shop";

export const Route = createFileRoute("/_authenticated/onboarding")({
  component: ShopSettings,
});

function ShopSettings() {
  const { user } = useAuth();
  const nav = useNavigate();
  const { data: shop, refetch } = useCurrentShop();
  const fileRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [segment, setSegment] = useState("other");
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (shop) {
      setName(shop.name ?? "");
      setPhone(shop.phone ?? "");
      // @ts-expect-error address jsonb
      setAddress(shop.address?.line ?? "");
      setSegment(shop.segment ?? "other");
      setLogoUrl(shop.logo_url ?? null);
    }
  }, [shop]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setBusy(true);

    if (shop) {
      const { error } = await supabase
        .from("barbershops")
        .update({
          name,
          phone: phone || null,
          address: address ? { line: address } : {},
          segment,
          logo_url: logoUrl,
        })
        .eq("id", shop.id);
      setBusy(false);
      if (error) return toast.error(error.message);
      toast.success("Informações atualizadas");
      refetch();
    } else {
      const { error } = await supabase
        .from("barbershops")
        .insert({
          name,
          owner_id: user.id,
          phone: phone || null,
          address: address ? { line: address } : {},
          segment,
          logo_url: logoUrl,
        });
      setBusy(false);
      if (error) return toast.error(error.message);
      toast.success("Empresa criada!");
      nav({ to: "/dashboard" });
    }
  };

  const handleLogoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Arquivo grande demais (máx 2 MB)");
      return;
    }
    setUploading(true);
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "png";
    const path = `${user.id}/${Date.now()}.${ext}`;
    const { error: upErr } = await supabase.storage
      .from("company-logos")
      .upload(path, file, { upsert: true, contentType: file.type });
    if (upErr) {
      setUploading(false);
      toast.error(upErr.message);
      return;
    }
    const { data } = supabase.storage.from("company-logos").getPublicUrl(path);
    setLogoUrl(data.publicUrl);
    setUploading(false);
    toast.success("Logo carregado");
  };

  return (
    <div className="mx-auto mt-2 max-w-md space-y-5">
      <div className="flex flex-col items-center text-center">
        <div className="grid h-12 w-12 place-items-center rounded-xl bg-primary-grad text-primary-foreground shadow-soft">
          <Building2 className="h-6 w-6" />
        </div>
        <h1 className="mt-3 font-display text-xl">
          {shop ? "Configurações da empresa" : "Criar empresa"}
        </h1>
        <p className="mt-1 text-xs text-muted-foreground">
          {shop ? "Atualize as informações quando quiser." : "Cadastro rápido. Você pode mudar depois."}
        </p>
      </div>

      <form onSubmit={submit} className="space-y-4 rounded-2xl border bg-card p-5">
        {/* Logo */}
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="group relative grid h-24 w-24 place-items-center overflow-hidden rounded-2xl border-2 border-dashed border-border bg-muted/50 transition hover:border-primary/60"
          >
            {logoUrl ? (
              <img src={logoUrl} alt="Logo" className="h-full w-full object-cover" />
            ) : (
              <Camera className="h-6 w-6 text-muted-foreground" />
            )}
            {uploading && (
              <div className="absolute inset-0 grid place-items-center bg-background/70">
                <Loader2 className="h-5 w-5 animate-spin text-primary" />
              </div>
            )}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            className="hidden"
            onChange={handleLogoUpload}
          />
          <span className="text-[10px] text-muted-foreground">Clique para enviar (PNG, JPG, máx 2MB)</span>
        </div>

        <Field label="Nome da empresa" required value={name} onChange={setName} placeholder="Ex: Studio Zaltto" />

        <label className="block">
          <span className="text-xs font-medium text-muted-foreground">Segmento</span>
          <select
            value={segment}
            onChange={(e) => setSegment(e.target.value)}
            className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm outline-none focus:border-primary/60"
          >
            {SEGMENTS.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
        </label>

        <Field label="Telefone" value={phone} onChange={setPhone} placeholder="(11) 99999-0000" />
        <Field label="Endereço" value={address} onChange={setAddress} placeholder="Rua, número, bairro" />

        <button
          disabled={busy}
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-primary-grad py-2.5 text-sm font-semibold text-primary-foreground shadow-soft disabled:opacity-50"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {shop ? "Salvar alterações" : "Criar empresa"}
        </button>
      </form>
    </div>
  );
}

function Field({
  label, value, onChange, placeholder, required,
}: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; required?: boolean }) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <input
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm outline-none focus:border-primary/60"
      />
    </label>
  );
}
