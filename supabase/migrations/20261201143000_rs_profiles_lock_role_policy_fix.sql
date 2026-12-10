-- Fix rs_profiles_update_own after the first lock migration.
-- A WITH CHECK that subqueried public.rs_profiles caused infinite recursion
-- and blocked even display_name updates. Read stored identity through a
-- private SECURITY DEFINER helper instead. Grants and the authenticated-only
-- trigger are unchanged. Still does not alter non-rs_* tables.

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
