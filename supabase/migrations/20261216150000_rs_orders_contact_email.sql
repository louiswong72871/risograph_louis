alter table public.rs_orders
  add column if not exists contact_email text;

comment on column public.rs_orders.contact_email is
  'Optional verified order contact override. Null uses the original customer email.';

create or replace function public.rs_protect_order_contact_email()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.contact_email is not null then
      raise exception 'order contact email can only be changed after creation';
    end if;
  elsif new.contact_email is distinct from old.contact_email and current_user not in ('service_role', 'postgres') then
    raise exception 'order contact email must be updated by the server';
  end if;
  return new;
end;
$$;

drop trigger if exists rs_orders_protect_contact_email on public.rs_orders;
create trigger rs_orders_protect_contact_email
  before insert or update of contact_email on public.rs_orders
  for each row execute function public.rs_protect_order_contact_email();

revoke all on function public.rs_protect_order_contact_email() from public, anon, authenticated;
