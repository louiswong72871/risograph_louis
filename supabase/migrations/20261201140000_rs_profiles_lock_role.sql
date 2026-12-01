-- Lock rs_profiles so a signed-in user cannot self-assign shop admin.
-- Restores the intended column grants from 20261128140000_init_rs_risograph.sql:
-- authenticated may SELECT, and UPDATE only display_name on their own row.
-- Does not alter public.orders, public.leads, lesson27_profiles, or other non-rs_* tables.
-- Existing admin rows stay admin. New admin promotion is only via service role or SQL
-- (or the trusted backend that uses the service role). Do not put ADMIN_EMAILS in this file.
--
-- Do not subquery public.rs_profiles from the UPDATE policy itself; that recurses.

revoke all on table public.rs_profiles from public, anon, authenticated;

grant select on table public.rs_profiles to authenticated;
grant update (display_name) on table public.rs_profiles to authenticated;

-- No INSERT policy for authenticated. New rows come from private.rs_handle_new_user
-- (role defaults to customer) or from the service-role backend upsert.

create or replace function private.rs_profile_identity_unchanged(
  check_id uuid,
  check_role text,
  check_email text,
  check_created_at timestamptz
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    (select auth.uid()) = check_id
    and exists (
      select 1
      from public.rs_profiles as p
      where p.id = (select auth.uid())
        and p.role is not distinct from check_role
        and p.email is not distinct from check_email
        and p.created_at is not distinct from check_created_at
    );
$$;

revoke all on function private.rs_profile_identity_unchanged(uuid, text, text, timestamptz)
  from public, anon, authenticated;
grant execute on function private.rs_profile_identity_unchanged(uuid, text, text, timestamptz)
  to authenticated;

drop policy if exists rs_profiles_update_own on public.rs_profiles;

create policy rs_profiles_update_own
  on public.rs_profiles
  for update
  to authenticated
  using ((select auth.uid()) = id)
  with check (
    (select auth.uid()) = id
    and private.rs_profile_identity_unchanged(id, role, email, created_at)
  );

-- Defense in depth: compare OLD and NEW for authenticated sessions only.
-- service_role and SQL as postgres can still change role.
create or replace function public.rs_protect_profile_update()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if current_user = 'authenticated'
     and (
       new.id is distinct from old.id
       or new.email is distinct from old.email
       or new.role is distinct from old.role
       or new.created_at is distinct from old.created_at
     )
  then
    raise exception 'rs_profiles identity and role cannot be changed by the signed-in user';
  end if;
  return new;
end;
$$;

drop trigger if exists rs_profiles_protect_update on public.rs_profiles;

create trigger rs_profiles_protect_update
  before update on public.rs_profiles
  for each row execute function public.rs_protect_profile_update();

revoke all on function public.rs_protect_profile_update() from public, anon, authenticated;
