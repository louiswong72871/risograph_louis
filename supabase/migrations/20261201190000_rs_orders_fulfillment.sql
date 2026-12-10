-- Per-order fulfillment (到店自取 / 面交) for 孔版印務社.
-- Apply after 20261201183000_rs_guest_orders_and_profile_contact.sql.
-- Does not alter public.profiles, public.orders, c34_*, lesson27_profiles,
-- or other non-rs_* tables. Does not change RLS on those tables.
-- Guest vs member XOR on rs_orders is unchanged. Anon stays revoked.
-- Apply later in the Louis_work Supabase project; do not auto-apply.

alter table public.rs_orders
  add column if not exists fulfillment_method text,
  add column if not exists fulfill_address text;

comment on column public.rs_orders.fulfillment_method is
  'pickup (到店自取) or meetup (面交). Null only on orders created before this column existed.';
comment on column public.rs_orders.fulfill_address is
  'Address for this order when fulfillment_method is meetup. Null for pickup. Not copied to the profile.';

alter table public.rs_orders
  drop constraint if exists rs_orders_fulfillment_chk;

alter table public.rs_orders
  add constraint rs_orders_fulfillment_chk
  check (
    fulfillment_method is null
    or (
      fulfillment_method = 'pickup'
      and fulfill_address is null
    )
    or (
      fulfillment_method = 'meetup'
      and fulfill_address is not null
      and length(btrim(fulfill_address)) > 0
    )
  );

-- Keep identity, print specs, guest contact, and fulfillment immutable
-- after insert. service_role still uses this trigger.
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
  then
    raise exception 'order identity and print specs are immutable';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.rs_protect_order_update() from public, anon, authenticated;
revoke all on table public.rs_orders from anon;
