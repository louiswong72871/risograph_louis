-- Add 郵寄到地址 (mail) fulfillment for 孔版印務社.
-- Apply after 20261206150000_rs_orders_fulfill_at.sql.
-- Reuses fulfill_address for meetup and mail. Pickup still has no address.
-- Does not alter public.profiles, public.orders, c34_*, lesson27_profiles,
-- or other non-rs_* tables. Does not change RLS on those tables.
-- Apply later; do not auto-apply to the live Supabase project.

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
    or (
      fulfillment_method = 'mail'
      and fulfill_address is not null
      and length(btrim(fulfill_address)) > 0
    )
  );

comment on column public.rs_orders.fulfillment_method is
  'pickup (到店自取), meetup (面交), or mail (郵寄到地址). Null only on orders created before this column existed.';
comment on column public.rs_orders.fulfill_address is
  'Address for this order when fulfillment_method is meetup or mail. Null for pickup. Not copied to the profile.';
