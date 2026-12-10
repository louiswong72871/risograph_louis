-- Allow unpaid + pending customers to edit fulfillment, and allow payment_status = cancelled.
-- Apply after 20261206160000_rs_orders_fulfillment_mail.sql.
-- Does not alter public.profiles, public.orders, c34_*, lesson27_profiles,
-- or other non-rs_* tables. Does not change RLS on those tables.
-- Apply later; do not auto-apply to the live Supabase project.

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
    and pg_get_constraintdef(con.oid) ilike '%payment_status%';

  if constraint_name is not null then
    execute format('alter table public.rs_orders drop constraint %I', constraint_name);
  end if;
end $$;

alter table public.rs_orders
  add constraint rs_orders_payment_status_check
  check (payment_status in ('unpaid', 'paid', 'demo', 'awaiting_payme', 'cancelled'));

-- order_year / order_seq stay immutable always.
-- fulfillment_method / fulfill_address / fulfill_at may change only while
-- payment_status is unpaid and print status is pending.
create or replace function public.rs_protect_order_update()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  fulfill_locked boolean;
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
    or new.order_year is distinct from old.order_year
    or new.order_seq is distinct from old.order_seq
  then
    raise exception 'order identity and print specs are immutable';
  end if;

  fulfill_locked := not (old.payment_status = 'unpaid' and old.status = 'pending');
  if fulfill_locked
    and (
      new.fulfillment_method is distinct from old.fulfillment_method
      or new.fulfill_address is distinct from old.fulfill_address
      or new.fulfill_at is distinct from old.fulfill_at
    )
  then
    raise exception 'order identity and print specs are immutable';
  end if;

  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.rs_protect_order_update() from public, anon, authenticated;
revoke all on table public.rs_orders from anon;
