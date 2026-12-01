-- Guest print orders and member contact fields for 孔版印務社.
-- Guest contact (稱呼、電郵、電話) lives on the rs_orders row for that order only.
-- Member phone and address live on rs_profiles. Authenticated users may update
-- their own display_name, phone, and address; they still cannot change role.
-- Does not alter public.profiles, public.orders, c34_*, lesson27_profiles,
-- or other non-rs_* tables. Does not change RLS on those tables.
-- Apply this in the Louis_work Supabase project later; do not auto-apply.

alter table public.rs_orders
  alter column user_id drop not null;

alter table public.rs_orders
  add column if not exists guest_name text,
  add column if not exists guest_email text,
  add column if not exists guest_phone text,
  add column if not exists guest_access_token_hash text;

comment on column public.rs_orders.guest_name is
  'Guest 稱呼 for this order only. Null on member orders. Not an account.';
comment on column public.rs_orders.guest_email is
  'Guest email for this order only, used to notify. Null on member orders.';
comment on column public.rs_orders.guest_phone is
  'Guest phone for this order only, used to notify. Null on member orders.';
comment on column public.rs_orders.guest_access_token_hash is
  'SHA-256 hex of the one-time guest access token. Never expose to clients. Null on member orders.';

alter table public.rs_orders
  drop constraint if exists rs_orders_guest_or_member_chk;

alter table public.rs_orders
  add constraint rs_orders_guest_or_member_chk
  check (
    (
      user_id is not null
      and guest_name is null
      and guest_email is null
      and guest_phone is null
      and guest_access_token_hash is null
    )
    or (
      user_id is null
      and guest_name is not null
      and length(btrim(guest_name)) > 0
      and guest_email is not null
      and length(btrim(guest_email)) > 0
      and guest_phone is not null
      and length(btrim(guest_phone)) > 0
      and guest_access_token_hash is not null
      and length(btrim(guest_access_token_hash)) > 0
    )
  );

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
  then
    raise exception 'order identity and print specs are immutable';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.rs_protect_order_update() from public, anon, authenticated;

-- Guest and member orders are only read/written by the service-role Worker.
-- Keep anon off this table so the public anon key cannot list or download
-- anyone else's (or any guest) orders.
revoke all on table public.rs_orders from anon;

alter table public.rs_profiles
  add column if not exists phone text,
  add column if not exists address text;

comment on column public.rs_profiles.phone is
  'Member phone. The signed-in user may update their own value.';
comment on column public.rs_profiles.address is
  'Member address. The signed-in user may update their own value.';

revoke all on table public.rs_profiles from public, anon;
grant select on table public.rs_profiles to authenticated;
grant update (display_name, phone, address) on table public.rs_profiles to authenticated;
