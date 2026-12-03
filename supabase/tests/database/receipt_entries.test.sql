begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into auth.users (id, email) values
  ('d0000000-0000-0000-0000-000000000001', 'receipt-admin@example.invalid'),
  ('d0000000-0000-0000-0000-000000000002', 'receipt-manager@example.invalid'),
  ('d0000000-0000-0000-0000-000000000003', 'receipt-member@example.invalid'),
  ('d0000000-0000-0000-0000-000000000004', 'receipt-viewer@example.invalid'),
  ('d0000000-0000-0000-0000-000000000005', 'receipt-inactive@example.invalid');

insert into profiles (id, display_name, role, active) values
  ('d0000000-0000-0000-0000-000000000001', 'Admin', 'admin', true),
  ('d0000000-0000-0000-0000-000000000002', 'Gestor', 'manager', true),
  ('d0000000-0000-0000-0000-000000000003', 'Equipe', 'member', true),
  ('d0000000-0000-0000-0000-000000000004', 'Consulta', 'viewer', true),
  ('d0000000-0000-0000-0000-000000000005', 'Inativo', 'member', false);

insert into receipt_entries (id, created_by, created_at, cedente, settled_cents,
  missing_signature, missing_delivery_date, travel_time_mismatch, delivery_days) values
  ('d1000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001',
    '2026-12-01 02:59:59+00', 'Antes do dia em São Paulo', 999, false, false, false, null),
  ('d1000000-0000-0000-0000-000000000002', 'd0000000-0000-0000-0000-000000000001',
    '2026-12-01 03:00:00+00', 'Cedente do administrador', 123456, true, false, true, 7),
  ('d1000000-0000-0000-0000-000000000003', 'd0000000-0000-0000-0000-000000000003',
    '2026-12-02 02:59:59+00', 'Cedente da equipe', 125, true, true, false, null),
  ('d1000000-0000-0000-0000-000000000004', 'd0000000-0000-0000-0000-000000000003',
    '2026-12-02 03:00:00+00', 'Depois do dia em São Paulo', 999, false, false, false, null);

set local role anon;
select throws_ok('select * from receipt_entries', '42501', null, 'Visitante não lê os registros');
select throws_ok(
  $$select receipt_entries_report('2026-12-01','2026-12-01')$$,
  '42501', null, 'Visitante não executa o relatório'
);
reset role;

set local role authenticated;
set local request.jwt.claim.sub = 'd0000000-0000-0000-0000-000000000003';
select is((select count(*) from receipt_entries), 2::bigint, 'Equipe lê somente os próprios registros');
select throws_ok(
  $$select receipt_entries_report('2026-12-01','2026-12-01')$$,
  '42501', null, 'Equipe não executa o relatório'
);
select lives_ok(
  $$insert into receipt_entries (id,cedente,settled_cents,travel_time_mismatch,delivery_days)
    values ('d1000000-0000-0000-0000-000000000005','Cedente sem baixa',0,true,0)$$,
  'Equipe salva registro próprio com valor zero e entrega no mesmo dia'
);
select lives_ok(
  $$insert into receipt_entries (id,cedente,settled_cents,travel_time_mismatch,delivery_days)
    values ('d1000000-0000-0000-0000-000000000005','Cedente sem baixa',0,true,0) on conflict (id) do nothing$$,
  'Repetir a mesma gravação mantém um único registro'
);
select is((select count(*) from receipt_entries where cedente='Cedente sem baixa'), 1::bigint,
  'Registro repetido não aumenta o total');
select throws_ok(
  $$insert into receipt_entries (id,cedente,settled_cents,travel_time_mismatch)
    values ('d1000000-0000-0000-0000-000000000006','Cedente sem dias',100,true)$$,
  '23514', null, 'Ocorrência de trajeto exige os dias'
);
select throws_ok(
  $$insert into receipt_entries (id,cedente,settled_cents,created_by)
    values ('d1000000-0000-0000-0000-000000000006','Cedente',100,'d0000000-0000-0000-0000-000000000001')$$,
  '42501', null, 'Equipe não atribui o registro a outra pessoa'
);
select throws_ok(
  $$insert into receipt_entries (id,cedente,settled_cents,created_at)
    values ('d1000000-0000-0000-0000-000000000006','Cedente',100,'2026-12-01 03:00:00+00')$$,
  '42501', null, 'Equipe não define a data que entra no relatório'
);

set local request.jwt.claim.sub = 'd0000000-0000-0000-0000-000000000004';
select is((select count(*) from receipt_entries), 0::bigint, 'Consulta não vê registros de outras pessoas');
select throws_ok(
  $$insert into receipt_entries (id,cedente,settled_cents)
    values ('d1000000-0000-0000-0000-000000000006','Cedente',100)$$,
  '42501', null, 'Consulta não grava registros'
);

set local request.jwt.claim.sub = 'd0000000-0000-0000-0000-000000000005';
select is((select count(*) from receipt_entries), 0::bigint, 'Conta inativa não lê registros');

set local request.jwt.claim.sub = 'd0000000-0000-0000-0000-000000000002';
select is(receipt_entries_report('2026-12-01','2026-12-01'),
  '{"total_cents":"123581","record_count":2,"missing_signature":2,"missing_delivery_date":1,"travel_time_mismatch":1,
    "sefaz_counts":{},"by_cedente":[{"cedente":"Cedente do administrador","total_cents":"123456"},
      {"cedente":"Cedente da equipe","total_cents":"125"}]}'::jsonb,
  'Gestor soma valores e ocorrências de toda a equipe dentro do dia em São Paulo');
select throws_ok(
  $$select receipt_entries_report('2026-12-02','2026-12-01')$$,
  '22023', null, 'Relatório rejeita o fim anterior ao início'
);

set local request.jwt.claim.sub = 'd0000000-0000-0000-0000-000000000001';
select is(receipt_entries_report('2026-12-01','2026-12-01')->>'total_cents', '123581',
  'Admin acessa o total em centavos');
select is(receipt_entries_report('2026-11-01','2026-11-01')->>'record_count', '0',
  'Período sem atividade retorna contagem zero');
reset role;

select * from finish();
rollback;
