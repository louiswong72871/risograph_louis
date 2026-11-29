-- Switch rs_enforce_order_insert() unit prices from TWD cents to HKD cents.
-- Rate used: 1 TWD = 0.2375 HKD (2026-11-29), rounded half-up to the nearest cent.
-- Apply this only after 20261129120000_rs_orders_paper_sizes.sql.
-- Do not edit or re-run 20261128140000_init_rs_risograph.sql.
-- Do not UPDATE existing rs_orders rows: stored totals stay as originally written.

create or replace function public.rs_enforce_order_insert()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  paper_rate integer;
begin
  if auth.uid() is not null and new.user_id is distinct from auth.uid() then
    raise exception 'rs_orders.user_id must match the signed-in user';
  end if;

  if new.paper_size = 'custom' then
    if new.width_mm is null or new.height_mm is null
      or new.width_mm < 50 or new.height_mm < 50
      or least(new.width_mm, new.height_mm) > 297
      or greatest(new.width_mm, new.height_mm) > 420
    then
      raise exception 'custom paper size is out of range';
    end if;
    -- max(A6, round(A4 * area / A4 area)). Same formula as paperPricePerCopyCents().
    paper_rate := greatest(
      48,
      round((119::numeric * new.width_mm * new.height_mm) / (210 * 297))
    )::integer;
  elsif new.width_mm is not null or new.height_mm is not null then
    raise exception 'width_mm and height_mm are only for custom paper';
  else
    paper_rate := case new.paper_size
      when 'B5' then 95
      when 'A4' then 119
      when 'B4' then 166
      when 'A3' then 190
      when 'A5' then 71
      when 'A6' then 48
      else null
    end;
  end if;

  if paper_rate is null then
    raise exception 'invalid paper size';
  end if;

  new.revenue_cents := 2850 + new.copy_quantity * (paper_rate + new.ink_color_count * 83);
  new.paper_cost_cents := round(new.copy_quantity * paper_rate * 0.45)::integer;
  new.ink_cost_cents := round(new.copy_quantity * new.ink_color_count * 83 * 0.4)::integer;
  new.other_cost_cents := 0;
  new.status := 'pending';
  new.payment_status := 'unpaid';
  new.stripe_session_id := null;
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.rs_enforce_order_insert() from public, anon, authenticated;
