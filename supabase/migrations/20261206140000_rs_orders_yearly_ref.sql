-- Yearly shop order references (Or-001) for 孔版印務社.
-- Apply after 20261201200000_rs_example_unit_costs.sql.
-- Display format is Or-001 (no year on screen). Sequence resets each
-- Asia/Hong_Kong calendar year. Cancelled orders keep their number.
-- Does not alter public.profiles, public.orders, c34_*, lesson27_profiles,
-- or other non-rs_* tables. Does not change RLS on those tables.
-- Apply later in the Louis_work Supabase project; do not auto-apply.

create table if not exists public.rs_order_year_counters (
  order_year integer primary key check (order_year >= 1970),
  last_seq integer not null check (last_seq >= 0)
);

comment on table public.rs_order_year_counters is
  'Per Hong Kong calendar year, the last assigned rs_orders.order_seq. Used to allocate Or-NNN atomically.';

alter table public.rs_order_year_counters enable row level security;

revoke all on table public.rs_order_year_counters from public, anon, authenticated;

alter table public.rs_orders
  add column if not exists order_year integer,
  add column if not exists order_seq integer;

comment on column public.rs_orders.order_year is
  'Hong Kong calendar year (Asia/Hong_Kong) of created_at. Part of the unique shop reference with order_seq.';
comment on column public.rs_orders.order_seq is
  'Sequence within order_year, starting at 1 each year. Displayed as Or-001 (padded to 3 digits; no wrap after 999).';

-- Backfill existing rows by Hong Kong year of created_at, then created_at, then id.
with ranked as (
  select
    id,
    extract(year from (created_at at time zone 'Asia/Hong_Kong'))::integer as y,
    row_number() over (
      partition by extract(year from (created_at at time zone 'Asia/Hong_Kong'))::integer
      order by created_at asc, id asc
    )::integer as seq
  from public.rs_orders
  where order_year is null or order_seq is null
)
update public.rs_orders as o
set
  order_year = ranked.y,
  order_seq = ranked.seq
from ranked
where o.id = ranked.id;

-- Seed counters so new inserts continue after backfilled max.
insert into public.rs_order_year_counters (order_year, last_seq)
select order_year, max(order_seq)
from public.rs_orders
where order_year is not null and order_seq is not null
group by order_year
on conflict (order_year) do update
set last_seq = greatest(public.rs_order_year_counters.last_seq, excluded.last_seq);

alter table public.rs_orders
  alter column order_year set not null,
  alter column order_seq set not null;

alter table public.rs_orders
  drop constraint if exists rs_orders_order_year_check;

alter table public.rs_orders
  add constraint rs_orders_order_year_check
  check (order_year >= 1970);

alter table public.rs_orders
  drop constraint if exists rs_orders_order_seq_check;

alter table public.rs_orders
  add constraint rs_orders_order_seq_check
  check (order_seq >= 1);

alter table public.rs_orders
  drop constraint if exists rs_orders_order_year_seq_key;

alter table public.rs_orders
  add constraint rs_orders_order_year_seq_key unique (order_year, order_seq);

create or replace function public.rs_assign_order_ref()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  y integer;
  next_seq integer;
begin
  if new.order_year is not null and new.order_seq is not null then
    y := new.order_year;
    insert into public.rs_order_year_counters (order_year, last_seq)
    values (y, new.order_seq)
    on conflict (order_year) do update
      set last_seq = greatest(public.rs_order_year_counters.last_seq, excluded.last_seq);
    return new;
  end if;

  y := extract(year from (coalesce(new.created_at, now()) at time zone 'Asia/Hong_Kong'))::integer;
  new.order_year := y;

  insert into public.rs_order_year_counters (order_year, last_seq)
  values (y, 1)
  on conflict (order_year) do update
    set last_seq = public.rs_order_year_counters.last_seq + 1
  returning last_seq into next_seq;

  new.order_seq := next_seq;
  return new;
end;
$$;

comment on function public.rs_assign_order_ref() is
  'BEFORE INSERT on rs_orders: allocate order_year / order_seq from Hong Kong calendar year counters.';

revoke all on function public.rs_assign_order_ref() from public, anon, authenticated;

drop trigger if exists rs_orders_assign_ref on public.rs_orders;

create trigger rs_orders_assign_ref
  before insert on public.rs_orders
  for each row
  execute function public.rs_assign_order_ref();

-- Keep yearly reference immutable after insert (with identity / print specs).
create or replace function public.rs_protect_order_update()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if new.user_id is distinct from old.user_id
    or new.paper_size is distinct from old.paper_size
    or new.width_mm is distinct from old.width_mm
    or new.height_mm is distinct from old.height_mm
    or new.ink_color_count is distinct from old.ink_color_count
    or new.copy_quantity is distinct from old.copy_quantity
    or new.r2_object_key is distinct from old.r2_object_key
    or new.file_name is distinct from old.file_name
    or new.created_at is distinct from old.created_at
    or new.guest_name is distinct from old.guest_name
    or new.guest_email is distinct from old.guest_email
    or new.guest_phone is distinct from old.guest_phone
    or new.guest_access_token_hash is distinct from old.guest_access_token_hash
    or new.fulfillment_method is distinct from old.fulfillment_method
    or new.fulfill_address is distinct from old.fulfill_address
    or new.order_year is distinct from old.order_year
    or new.order_seq is distinct from old.order_seq
  then
    raise exception 'order identity and print specs are immutable';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.rs_protect_order_update() from public, anon, authenticated;
revoke all on table public.rs_orders from anon;
