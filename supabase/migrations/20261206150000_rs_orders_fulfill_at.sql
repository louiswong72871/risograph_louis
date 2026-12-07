-- Customer handover time (交收時間) for 孔版印務社 website orders.
-- Apply after 20261206140000_rs_orders_yearly_ref.sql (yearly Or-001 refs).
-- Does not alter public.profiles, public.orders, c34_*, lesson27_profiles,
-- or other non-rs_* tables. Does not change RLS on those tables.
-- Column is nullable so existing live rows can remain; do not backfill.
-- Apply later; do not auto-apply to the live Supabase project.

alter table public.rs_orders
  add column if not exists fulfill_at timestamptz;

comment on column public.rs_orders.fulfill_at is
  'Customer-chosen handover time as an absolute instant (timestamptz). Display in Asia/Hong_Kong. Null only on orders created before this column existed.';

-- Keep identity, print specs, guest contact, fulfillment, yearly ref, and
-- handover time immutable after insert. service_role still uses this trigger.
-- Replaces the protect function from 20261206140000_rs_orders_yearly_ref.sql
-- so fulfill_at is also locked (and order_year / order_seq stay locked).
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
    or new.fulfill_at is distinct from old.fulfill_at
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
