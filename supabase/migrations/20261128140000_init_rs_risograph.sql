-- 孔版印務社 V1 (prefixed for shared louiswong72871's Project)
-- Tables: rs_profiles, rs_orders, rs_stripe_events
-- Does not alter existing public.profiles, public.orders, or existing auth.users triggers.

create table public.rs_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  display_name text,
  role text not null default 'customer' check (role in ('customer', 'admin')),
  created_at timestamptz not null default now()
);

comment on table public.rs_profiles is 'Louis_work risograph studio user profiles (prefixed to avoid public.profiles)';

create table public.rs_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.rs_profiles (id) on delete cascade,
  paper_size text not null check (paper_size in ('A3', 'A4', 'B4', 'B5')),
  ink_color_count integer not null check (ink_color_count between 1 and 3),
  copy_quantity integer not null check (copy_quantity between 10 and 500),
  r2_object_key text,
  file_name text,
  status text not null default 'pending' check (status in ('pending', 'printing', 'completed')),
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'paid', 'demo')),
  stripe_session_id text,
  revenue_cents integer not null check (revenue_cents >= 0),
  ink_cost_cents integer not null default 0 check (ink_cost_cents >= 0),
  paper_cost_cents integer not null default 0 check (paper_cost_cents >= 0),
  other_cost_cents integer not null default 0 check (other_cost_cents >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.rs_orders is 'Louis_work risograph print orders, costs, and revenue (prefixed to avoid public.orders)';

create unique index rs_orders_stripe_session_id_key
  on public.rs_orders (stripe_session_id)
  where stripe_session_id is not null;

create index rs_orders_user_id_idx on public.rs_orders (user_id);
create index rs_orders_status_idx on public.rs_orders (status);

create table public.rs_stripe_events (
  id text primary key,
  order_id uuid references public.rs_orders (id) on delete cascade,
  processed_at timestamptz not null default now()
);

comment on table public.rs_stripe_events is 'Louis_work Stripe webhook idempotency records';

alter table public.rs_profiles enable row level security;
alter table public.rs_orders enable row level security;
alter table public.rs_stripe_events enable row level security;

create or replace function public.rs_is_admin()
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  select exists (
    select 1
    from public.rs_profiles
    where id = (select auth.uid())
      and role = 'admin'
  );
$$;

revoke all on function public.rs_is_admin() from public, anon;
grant execute on function public.rs_is_admin() to authenticated;

create or replace function private.rs_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.rs_profiles (id, email, display_name, role)
  values (
    new.id,
    new.email,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      nullif(new.raw_user_meta_data ->> 'name', ''),
      split_part(coalesce(new.email, 'customer'), '@', 1)
    ),
    'customer'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function private.rs_handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created_rs
  after insert on auth.users
  for each row execute function private.rs_handle_new_user();

create or replace function public.rs_enforce_order_insert()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  paper_rate integer;
begin
  if auth.uid() is not null and new.user_id is distinct from auth.uid() then
    raise exception 'rs_orders.user_id must match the signed-in user';
  end if;

  paper_rate := case new.paper_size
    when 'B5' then 400
    when 'A4' then 500
    when 'B4' then 700
    when 'A3' then 800
    else null
  end;

  if paper_rate is null then
    raise exception 'invalid paper size';
  end if;

  new.revenue_cents := 12000 + new.copy_quantity * (paper_rate + new.ink_color_count * 350);
  new.paper_cost_cents := round(new.copy_quantity * paper_rate * 0.45)::integer;
  new.ink_cost_cents := round(new.copy_quantity * new.ink_color_count * 350 * 0.4)::integer;
  new.other_cost_cents := 0;
  new.status := 'pending';
  new.payment_status := 'unpaid';
  new.stripe_session_id := null;
  new.updated_at := now();
  return new;
end;
$$;

create trigger rs_orders_enforce_insert
  before insert on public.rs_orders
  for each row execute function public.rs_enforce_order_insert();

create or replace function public.rs_protect_order_update()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if new.user_id is distinct from old.user_id
    or new.paper_size is distinct from old.paper_size
    or new.ink_color_count is distinct from old.ink_color_count
    or new.copy_quantity is distinct from old.copy_quantity
    or new.r2_object_key is distinct from old.r2_object_key
    or new.file_name is distinct from old.file_name
    or new.created_at is distinct from old.created_at
  then
    raise exception 'order identity and print specs are immutable';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger rs_orders_protect_update
  before update on public.rs_orders
  for each row execute function public.rs_protect_order_update();

revoke all on function public.rs_enforce_order_insert() from public, anon, authenticated;
revoke all on function public.rs_protect_order_update() from public, anon, authenticated;

grant select on public.rs_profiles to authenticated;
grant update (display_name) on public.rs_profiles to authenticated;
grant select, insert on public.rs_orders to authenticated;
grant update (
  status,
  payment_status,
  stripe_session_id,
  revenue_cents,
  ink_cost_cents,
  paper_cost_cents,
  other_cost_cents,
  updated_at
) on public.rs_orders to authenticated;

revoke all on public.rs_profiles from anon;
revoke all on public.rs_orders from anon;
revoke all on public.rs_stripe_events from anon, authenticated;

create policy rs_profiles_select_own
  on public.rs_profiles
  for select
  to authenticated
  using ((select auth.uid()) = id);

create policy rs_profiles_select_admin
  on public.rs_profiles
  for select
  to authenticated
  using (public.rs_is_admin());

create policy rs_profiles_update_own
  on public.rs_profiles
  for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create policy rs_orders_select_own
  on public.rs_orders
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy rs_orders_select_admin
  on public.rs_orders
  for select
  to authenticated
  using (public.rs_is_admin());

create policy rs_orders_insert_own
  on public.rs_orders
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy rs_orders_update_admin
  on public.rs_orders
  for update
  to authenticated
  using (public.rs_is_admin())
  with check (public.rs_is_admin());

-- First admin, after that person has signed in once:
--   update public.rs_profiles set role = 'admin' where email = 'you@example.com';
-- The trusted Next.js backend also promotes addresses listed in ADMIN_EMAILS.
