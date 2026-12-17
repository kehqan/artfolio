-- Objects and prints: the new fields save, bad values are refused, visitors can read them.
begin;
set local role authenticated; select test.login('aaaaaaaa-0000-0000-0000-000000000001');
select test.allowed($$update artworks set weight_kg = 2.5, diameter_cm = 30, set_of = 3, series = 'Bowls' where id = 'a0000000-0000-0000-0000-00000000000a'$$, 'A saves weight, diameter, a set of 3 and a series');
select test.allowed($$update artworks set print_signed = true, edition_open = false, edition_total = 40, edition_ap = 4 where id = 'a0000000-0000-0000-0000-00000000000a'$$, 'A saves a signed edition of 40 with 4 proofs');
select test.refused($$update artworks set weight_kg = -1 where id = 'a0000000-0000-0000-0000-00000000000a'$$, 'a negative weight is refused');
select test.refused($$update artworks set set_of = 1 where id = 'a0000000-0000-0000-0000-00000000000a'$$, 'a set of 1 is refused');
set local role anon;
select test.ok((select weight_kg = 2.5 and set_of = 3 and edition_ap = 4 and print_signed from artworks where id = 'a0000000-0000-0000-0000-00000000000a'), 'a visitor reads the new fields of a public work');

-- An open edition never sells out.
reset role;
insert into artworks (id, user_id, title, price, currency, status, images, art_type, edition_open)
values ('a0000000-0000-0000-0000-0000000000f1','aaaaaaaa-0000-0000-0000-000000000001','Open print',900,'CZK','available','{https://x/o.jpg}','print',true);
set local role authenticated; select test.login('aaaaaaaa-0000-0000-0000-000000000001');
insert into sales (id, user_id, artwork_id, sale_price, currency, status, buyer_name) values
 ('5e000000-0000-0000-0000-0000000000f1','aaaaaaaa-0000-0000-0000-000000000001','a0000000-0000-0000-0000-0000000000f1',900,'CZK','Completed','One'),
 ('5e000000-0000-0000-0000-0000000000f2','aaaaaaaa-0000-0000-0000-000000000001','a0000000-0000-0000-0000-0000000000f1',900,'CZK','Pending','Two');
update sales set status = 'Completed' where id = '5e000000-0000-0000-0000-0000000000f2';
reset role;
select test.ok((select editions_sold = 2 and status = 'available' from artworks where id = 'a0000000-0000-0000-0000-0000000000f1'), 'two copies of an open edition paid: 2 sold, still for sale');
select test.ok((select count(*) = 2 from certificates where artwork_id = 'a0000000-0000-0000-0000-0000000000f1'), 'each copy gets a certificate');
set local role authenticated; select test.login('aaaaaaaa-0000-0000-0000-000000000001');
update sales set status = 'Pending' where id = '5e000000-0000-0000-0000-0000000000f2';
reset role;
select test.ok((select editions_sold = 1 and status = 'available' from artworks where id = 'a0000000-0000-0000-0000-0000000000f1'), 'undo one: back to 1 sold');
rollback;
