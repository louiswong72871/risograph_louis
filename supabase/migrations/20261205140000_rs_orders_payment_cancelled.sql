-- Allow unpaid orders to move to payment_status = cancelled after the payment window.
-- Apply this once on the shared project. Do not re-run earlier init migrations.

do $$
declare
  constraint_name text;
begin
  select con.conname into constraint_name
  from pg_constraint con
  join pg_class rel on rel.oid = con.conrelid
  join pg_namespace nsp on nsp.oid = rel.relnamespace
  where nsp.nspname = 'public'
    and rel.relname = 'rs_orders'
    and con.contype = 'c'
    and pg_get_constraintdef(con.oid) ilike '%payment_status%';

  if constraint_name is not null then
    execute format('alter table public.rs_orders drop constraint %I', constraint_name);
  end if;
end $$;

alter table public.rs_orders
  add constraint rs_orders_payment_status_check
  check (payment_status in ('unpaid', 'paid', 'demo', 'awaiting_payme', 'cancelled'));
