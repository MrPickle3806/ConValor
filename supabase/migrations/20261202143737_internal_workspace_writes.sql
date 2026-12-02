-- Preserve the API signatures while keeping privileged writes in a non-exposed schema.
alter function public.save_lunch_schedule(uuid, time, time, integer) set schema convalor_private;
alter function public.create_receipt(text, text, text) set schema convalor_private;
alter function public.advance_receipt(uuid, integer, text, text) set schema convalor_private;

create function public.save_lunch_schedule(
  p_user_id uuid, p_starts_at time, p_ends_at time, p_expected_revision integer
) returns public.lunch_schedules
language sql security invoker set search_path = '' as $$
  select * from convalor_private.save_lunch_schedule(p_user_id, p_starts_at, p_ends_at, p_expected_revision)
$$;

create function public.create_receipt(p_reference text, p_cedente text, p_notes text)
returns public.receipts
language sql security invoker set search_path = '' as $$
  select * from convalor_private.create_receipt(p_reference, p_cedente, p_notes)
$$;

create function public.advance_receipt(
  p_receipt_id uuid, p_expected_revision integer, p_status text, p_notes text
) returns public.receipts
language sql security invoker set search_path = '' as $$
  select * from convalor_private.advance_receipt(p_receipt_id, p_expected_revision, p_status, p_notes)
$$;

revoke execute on function public.save_lunch_schedule(uuid, time, time, integer),
  public.create_receipt(text, text, text), public.advance_receipt(uuid, integer, text, text)
  from public, anon, authenticated;
grant execute on function public.save_lunch_schedule(uuid, time, time, integer),
  public.create_receipt(text, text, text), public.advance_receipt(uuid, integer, text, text)
  to authenticated;
