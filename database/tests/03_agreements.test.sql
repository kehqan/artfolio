-- Agreements: only the right person signs as the other side.
begin;
insert into contracts (id, contract_type, status, title, initiator_id, initiator_name, counterparty_id, counterparty_name, counterparty_email, counterparty_token) values
 ('c7000000-0000-0000-0000-000000000001','exhibition','sent','To a member, with email','aaaaaaaa-0000-0000-0000-000000000001','Ada','bbbbbbbb-0000-0000-0000-000000000002','Bea','b@example.test','tok-1-0123456789abcdef0123456789ab'),
 ('c7000000-0000-0000-0000-000000000002','exhibition','sent','To a member, no email','aaaaaaaa-0000-0000-0000-000000000001','Ada','bbbbbbbb-0000-0000-0000-000000000002','Bea',null,'tok-2-0123456789abcdef0123456789ab'),
 ('c7000000-0000-0000-0000-000000000003','exhibition','sent','To a guest, no email','aaaaaaaa-0000-0000-0000-000000000001','Ada',null,'Zed',null,'tok-3-0123456789abcdef0123456789ab'),
 ('c7000000-0000-0000-0000-000000000004','exhibition','sent','To a guest, with email','aaaaaaaa-0000-0000-0000-000000000001','Ada',null,'Zed','zed@example.test','tok-4-0123456789abcdef0123456789ab'),
 ('c7000000-0000-0000-0000-000000000005','exhibition','draft','Draft','aaaaaaaa-0000-0000-0000-000000000001','Ada',null,'Zed','z@example.test',null);
insert into contract_sign_codes (contract_id, code_hash, email, expires_at)
 values ('c7000000-0000-0000-0000-000000000004', sign_code_hash('c7000000-0000-0000-0000-000000000004','123456'), 'zed@example.test', now() + interval '10 minutes');

-- The sender
set local role authenticated; select test.login('aaaaaaaa-0000-0000-0000-000000000001');
select test.refused($$select sign_contract_as_counterparty('c7000000-0000-0000-0000-000000000003','tok-3-0123456789abcdef0123456789ab','Zed')$$, 'the sender cannot sign for the other side');
select test.refused($$update contracts set counterparty_email = null where id = 'c7000000-0000-0000-0000-000000000001'$$, 'the other side''s email is fixed once sent');
select test.refused($$update contracts set counterparty_signed_at = now(), counterparty_signature = 'Bea' where id = 'c7000000-0000-0000-0000-000000000001'$$, 'the sender cannot fill in the other signature');
select test.allowed($$update contracts set counterparty_email = 'z2@example.test' where id = 'c7000000-0000-0000-0000-000000000005'$$, 'a draft''s email can still change');

-- Without an account
set local role anon; select test.anon();
select test.refused($$select sign_contract_as_counterparty('c7000000-0000-0000-0000-000000000001','tok-1-0123456789abcdef0123456789ab','Bea')$$, 'a link with an email needs the code');
select test.refused($$select sign_contract_as_counterparty('c7000000-0000-0000-0000-000000000002','tok-2-0123456789abcdef0123456789ab','Bea')$$, 'a member without an email signs from their account');
select test.refused($$select sign_contract_as_counterparty('c7000000-0000-0000-0000-000000000003','wrong-token','Zed')$$, 'a wrong link is refused');
select test.ok((select sign_contract_as_counterparty('c7000000-0000-0000-0000-000000000003','tok-3-0123456789abcdef0123456789ab','Zed')->>'status') = 'partially_signed', 'a guest signs through the link');
select test.ok((select sign_contract_as_counterparty('c7000000-0000-0000-0000-000000000004','tok-4-0123456789abcdef0123456789ab','Zed','123456')->>'status') = 'partially_signed', 'a guest signs through the link with the emailed code');

-- The other side, signed in
set local role authenticated; select test.login('bbbbbbbb-0000-0000-0000-000000000002');
select test.ok((select sign_contract_as_counterparty('c7000000-0000-0000-0000-000000000002', null, 'Bea')->>'status') = 'partially_signed', 'the member signs from their account');
select test.login('cccccccc-0000-0000-0000-000000000003');
select test.refused($$select sign_contract_as_counterparty('c7000000-0000-0000-0000-000000000001', null, 'Carl')$$, 'someone else cannot sign');
rollback;
