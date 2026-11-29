-- Add A5, A6, and custom paper, and store custom width_mm / height_mm.
-- Existing A3, A4, B4, and B5 rows stay valid. B4 and B5 are no longer offered
-- on the order form, but old rows must still pass the check.
-- Apply this once on the shared project before inserting A5, A6, or custom orders.
-- Do not re-run 20261128140000_init_rs_risograph.sql.
-- The web app selects width_mm and height_mm, so apply this before deploying that code.

alter table public.rs_orders
  add column width_mm integer,
  add column height_mm integer;

comment on column public.rs_orders.width_mm is
  'Custom paper width in millimeters. Required when paper_size is custom; otherwise null.';
comment on column public.rs_orders.height_mm is
  'Custom paper height in millimeters. Required when paper_size is custom; otherwise null.';

alter table public.rs_orders drop constraint if exists rs_orders_paper_size_check;

do $$
declare
  constraint_name text;
begin
  select con.conname into constraint_name
  from pg_constraint con
  join pg_class rel on rel.oid = con.conrelid
  join pg_namespace nsp on nsp.oid = rel.relnamespace
  where nsp.nspname = 'public'
    and rel.relname = 'rs_orders'
    and con.contype = 'c'
    and pg_get_constraintdef(con.oid) ilike '%paper_size%'
    and pg_get_constraintdef(con.oid) not ilike '%width_mm%';

  if constraint_name is not null then
    execute format('alter table public.rs_orders drop constraint %I', constraint_name);
  end if;
end $$;

alter table public.rs_orders
  add constraint rs_orders_paper_size_check
  check (paper_size in ('A3', 'A4', 'A5', 'A6', 'B4', 'B5', 'custom'));

alter table public.rs_orders
  add constraint rs_orders_custom_dimensions_check
  check (
    (
      paper_size = 'custom'
      and width_mm is not null
      and height_mm is not null
      and width_mm >= 50
      and height_mm >= 50
      and least(width_mm, height_mm) <= 297
      and greatest(width_mm, height_mm) <= 420
    )
    or (
      paper_size <> 'custom'
      and width_mm is null
      and height_mm is null
    )
  );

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

  if new.paper_size = 'custom' then
    if new.width_mm is null or new.height_mm is null
      or new.width_mm < 50 or new.height_mm < 50
      or least(new.width_mm, new.height_mm) > 297
      or greatest(new.width_mm, new.height_mm) > 420
    then
      raise exception 'custom paper size is out of range';
    end if;
    -- max(A6, round(A4 * area / A4 area)). Same formula as paperPricePerCopyCents().
    paper_rate := greatest(
      200,
      round((500::numeric * new.width_mm * new.height_mm) / (210 * 297))
    )::integer;
  elsif new.width_mm is not null or new.height_mm is not null then
    raise exception 'width_mm and height_mm are only for custom paper';
  else
    paper_rate := case new.paper_size
      when 'B5' then 400
      when 'A4' then 500
      when 'B4' then 700
      when 'A3' then 800
      when 'A5' then 300
      when 'A6' then 200
      else null
    end;
  end if;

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
  then
    raise exception 'order identity and print specs are immutable';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.rs_enforce_order_insert() from public, anon, authenticated;
revoke all on function public.rs_protect_order_update() from public, anon, authenticated;
