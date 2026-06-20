
-- Profiles
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

-- Barbershops (tenants)
create table public.barbershops (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  plan text not null default 'free',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.barbershops enable row level security;
create index on public.barbershops(owner_id);

-- Barbers (professionals)
create table public.barbers (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  profile_id uuid references auth.users(id) on delete set null,
  name text not null,
  commission_pct numeric(5,2) not null default 50,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.barbers enable row level security;
create index on public.barbers(barbershop_id);
create index on public.barbers(profile_id);

-- Transactions (revenue entries)
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  barber_id uuid not null references public.barbers(id) on delete cascade,
  amount numeric(10,2) not null check (amount >= 0),
  service_name text,
  payment_method text not null default 'cash',
  occurred_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
alter table public.transactions enable row level security;
create index on public.transactions(barbershop_id, occurred_at desc);
create index on public.transactions(barber_id, occurred_at desc);

-- Goals (monthly per-barber targets)
create table public.goals (
  id uuid primary key default gen_random_uuid(),
  barbershop_id uuid not null references public.barbershops(id) on delete cascade,
  barber_id uuid not null references public.barbers(id) on delete cascade,
  period_start date not null,
  period_end date not null,
  target_amount numeric(10,2) not null check (target_amount > 0),
  created_at timestamptz not null default now(),
  unique (barber_id, period_start)
);
alter table public.goals enable row level security;
create index on public.goals(barbershop_id, period_start);

-- Security definer: is user the owner of barbershop?
create or replace function public.is_barbershop_owner(_user uuid, _shop uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.barbershops where id = _shop and owner_id = _user);
$$;

-- Security definer: is user a barber linked to the barbershop?
create or replace function public.is_barbershop_member(_user uuid, _shop uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(
    select 1 from public.barbershops where id = _shop and owner_id = _user
  ) or exists(
    select 1 from public.barbers where barbershop_id = _shop and profile_id = _user
  );
$$;

-- Profiles policies
create policy "profiles_select_own" on public.profiles for select using (auth.uid() = id);
create policy "profiles_update_own" on public.profiles for update using (auth.uid() = id);
create policy "profiles_insert_own" on public.profiles for insert with check (auth.uid() = id);

-- Barbershops policies
create policy "shops_select_members" on public.barbershops for select
  using (public.is_barbershop_member(auth.uid(), id));
create policy "shops_insert_owner" on public.barbershops for insert
  with check (auth.uid() = owner_id);
create policy "shops_update_owner" on public.barbershops for update
  using (auth.uid() = owner_id);
create policy "shops_delete_owner" on public.barbershops for delete
  using (auth.uid() = owner_id);

-- Barbers policies
create policy "barbers_select_members" on public.barbers for select
  using (public.is_barbershop_member(auth.uid(), barbershop_id));
create policy "barbers_cud_owner" on public.barbers for all
  using (public.is_barbershop_owner(auth.uid(), barbershop_id))
  with check (public.is_barbershop_owner(auth.uid(), barbershop_id));

-- Transactions policies
create policy "tx_select_members" on public.transactions for select
  using (public.is_barbershop_member(auth.uid(), barbershop_id));
create policy "tx_cud_owner" on public.transactions for all
  using (public.is_barbershop_owner(auth.uid(), barbershop_id))
  with check (public.is_barbershop_owner(auth.uid(), barbershop_id));

-- Goals policies
create policy "goals_select_members" on public.goals for select
  using (public.is_barbershop_member(auth.uid(), barbershop_id));
create policy "goals_cud_owner" on public.goals for all
  using (public.is_barbershop_owner(auth.uid(), barbershop_id))
  with check (public.is_barbershop_owner(auth.uid(), barbershop_id));

-- updated_at trigger
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;

create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();
create trigger shops_touch before update on public.barbershops
  for each row execute function public.touch_updated_at();

-- Auto-create profile on signup
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.email));
  return new;
end; $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
