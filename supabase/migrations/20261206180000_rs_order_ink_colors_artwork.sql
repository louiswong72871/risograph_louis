-- Per-color plate artwork keys for 孔版印務社 multi-plate orders.
-- Apply after 20261206170000_rs_orders_unpaid_customer_edit.sql.
-- Keeps public.rs_orders.r2_object_key / file_name as the primary (first) plate
-- so older readers and the Expo single-file create path stay compatible.
-- Additive only: existing color rows and single-file orders are safe.
-- Do not alter public.profiles, public.orders, c34_*, or lesson27_profiles.
-- Never add secret or payment-URL columns.
-- Apply later; do not auto-apply to the live Supabase project.

alter table public.rs_order_ink_colors
  add column if not exists r2_object_key text,
  add column if not exists file_name text;

comment on column public.rs_order_ink_colors.r2_object_key is
  'R2 object key for this color plate. Null when the order only recorded a primary artwork on rs_orders, or the Expo single-file path left later plates empty.';
comment on column public.rs_order_ink_colors.file_name is
  'Safe file name for this color plate, aligned with r2_object_key when set.';
