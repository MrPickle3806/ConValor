begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into auth.users (id, email) values
  ('e0000000-0000-0000-0000-000000000001', 'sefaz-admin@example.invalid'),
  ('e0000000-0000-0000-0000-000000000002', 'sefaz-manager@example.invalid'),
  ('e0000000-0000-0000-0000-000000000003', 'sefaz-member@example.invalid');

insert into profiles (id, display_name, role) values
  ('e0000000-0000-0000-0000-000000000001', 'Admin Sefaz', 'admin'),
  ('e0000000-0000-0000-0000-000000000002', 'Gestor Sefaz', 'manager'),
  ('e0000000-0000-0000-0000-000000000003', 'Equipe Sefaz', 'member');

insert into receipt_entries (id, created_by, created_at, cedente, settled_cents) values
  ('e1000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001',
    '2026-12-03 02:59:59+00', 'Cedente fora do dia', 999999);
select is((select sefaz_events from receipt_entries where cedente = 'Cedente fora do dia'),
  array[]::text[], 'Registro anterior é preservado com eventos vazios');

set local role authenticated;
set local request.jwt.claim.sub = 'e0000000-0000-0000-0000-000000000003';
select lives_ok(
  $$insert into receipt_entries (id,cedente,settled_cents,sefaz_events)
    values ('e1000000-0000-0000-0000-000000000002','Cedente de teste',450,
    array['nfe_authorized','passage_registered'])$$,
  'Equipe registra vários retornos no mesmo canhoto'
);
select is((select sefaz_events from receipt_entries where cedente = 'Cedente de teste'),
  array['nfe_authorized','passage_registered']::text[], 'Equipe pode ler os retornos que registrou');
select throws_ok(
  $$insert into receipt_entries (id,cedente,settled_cents,sefaz_events)
    values ('e1000000-0000-0000-0000-000000000003','Evento inválido',100,array['nao_consta_no_catalogo'])$$,
  '23514', null, 'Eventos fora do catálogo são recusados'
);
select throws_ok(
  $$insert into receipt_entries (id,cedente,settled_cents,sefaz_events)
    values ('e1000000-0000-0000-0000-000000000003','Evento nulo',100,array[null]::text[])$$,
  '23514', null, 'Itens nulos são recusados'
);
select throws_ok(
  $$insert into receipt_entries (id,cedente,settled_cents,sefaz_events)
    values ('e1000000-0000-0000-0000-000000000003','Lista inválida',100,array[['nfe_authorized'],['nfe_cancelled']])$$,
  '23514', null, 'A lista de retornos tem apenas uma dimensão'
);
select throws_ok(
  $$select receipt_entries_report('2026-12-03','2026-12-03')$$,
  '42501', null, 'Equipe não executa o relatório de gestão'
);

reset role;
update receipt_entries set created_at = '2026-12-03 03:00:00+00'
  where id = 'e1000000-0000-0000-0000-000000000002';
insert into receipt_entries (id, created_by, created_at, cedente, settled_cents, sefaz_events) values
  ('e1000000-0000-0000-0000-000000000004', 'e0000000-0000-0000-0000-000000000001',
    '2026-12-04 02:59:59+00', 'cedente  de teste', 12300, array['nfe_authorized','nfe_authorized','operation_confirmed']),
  ('e1000000-0000-0000-0000-000000000005', 'e0000000-0000-0000-0000-000000000001',
    '2026-12-03 12:00:00+00', 'Outro cedente', 4100, array['operation_unknown']);

set local role authenticated;
set local request.jwt.claim.sub = 'e0000000-0000-0000-0000-000000000002';
select is(receipt_entries_report('2026-12-03','2026-12-03')->'sefaz_counts',
  '{"nfe_authorized":2,"passage_registered":1,"operation_confirmed":1,"operation_unknown":1}'::jsonb,
  'Gestor conta cada retorno uma vez por registro no período');
select is(receipt_entries_report('2026-12-03','2026-12-03')->'by_cedente',
  '[{"cedente":"Cedente de teste","total_cents":"12750"},{"cedente":"Outro cedente","total_cents":"4100"}]'::jsonb,
  'Gestor soma nomes com edição de caixa e espaços e ordena por valor');
select is(receipt_entries_report('2026-12-03','2026-12-03')->>'total_cents', '16850',
  'Total geral considera todos os registros do dia em São Paulo');
select is(receipt_entries_report('2026-11-01','2026-11-01')->'by_cedente', '[]'::jsonb,
  'Período vazio retorna lista de cedentes vazia');
reset role;

select * from finish();
rollback;
