-- Paper inventory for 孔版印務社.
-- Do not apply this to the live shared Supabase project until Louis asks.
-- Demo mode stores the same data in gitignored apps/web/.data/demo-db.json.
-- Do not alter public.profiles, public.orders, c34_*, or existing rs_* tables
-- (including rs_orders and rs_profiles). Paper assignment lives in a new link table.
--
-- Access choice:
-- All writes go through Next.js Route Handlers using the service role
-- (requireAdmin for inbound, new stock items, and settings; order status
-- updates write assignments and deductions).
-- anon and authenticated get no grants on these tables. The service role
-- bypasses RLS; RLS is still enabled as defense in depth.
-- Never add secret or payment-URL columns to these tables.

create table public.rs_paper_stock (
  id uuid primary key default gen_random_uuid(),
  paper_size text not null check (paper_size in ('A3', 'A4', 'A5', 'A6', 'B4', 'B5', 'custom')),
  gsm integer not null check (gsm > 0 and gsm <= 1000),
  color_type text not null check (char_length(btrim(color_type)) between 1 and 40),
  remaining_sheets integer not null default 0,
  low_stock_threshold_sheets integer not null default 50
    check (low_stock_threshold_sheets >= 0 and low_stock_threshold_sheets <= 1000000),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (paper_size, gsm, color_type)
);

comment on table public.rs_paper_stock is
  'Paper SKUs recorded as size + gsm + color/type, with an on-hand sheet count. remaining_sheets may go negative when a job is stocked out beyond on-hand quantity.';
comment on column public.rs_paper_stock.color_type is
  'Shop-facing paper color or stock type, for example 白 or 牛皮.';
comment on column public.rs_paper_stock.remaining_sheets is
  'On-hand sheet count for this SKU. Not a cutting or yield plan.';

create table public.rs_paper_order_links (
  order_id uuid primary key references public.rs_orders (id) on delete cascade,
  paper_stock_id uuid not null references public.rs_paper_stock (id),
  waste_sheets integer not null default 0 check (waste_sheets >= 0 and waste_sheets <= 1000000),
  source_note text,
  chosen_at timestamptz not null default now()
);

comment on table public.rs_paper_order_links is
  'Shop-admin choice of which paper SKU an order will stock out against, plus optional make-ready waste and a short custom-size source-sheet note. Not a column on rs_orders.';
comment on column public.rs_paper_order_links.source_note is
  'Optional short note about which large paper a custom size was cut from. Not a cutting optimizer.';

create table public.rs_paper_order_deductions (
  order_id uuid primary key references public.rs_orders (id) on delete cascade,
  paper_stock_id uuid not null references public.rs_paper_stock (id),
  deducted_at timestamptz not null default now(),
  print_sheets integer not null check (print_sheets > 0),
  waste_sheets integer not null default 0 check (waste_sheets >= 0),
  total_sheets integer not null check (total_sheets > 0),
  status_at_deduction text not null check (status_at_deduction in ('printing', 'completed')),
  source_note text
);

comment on table public.rs_paper_order_deductions is
  'Idempotency record: an order is stocked out at most once, the first time it becomes printing or completed. Returning to pending does not restock or clear this row.';

create table public.rs_paper_stock_movements (
  id uuid primary key default gen_random_uuid(),
  paper_stock_id uuid not null references public.rs_paper_stock (id),
  kind text not null check (kind in ('in', 'out')),
  quantity_sheets integer not null check (quantity_sheets > 0),
  order_id uuid null references public.rs_orders (id) on delete set null,
  note text,
  created_at timestamptz not null default now(),
  created_by uuid null references public.rs_profiles (id)
);

comment on table public.rs_paper_stock_movements is
  'Manual inbound and order stock-out ledger. quantity_sheets is always positive; kind records direction.';

create index rs_paper_stock_movements_stock_created_idx
  on public.rs_paper_stock_movements (paper_stock_id, created_at desc);

create index rs_paper_order_links_stock_idx
  on public.rs_paper_order_links (paper_stock_id);

alter table public.rs_paper_stock enable row level security;
alter table public.rs_paper_order_links enable row level security;
alter table public.rs_paper_order_deductions enable row level security;
alter table public.rs_paper_stock_movements enable row level security;

revoke all on table public.rs_paper_stock from public, anon, authenticated;
revoke all on table public.rs_paper_order_links from public, anon, authenticated;
revoke all on table public.rs_paper_order_deductions from public, anon, authenticated;
revoke all on table public.rs_paper_stock_movements from public, anon, authenticated;

grant select, insert, update, delete on table public.rs_paper_stock to service_role;
grant select, insert, update, delete on table public.rs_paper_order_links to service_role;
grant select, insert, update, delete on table public.rs_paper_order_deductions to service_role;
grant select, insert, update, delete on table public.rs_paper_stock_movements to service_role;
