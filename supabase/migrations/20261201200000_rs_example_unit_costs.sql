-- Example unit prices (例子價) and usage-cost source flags for 孔版印務社.
-- Do not apply this to the live shared Supabase project until Louis asks.
-- Apply after 20261201190000_rs_orders_fulfillment.sql (and the ink/paper
-- inventory migrations). Demo mode stores the same fields in
-- gitignored apps/web/.data/demo-db.json.
--
-- These unit prices are seed examples only, not the studio's real purchase
-- prices. Shop admin may replace the stored values later.
-- Do not alter public.profiles, public.orders, c34_*, or lesson27_profiles.
-- Do not edit 20261128140000_init_rs_risograph.sql or
-- 20261129143000_rs_orders_hkd_prices.sql. rs_enforce_order_insert is left
-- unchanged: it may still write 45%/40% ratio placeholders on insert; the
-- app treats those as 未按用量計算 and overwrites them after insert and
-- again when ink/paper are deducted.
-- Never add secret or payment-URL columns to these tables.

alter table public.rs_ink_stock
  add column if not exists unit_price_cents integer
    check (unit_price_cents is null or (unit_price_cents >= 0 and unit_price_cents <= 100000000));

comment on column public.rs_ink_stock.unit_price_cents is
  '例子單價，每毫升港幣分（cents）。不是工作室真實進貨價，店務可改。空值表示尚未設定，不能自動計算用量成本。';

alter table public.rs_paper_stock
  add column if not exists unit_price_cents integer
    check (unit_price_cents is null or (unit_price_cents >= 0 and unit_price_cents <= 100000000));

comment on column public.rs_paper_stock.unit_price_cents is
  '例子單價，每張港幣分（cents）。不是工作室真實進貨價，店務可改。空值表示尚未設定，不能自動計算用量成本。';

alter table public.rs_orders
  add column if not exists ink_cost_source text not null default 'pending'
    check (ink_cost_source in ('pending', 'usage', 'manual'));

alter table public.rs_orders
  add column if not exists paper_cost_source text not null default 'pending'
    check (paper_cost_source in ('pending', 'usage', 'manual'));

comment on column public.rs_orders.ink_cost_source is
  'pending = 尚未按用量計算（插入時可能仍有舊比例佔位）；usage = 按所選墨色用量與例子單價寫入；manual = 店務覆寫，之後扣庫不自動改回。';

comment on column public.rs_orders.paper_cost_source is
  'pending = 尚未按用量計算（未指定紙張或尚未扣庫）；usage = 按實際扣除張數與該庫存例子單價寫入；manual = 店務覆寫，之後扣庫不自動改回。';

-- Seed example ink prices only where a price has not already been set.
update public.rs_ink_stock
  set unit_price_cents = 8
  where color_id in ('black', 'blue', 'yellow', 'green', 'red', 'purple')
    and unit_price_cents is null;

update public.rs_ink_stock
  set unit_price_cents = 12
  where color_id = 'pink'
    and unit_price_cents is null;

update public.rs_ink_stock
  set unit_price_cents = 11
  where color_id = 'orange'
    and unit_price_cents is null;

-- Seed example paper prices only for matching size + gsm + color_type rows
-- that do not already have a unit price. Other SKUs stay null so the shop
-- can see they need a price before auto-costing.
update public.rs_paper_stock
  set unit_price_cents = 70
  where paper_size = 'A3' and gsm = 80 and color_type = '白'
    and unit_price_cents is null;

update public.rs_paper_stock
  set unit_price_cents = 40
  where paper_size = 'A4' and gsm = 80 and color_type = '白'
    and unit_price_cents is null;

update public.rs_paper_stock
  set unit_price_cents = 55
  where paper_size = 'A4' and gsm = 80 and color_type = '牛皮'
    and unit_price_cents is null;

update public.rs_paper_stock
  set unit_price_cents = 60
  where paper_size = 'A4' and gsm = 120 and color_type = '白'
    and unit_price_cents is null;

update public.rs_paper_stock
  set unit_price_cents = 25
  where paper_size = 'A5' and gsm = 80 and color_type = '白'
    and unit_price_cents is null;

update public.rs_paper_stock
  set unit_price_cents = 15
  where paper_size = 'A6' and gsm = 80 and color_type = '白'
    and unit_price_cents is null;
