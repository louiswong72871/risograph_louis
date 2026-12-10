-- Ink inventory and selected order ink colors for 孔版印務社.
-- Do not apply this to the live shared Supabase project until Louis asks.
-- Demo mode stores the same data in gitignored apps/web/.data/demo-db.json.
-- Do not alter public.profiles, public.orders, c34_*, or existing rs_* tables.
--
-- Access choice:
-- All writes go through Next.js Route Handlers using the service role
-- (requireAdmin for inbound and stock settings; order create / status
-- updates write colors and deductions).
-- authenticated may only SELECT colors for their own orders, and admins
-- may SELECT all order colors. anon and authenticated get no grants on
-- stock, movements, or deductions. The service role bypasses RLS; RLS is
-- still enabled as defense in depth.
-- Never add secret or payment-URL columns to these tables.

create table public.rs_order_ink_colors (
  order_id uuid not null references public.rs_orders (id) on delete cascade,
  color_id text not null check (
    color_id in ('black', 'pink', 'blue', 'yellow', 'green', 'red', 'orange', 'purple')
  ),
  position smallint not null check (position between 1 and 3),
  primary key (order_id, color_id),
  unique (order_id, position)
);

comment on table public.rs_order_ink_colors is
  'Selected Risograph ink colors for an order, aligned with the eight colors on the order form. Specs stay off rs_orders.';
comment on column public.rs_order_ink_colors.position is
  '1-based selection order, at most three colors per order.';

create index rs_order_ink_colors_color_id_idx
  on public.rs_order_ink_colors (color_id);

create table public.rs_ink_stock (
  color_id text primary key check (
    color_id in ('black', 'pink', 'blue', 'yellow', 'green', 'red', 'orange', 'purple')
  ),
  has_drum boolean not null default false,
  remaining_ml integer not null default 0,
  low_stock_threshold_ml integer not null default 200
    check (low_stock_threshold_ml >= 0 and low_stock_threshold_ml <= 100000),
  updated_at timestamptz not null default now()
);

comment on table public.rs_ink_stock is
  'Per-color drum presence and approximate remaining ink in milliliters. remaining_ml may go negative when a job is stocked out beyond on-hand quantity.';
comment on column public.rs_ink_stock.has_drum is
  'Whether a drum for this color is on hand, independent of remaining ink.';
comment on column public.rs_ink_stock.remaining_ml is
  'Approximate remaining milliliters, including bottle stock. Not a coverage-accurate measurement.';

create table public.rs_ink_order_deductions (
  order_id uuid primary key references public.rs_orders (id) on delete cascade,
  deducted_at timestamptz not null default now(),
  usage_ml_per_color integer not null check (usage_ml_per_color > 0),
  status_at_deduction text not null check (status_at_deduction in ('printing', 'completed'))
);

comment on table public.rs_ink_order_deductions is
  'Idempotency record: an order is stocked out at most once, the first time it becomes printing or completed. Returning to pending does not restock or clear this row.';

create table public.rs_ink_stock_movements (
  id uuid primary key default gen_random_uuid(),
  color_id text not null references public.rs_ink_stock (color_id),
  kind text not null check (kind in ('in', 'out')),
  quantity_ml integer not null check (quantity_ml > 0),
  order_id uuid null references public.rs_orders (id) on delete set null,
  note text,
  created_at timestamptz not null default now(),
  created_by uuid null references public.rs_profiles (id)
);

comment on table public.rs_ink_stock_movements is
  'Manual inbound and order stock-out ledger. quantity_ml is always positive; kind records direction.';

create index rs_ink_stock_movements_color_created_idx
  on public.rs_ink_stock_movements (color_id, created_at desc);

insert into public.rs_ink_stock (color_id)
values
  ('black'),
  ('pink'),
  ('blue'),
  ('yellow'),
  ('green'),
  ('red'),
  ('orange'),
  ('purple')
on conflict (color_id) do nothing;

alter table public.rs_order_ink_colors enable row level security;
alter table public.rs_ink_stock enable row level security;
alter table public.rs_ink_order_deductions enable row level security;
alter table public.rs_ink_stock_movements enable row level security;

revoke all on table public.rs_order_ink_colors from public, anon, authenticated;
revoke all on table public.rs_ink_stock from public, anon, authenticated;
revoke all on table public.rs_ink_order_deductions from public, anon, authenticated;
revoke all on table public.rs_ink_stock_movements from public, anon, authenticated;

grant select on table public.rs_order_ink_colors to authenticated;
grant select, insert, update, delete on table public.rs_order_ink_colors to service_role;
grant select, insert, update, delete on table public.rs_ink_stock to service_role;
grant select, insert, update, delete on table public.rs_ink_order_deductions to service_role;
grant select, insert, update, delete on table public.rs_ink_stock_movements to service_role;

create policy rs_order_ink_colors_select_own
  on public.rs_order_ink_colors
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.rs_orders
      where rs_orders.id = order_id
        and rs_orders.user_id = (select auth.uid())
    )
  );

create policy rs_order_ink_colors_select_admin
  on public.rs_order_ink_colors
  for select
  to authenticated
  using (public.rs_is_admin());
