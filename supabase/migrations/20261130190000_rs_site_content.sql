-- Website content for public homepage and service copy (CMS stage 4).
-- Apply this once on the shared Supabase project before live persistence works.
-- Until then, demo mode stores copy in apps/web/.data/site-content.json, and
-- public pages fall back to in-code defaults if a read fails.
-- Do not re-run 20261127140000_init_risograph.sql or 20261128140000_init_rs_risograph.sql.
-- Do not alter unprefixed profiles / orders / c34_* or existing auth triggers.
--
-- Access choice:
-- Only the service role reads and writes this table. The public site and the
-- admin editor go through Next.js Route Handlers (requireAdmin on writes).
-- anon and authenticated get no table grants, so the Data API cannot write
-- (or read) these rows with a user JWT. The service role bypasses RLS; RLS is
-- still enabled as defense in depth, with no policies for anon or authenticated.
-- Never add secret or payment-URL columns to this table.

create table public.rs_site_content (
  key text primary key,
  body text not null default '',
  updated_at timestamptz not null default now(),
  updated_by uuid null references public.rs_profiles(id),
  constraint rs_site_content_key_check check (
    key in (
      'home_intro',
      'home_step_1_title',
      'home_step_1_body',
      'home_step_2_title',
      'home_step_2_body',
      'home_step_3_title',
      'home_step_3_body',
      'services_body',
      'studio_name',
      'studio_tagline'
    )
  ),
  constraint rs_site_content_body_length_check check (char_length(body) <= 4000)
);

comment on table public.rs_site_content is
  'Whitelisted public website copy. Plain text only. No secrets or payment URLs.';
comment on column public.rs_site_content.key is
  'Whitelist key. Unknown keys are rejected by the database and the API.';
comment on column public.rs_site_content.body is
  'Plain text body, at most 4000 characters. Empty or missing keys fall back to in-code defaults.';
comment on column public.rs_site_content.updated_by is
  'rs_profiles.id of the admin who last saved the row, if known.';

alter table public.rs_site_content enable row level security;

revoke all on table public.rs_site_content from public, anon, authenticated;
grant select, insert, update, delete on table public.rs_site_content to service_role;
