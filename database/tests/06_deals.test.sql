-- Deals: only the artist's own works; a signed deal is a record.
begin;
set local role authenticated; select test.login('cccccccc-0000-0000-0000-000000000003');
select test.refused($$insert into deals (artist_id, venue_id, started_by, artwork_ids) values ('cccccccc-0000-0000-0000-000000000003','bbbbbbbb-0000-0000-0000-000000000002','cccccccc-0000-0000-0000-000000000003','{a0000000-0000-0000-0000-00000000000a}')$$, 'C cannot offer A''s work');
reset role;
insert into contracts (id, contract_type, status, title, initiator_id, initiator_name, counterparty_id, counterparty_name) values
 ('c7000000-0000-0000-0000-0000000000d1','exhibition','sent','Show','aaaaaaaa-0000-0000-0000-000000000001','Ada','bbbbbbbb-0000-0000-0000-000000000002','Bea'),
 ('c7000000-0000-0000-0000-0000000000d2','exhibition','sent','Other','aaaaaaaa-0000-0000-0000-000000000001','Ada','cccccccc-0000-0000-0000-000000000003','Carl');
set local role authenticated; select test.login('aaaaaaaa-0000-0000-0000-000000000001');
update contracts set initiator_signed_at = now(), initiator_signature = 'Ada' where id in ('c7000000-0000-0000-0000-0000000000d1','c7000000-0000-0000-0000-0000000000d2');
select test.login('bbbbbbbb-0000-0000-0000-000000000002');
update contracts set counterparty_signed_at = now(), counterparty_signature = 'Bea' where id = 'c7000000-0000-0000-0000-0000000000d1';
select test.login('cccccccc-0000-0000-0000-000000000003');
update contracts set counterparty_signed_at = now(), counterparty_signature = 'Carl' where id = 'c7000000-0000-0000-0000-0000000000d2';
reset role;
insert into deals (id, artist_id, venue_id, started_by, artwork_ids, status) values
 ('de000000-0000-0000-0000-0000000000d1','aaaaaaaa-0000-0000-0000-000000000001','bbbbbbbb-0000-0000-0000-000000000002','aaaaaaaa-0000-0000-0000-000000000001','{a0000000-0000-0000-0000-00000000000a}','sent');
update deals set status = 'interested' where id = 'de000000-0000-0000-0000-0000000000d1';
update deals set status = 'agreement_sent', contract_id = 'c7000000-0000-0000-0000-0000000000d2' where id = 'de000000-0000-0000-0000-0000000000d1';
set local role authenticated; select test.login('aaaaaaaa-0000-0000-0000-000000000001');
select test.refused($$update deals set status = 'signed' where id = 'de000000-0000-0000-0000-0000000000d1'$$, 'an agreement with someone else doesn''t sign the deal');
select test.allowed($$update deals set contract_id = 'c7000000-0000-0000-0000-0000000000d1' where id = 'de000000-0000-0000-0000-0000000000d1'$$, 'the right agreement is attached');
select test.allowed($$update deals set status = 'signed' where id = 'de000000-0000-0000-0000-0000000000d1'$$, 'the deal is signed');
select test.allowed($$update deals set conversation_id = 'c0000000-0000-0000-0000-0000000000aa' where id = 'de000000-0000-0000-0000-0000000000d1'$$, 'its chat can still be linked');
select test.refused($$update deals set note = 'changed' where id = 'de000000-0000-0000-0000-0000000000d1'$$, 'a signed deal can''t change');
rollback;
