-- Allow saving proof with the transition to PayMe review, and clearing it after rejection.
create or replace function public.rs_protect_order_update()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  fulfill_locked boolean;
begin
  if new.user_id is distinct from old.user_id
    or new.paper_size is distinct from old.paper_size
    or new.width_mm is distinct from old.width_mm
    or new.height_mm is distinct from old.height_mm
    or new.ink_color_count is distinct from old.ink_color_count
    or new.copy_quantity is distinct from old.copy_quantity
    or new.r2_object_key is distinct from old.r2_object_key
    or new.file_name is distinct from old.file_name
    or new.created_at is distinct from old.created_at
    or new.guest_name is distinct from old.guest_name
    or new.guest_email is distinct from old.guest_email
    or new.guest_phone is distinct from old.guest_phone
    or new.guest_access_token_hash is distinct from old.guest_access_token_hash
    or new.order_year is distinct from old.order_year
    or new.order_seq is distinct from old.order_seq
  then
    raise exception 'order identity and print specs are immutable';
  end if;

  fulfill_locked := not (old.payment_status = 'unpaid' and old.status = 'pending');
  if fulfill_locked
    and (
      new.fulfillment_method is distinct from old.fulfillment_method
      or new.fulfill_address is distinct from old.fulfill_address
      or new.fulfill_at is distinct from old.fulfill_at
    )
  then
    raise exception 'order identity and print specs are immutable';
  end if;

  if not (
      (old.payment_status in ('unpaid', 'awaiting_payme') and new.payment_status = 'awaiting_payme')
      or (old.payment_status = 'awaiting_payme' and new.payment_status = 'unpaid'
        and new.payment_proof_object_key is null and new.payment_proof_file_name is null)
    )
    and (
      new.payment_proof_object_key is distinct from old.payment_proof_object_key
      or new.payment_proof_file_name is distinct from old.payment_proof_file_name
    )
  then
    raise exception 'payment proof can only change when submitting or rejecting PayMe proof';
  end if;

  new.updated_at := now();
  return new;
end;
$$;
