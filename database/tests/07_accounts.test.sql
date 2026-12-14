-- Delete my account works for people with signed agreements; roles stay put.
begin;
insert into contracts (id, contract_type, status, title, initiator_id, initiator_name, counterparty_id, counterparty_name) values
 ('c7000000-0000-0000-0000-0000000000e1','exhibition','sent','Show','aaaaaaaa-0000-0000-0000-000000000001','Ada','bbbbbbbb-0000-0000-0000-000000000002','Bea');
set local role authenticated; select test.login('aaaaaaaa-0000-0000-0000-000000000001');
update contracts set initiator_signed_at = now(), initiator_signature = 'Ada' where id = 'c7000000-0000-0000-0000-0000000000e1';
select test.login('bbbbbbbb-0000-0000-0000-000000000002');
update contracts set counterparty_signed_at = now(), counterparty_signature = 'Bea' where id = 'c7000000-0000-0000-0000-0000000000e1';
select test.refused($$update profiles set role = 'admin' where id = 'bbbbbbbb-0000-0000-0000-000000000002'$$, 'nobody makes themselves admin');
select test.allowed($$select delete_my_account()$$, 'the other side deletes their account');
reset role;
select test.ok((select counterparty_id is null and status = 'signed' and counterparty_signature = 'Bea' from contracts where id = 'c7000000-0000-0000-0000-0000000000e1'), 'the agreement stays, signed');
set local role authenticated; select test.login('aaaaaaaa-0000-0000-0000-000000000001');
select test.allowed($$select delete_my_account()$$, 'the sender deletes their account too');
reset role;
select test.ok((select initiator_id is null from contracts where id = 'c7000000-0000-0000-0000-0000000000e1'), 'their id is cleared');
rollback;
-- A new sign-up gets a profile.
begin;
insert into auth.users (id, email, raw_user_meta_data) values ('eeeeeeee-0000-0000-0000-000000000005', 'new@example.test', '{"role":"artist","full_name":"New Person"}');
select test.ok((select count(*) = 1 from profiles where id = 'eeeeeeee-0000-0000-0000-000000000005'), 'a new sign-up gets a profile');
rollback;
