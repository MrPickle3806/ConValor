alter table public.receipt_entries
  add column sefaz_events text[] not null default '{}',
  add constraint receipt_entries_sefaz_events_check check (
    coalesce(array_ndims(sefaz_events), 1) = 1
    and cardinality(sefaz_events) <= 12
    and sefaz_events <@ array[
      'nfe_authorized', 'nfe_cancelled', 'operation_confirmed',
      'operation_unknown', 'operation_not_performed', 'cte_issued',
      'cte_authorized', 'cte_cancelled', 'mdfe_authorized', 'mdfe_closed',
      'passage_registered', 'suframa_entry'
    ]::text[]
  );

grant insert (sefaz_events) on public.receipt_entries to authenticated;

create or replace function public.receipt_entries_report(p_start_date date, p_end_date date) returns jsonb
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
    with period_entries as (
      select btrim(regexp_replace(cedente, '[[:space:]]+', ' ', 'g')) as cedente,
        settled_cents, missing_signature, missing_delivery_date, travel_time_mismatch, sefaz_events
      from public.receipt_entries
      where created_at >= p_start_date::timestamp at time zone 'America/Sao_Paulo'
        and created_at < (p_end_date + 1)::timestamp at time zone 'America/Sao_Paulo'
    ), event_counts as (
      select events.code, count(*) as total
      from period_entries
      cross join lateral (select distinct unnest(sefaz_events) as code) events
      group by events.code
    ), cedente_totals as (
      select min(cedente collate "C") as cedente, sum(settled_cents) as total_cents
      from period_entries
      group by lower(cedente)
    )
    select jsonb_build_object(
      'total_cents', coalesce(sum(settled_cents), 0)::text,
      'record_count', count(*),
      'missing_signature', count(*) filter (where missing_signature),
      'missing_delivery_date', count(*) filter (where missing_delivery_date),
      'travel_time_mismatch', count(*) filter (where travel_time_mismatch),
      'sefaz_counts', coalesce((select jsonb_object_agg(code, total) from event_counts), '{}'::jsonb),
      'by_cedente', coalesce((
        select jsonb_agg(jsonb_build_object('cedente', cedente, 'total_cents', total_cents::text)
          order by total_cents desc, cedente)
        from cedente_totals
      ), '[]'::jsonb)
    )
    from period_entries
  );
end
$$;
