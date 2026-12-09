-- Customer order email idempotency for 孔版印務社 (payment recorded + ready for handover).
-- Apply after 20261206180000_rs_order_ink_colors_artwork.sql.
-- Additive only. Do not alter public.profiles, public.orders, c34_*, or lesson27_profiles.
-- Never add secret or payment-URL columns.
-- Apply later; do not auto-apply to the live Supabase project.

create table public.rs_order_email_events (
  order_id uuid not null references public.rs_orders (id) on delete cascade,
  kind text not null check (kind in ('payment_recorded', 'ready_for_handover')),
  sent_at timestamptz not null default now(),
  primary key (order_id, kind)
);

comment on table public.rs_order_email_events is
  'Idempotency for customer order emails sent by the website Worker (Resend). One row per order and email kind.';

create index rs_order_email_events_kind_idx
  on public.rs_order_email_events (kind);

alter table public.rs_order_email_events enable row level security;

revoke all on public.rs_order_email_events from anon, authenticated;
