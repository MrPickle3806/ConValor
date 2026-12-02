begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into auth.users (id, email) values
  ('c0000000-0000-0000-0000-000000000001', 'convalor-admin@example.invalid'),
  ('c0000000-0000-0000-0000-000000000002', 'convalor-member@example.invalid'),
  ('c0000000-0000-0000-0000-000000000003', 'convalor-viewer@example.invalid'),
  ('c0000000-0000-0000-0000-000000000004', 'convalor-outsider@example.invalid');

insert into profiles (id, display_name, role) values
  ('c0000000-0000-0000-0000-000000000001', 'Admin teste', 'admin'),
  ('c0000000-0000-0000-0000-000000000002', 'Equipe teste', 'member'),
  ('c0000000-0000-0000-0000-000000000003', 'Consulta teste', 'viewer');

set local role anon;
select throws_ok('select * from profiles', '42501', null, 'Anon não lê os perfis');
reset role;

set local role authenticated;
set local request.jwt.claim.sub = 'c0000000-0000-0000-0000-000000000004';
select is((select count(*) from profiles), 0::bigint, 'Conta sem perfil não lê perfis');
select throws_ok(
  'select receipt_report(current_date,current_date)', '42501', null, 'Conta sem perfil não lê relatórios'
);

set local request.jwt.claim.sub = 'c0000000-0000-0000-0000-000000000002';
select is(
  (select revision from save_lunch_schedule(auth.uid(),'11:00','12:00',null)),
  1, 'Equipe cria o próprio horário'
);
select throws_ok(
  $$select save_lunch_schedule(auth.uid(),'11:15','12:15',null)$$,
  '40001', null, 'Gravação concorrente tem conflito'
);
select throws_ok(
  $$select save_lunch_schedule('c0000000-0000-0000-0000-000000000003','11:00','12:00',null)$$,
  '42501', null, 'Equipe não edita o horário de outra conta'
);
select throws_ok(
  $$insert into vacations (user_id,start_date,end_date)
    values ('c0000000-0000-0000-0000-000000000003','2026-12-02','2026-12-04')$$,
  '42501', null, 'Equipe não cadastra as férias de outra conta'
);
select throws_ok(
  $$select reserve_member_invite(auth.uid(),'convalor-invite@example.invalid','Pessoa teste','admin',null,null)$$,
  '42501', null, 'Conta do painel não acessa a reserva privilegiada'
);

select lives_ok(
  $$select create_receipt('FIXTURE REF','Cedente teste',null)$$,
  'Equipe registra canhoto'
);
select throws_ok(
  $$select create_receipt(' fixture ref ','cedente teste',null)$$,
  '23505', null, 'Mesmo canhoto não é registrado duas vezes'
);
select throws_ok(
  $$select advance_receipt(
      (select id from receipts where reference='FIXTURE REF' and created_by=auth.uid()), 1, 'baixado', null
    )$$,
  '22023', null, 'Baixa requer conferência'
);
select is((select revision from advance_receipt(
    (select id from receipts where reference='FIXTURE REF' and created_by=auth.uid()), 1, 'recebido', null
  )), 2, 'Recebimento registra nova versão');
select is((select revision from advance_receipt(
    (select id from receipts where reference='FIXTURE REF' and created_by=auth.uid()), 2, 'valido', 'Assinatura conferida'
  )), 3, 'Conferência registra nova versão');
select is((select revision from advance_receipt(
    (select id from receipts where reference='FIXTURE REF' and created_by=auth.uid()), 3, 'baixado', null
  )), 4, 'Baixa registra nova versão');
select is((
  select (item ->> 'count')::integer
  from jsonb_array_elements(receipt_report(current_date - 1, current_date + 1) -> 'by_actor') item
  where item ->> 'actor_id' = auth.uid()::text
), 1, 'Relatório soma a baixa no horário local');
select throws_ok('delete from receipt_events', '42501', null, 'Histórico é somente leitura');

set local request.jwt.claim.sub = 'c0000000-0000-0000-0000-000000000003';
select is((select revision from lunch_schedules where user_id='c0000000-0000-0000-0000-000000000002'),
  1, 'Consulta visualiza a grade');
select throws_ok(
  $$select create_receipt('Outra referência','Cedente teste',null)$$, '42501', null, 'Consulta não registra canhotos'
);

set local request.jwt.claim.sub = 'c0000000-0000-0000-0000-000000000001';
select throws_ok(
  $$update profiles set role='member' where id=auth.uid()$$,
  '42501', null, 'Admin não muda o próprio nível de acesso'
);
update profiles set active=false where id='c0000000-0000-0000-0000-000000000002';

set local request.jwt.claim.sub = 'c0000000-0000-0000-0000-000000000002';
select is((select count(*) from receipts), 0::bigint, 'Conta desativada perde acesso aos canhotos');
reset role;

select * from finish();
rollback;
