-- Editions: a print of 3 stays for sale until the 3rd copy is paid.
begin;
reset role;
insert into artworks (id, user_id, title, price, currency, status, images, art_type, edition_total)
values ('a0000000-0000-0000-0000-0000000000e1','aaaaaaaa-0000-0000-0000-000000000001','Print of 3',2000,'CZK','available','{https://x/e.jpg}','print',3);

set local role authenticated; select test.login('aaaaaaaa-0000-0000-0000-000000000001');
insert into sales (id, user_id, artwork_id, sale_price, currency, status, buyer_name) values
 ('5e000000-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000001','a0000000-0000-0000-0000-0000000000e1',2000,'CZK','Pending','One'),
 ('5e000000-0000-0000-0000-000000000002','aaaaaaaa-0000-0000-0000-000000000001','a0000000-0000-0000-0000-0000000000e1',2000,'CZK','Pending','Two'),
 ('5e000000-0000-0000-0000-000000000003','aaaaaaaa-0000-0000-0000-000000000001','a0000000-0000-0000-0000-0000000000e1',2000,'CZK','Pending','Three');
update sales set status = 'Completed' where id = '5e000000-0000-0000-0000-000000000001';
reset role;
select test.ok((select editions_sold = 1 and status = 'available' from artworks where id = 'a0000000-0000-0000-0000-0000000000e1'), 'one copy paid: 1 sold, still available');
select test.ok((select count(*) = 1 from certificates where sale_id = '5e000000-0000-0000-0000-000000000001'), 'the copy gets its own certificate');

set local role authenticated; select test.login('aaaaaaaa-0000-0000-0000-000000000001');
update sales set status = 'Completed' where id in ('5e000000-0000-0000-0000-000000000002','5e000000-0000-0000-0000-000000000003');
reset role;
select test.ok((select editions_sold = 3 and status = 'sold' from artworks where id = 'a0000000-0000-0000-0000-0000000000e1'), 'last copy paid: sold');

set local role authenticated; select test.login('aaaaaaaa-0000-0000-0000-000000000001');
update sales set status = 'Pending' where id = '5e000000-0000-0000-0000-000000000003';
reset role;
select test.ok((select editions_sold = 2 and status = 'available' from artworks where id = 'a0000000-0000-0000-0000-0000000000e1'), 'undo a payment: back to 2 sold, available');

set local role anon;
select test.ok((select editions_sold = 2 from artworks where id = 'a0000000-0000-0000-0000-0000000000e1'), 'visitors can read how many went');
rollback;

-- A one-off work still sells out on its first sale (01_sales covers the rest).

-- A sale saved as paid straight away also counts and gets its certificate.
begin;
reset role;
insert into artworks (id, user_id, title, price, currency, status, images, art_type, edition_total)
values ('a0000000-0000-0000-0000-0000000000e2','aaaaaaaa-0000-0000-0000-000000000001','Print of 2',2000,'CZK','available','{https://x/e.jpg}','print',2);
set local role authenticated; select test.login('aaaaaaaa-0000-0000-0000-000000000001');
insert into sales (id, user_id, artwork_id, sale_price, currency, status, buyer_name) values
 ('5e000000-0000-0000-0000-000000000011','aaaaaaaa-0000-0000-0000-000000000001','a0000000-0000-0000-0000-0000000000e2',2000,'CZK','Completed','Paid now');
reset role;
select test.ok((select editions_sold = 1 and status = 'available' from artworks where id = 'a0000000-0000-0000-0000-0000000000e2'), 'paid on save: counted, still available');
select test.ok((select count(*) = 1 from certificates where sale_id = '5e000000-0000-0000-0000-000000000011'), 'paid on save: certificate issued');
set local role authenticated; select test.login('aaaaaaaa-0000-0000-0000-000000000001');
insert into sales (user_id, artwork_id, sale_price, currency, status, buyer_name) values
 ('aaaaaaaa-0000-0000-0000-000000000001','a0000000-0000-0000-0000-00000000000a',100,'CZK','Completed','One-off');
reset role;
rollback;
begin;
set local role authenticated; select test.login('aaaaaaaa-0000-0000-0000-000000000001');
insert into sales (user_id, artwork_id, sale_price, currency, status, buyer_name) values
 ('aaaaaaaa-0000-0000-0000-000000000001','a0000000-0000-0000-0000-00000000000a',100,'CZK','Completed','One-off');
reset role;
select test.ok((select status = 'sold' from artworks where id = 'a0000000-0000-0000-0000-00000000000a'), 'a one-off work paid on save is sold');
rollback;
