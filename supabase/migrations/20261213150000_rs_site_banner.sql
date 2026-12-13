-- Let the shop publish or draft one public site banner.
-- Apply on the shared Supabase project. Does not change prices, profiles,
-- orders, auth triggers, or the unprefixed tables.
-- site_banner is plain text. site_banner_status is draft or published.
-- The public site shows the banner only when the status is published and the text is not blank.

alter table public.rs_site_content drop constraint if exists rs_site_content_key_check;

alter table public.rs_site_content
  add constraint rs_site_content_key_check check (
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
      'studio_tagline',
      'site_banner',
      'site_banner_status'
    )
  );

alter table public.rs_site_content drop constraint if exists rs_site_content_banner_status_check;

alter table public.rs_site_content
  add constraint rs_site_content_banner_status_check check (
    key <> 'site_banner_status' or body in ('draft', 'published')
  );

comment on table public.rs_site_content is
  'Whitelisted public website copy. Plain text only. No secrets or payment URLs. site_banner stays off the public site until site_banner_status is published.';
