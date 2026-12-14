-- Sales: an artist records sales of their own works only.
begin;
set local role authenticated; select test.login('cccccccc-0000-0000-0000-000000000003');
select test.refused($$insert into sales (user_id, artwork_id, sale_price, currency, status) values ('cccccccc-0000-0000-0000-000000000003','a0000000-0000-0000-0000-00000000000a',1,'CZK','Pending')$$,
  'C cannot record a sale of A''s work');
select test.allowed($$insert into sales (user_id, sale_price, currency, status, buyer_name) values ('cccccccc-0000-0000-0000-000000000003',50,'CZK','Completed','X')$$,
  'C can record a sale with no work attached');
select test.refused($$insert into sales (user_id, sale_price, currency, status) values ('aaaaaaaa-0000-0000-0000-000000000001',1,'CZK','Pending')$$,
  'C cannot record a sale in A''s name');

select test.login('aaaaaaaa-0000-0000-0000-000000000001');
select test.allowed($$insert into sales (id, user_id, artwork_id, sale_price, currency, status, buyer_name) values ('5a000000-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000001','a0000000-0000-0000-0000-00000000000a',100,'CZK','Pending','Jo Buyer')$$,
  'A records a sale of their own work');
select test.allowed($$update sales set status = 'Completed' where id = '5a000000-0000-0000-0000-000000000001'$$, 'A marks it paid');
reset role;
select test.ok((select count(*) = 1 from certificates where sale_id = '5a000000-0000-0000-0000-000000000001'), 'a certificate is issued');
select test.ok((select status = 'sold' from artworks where id = 'a0000000-0000-0000-0000-00000000000a'), 'the work shows as sold');

set local role authenticated; select test.login('cccccccc-0000-0000-0000-000000000003');
select test.ok((select count(*) = 0 from sales where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'), 'C cannot see A''s sales');
select test.refused($$update sales set artwork_id = 'a0000000-0000-0000-0000-00000000000a' where user_id = 'cccccccc-0000-0000-0000-000000000003'$$,
  'C cannot move a sale onto A''s work');
rollback;
