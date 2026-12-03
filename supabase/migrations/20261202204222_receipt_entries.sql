create table public.receipt_entries (
  id uuid primary key,
  created_by uuid not null default auth.uid() references public.profiles(id),
  created_at timestamptz not null default clock_timestamp(),
  cedente text not null check (char_length(cedente) between 1 and 160 and btrim(cedente) <> ''),
  invoice_refs text check (char_length(invoice_refs) <= 2000),
  settled_cents bigint not null check (settled_cents between 0 and 99999999999999),
  missing_signature boolean not null default false,
  missing_delivery_date boolean not null default false,
  travel_time_mismatch boolean not null default false,
  delivery_days integer,
  check (
    (travel_time_mismatch and delivery_days is not null and delivery_days >= 0)
    or (not travel_time_mismatch and delivery_days is null)
  )
);

create index receipt_entries_owner_idx on public.receipt_entries (created_by, created_at desc, id desc);
create index receipt_entries_period_idx on public.receipt_entries (created_at);

alter table public.receipt_entries enable row level security;
revoke all on public.receipt_entries from public, anon, authenticated;
grant select on public.receipt_entries to authenticated;
grant insert (id, cedente, invoice_refs, settled_cents, missing_signature, missing_delivery_date,
  travel_time_mismatch, delivery_days) on public.receipt_entries to authenticated;

create policy receipt_entries_read on public.receipt_entries for select to authenticated
  using ((select convalor_private.actor_role()) is not null and (
    created_by = (select auth.uid()) or (select convalor_private.actor_role()) in ('admin', 'manager')
  ));

create policy receipt_entries_insert on public.receipt_entries for insert to authenticated
  with check (
    created_by = (select auth.uid()) and (select convalor_private.actor_role()) in ('admin', 'manager', 'member')
  );

create function public.receipt_entries_report(p_start_date date, p_end_date date) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
begin
  if not coalesce(convalor_private.actor_role() in ('admin', 'manager'), false) then
    raise exception using errcode = '42501', message = 'Sem acesso ao relatório de canhotos.';
  end if;
  if p_start_date is null or p_end_date is null
    or p_start_date < date '0001-01-01' or p_end_date > date '9999-12-31'
    or p_end_date < p_start_date then
    raise exception using errcode = '22023', message = 'Escolha um período válido para o relatório.';
  end if;

  return (
    select jsonb_build_object(
      'total_cents', coalesce(sum(settled_cents), 0)::text,
      'record_count', count(*),
      'missing_signature', count(*) filter (where missing_signature),
      'missing_delivery_date', count(*) filter (where missing_delivery_date),
      'travel_time_mismatch', count(*) filter (where travel_time_mismatch)
    )
    from public.receipt_entries
    where created_at >= p_start_date::timestamp at time zone 'America/Sao_Paulo'
      and created_at < (p_end_date + 1)::timestamp at time zone 'America/Sao_Paulo'
  );
end
$$;

revoke execute on function public.receipt_entries_report(date, date) from public, anon, authenticated;
grant execute on function public.receipt_entries_report(date, date) to authenticated;
