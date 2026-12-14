-- Privacy: codes that can't be guessed, and what visitors can read.
begin;
set local role anon; select test.anon();
select code from reserve_work('a0000000-0000-0000-0000-00000000000a','bank_qr') r(code) \gset
select test.ok(:'code' ~ '^[A-Z2-9]{10}$', 'reservation codes are 10 characters');
select test.ok((select count(*) = 1 from reservation(:'code')), 'the code opens the reservation');
select test.refused($$select location_lat from artworks$$, 'visitors can''t read where a work is kept');
select test.refused($$select lat from profiles$$, 'visitors can''t read a person''s map position');
select test.refused($$select email from profiles$$, 'visitors can''t read emails');
select test.allowed($$select id, title, images, price, user_id from artworks$$, 'visitors still read works');
select test.allowed($$select id, username, full_name, location from profiles$$, 'visitors still read profiles');
reset role;
set local role authenticated; select test.login('aaaaaaaa-0000-0000-0000-000000000001');
select test.allowed($$select * from artworks where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'$$, 'the artist still reads all of their works');
insert into sales (id, user_id, artwork_id, sale_price, currency, status, buyer_name) values ('5a000000-0000-0000-0000-0000000000f1','aaaaaaaa-0000-0000-0000-000000000001','a0000000-0000-0000-0000-00000000000b',100,'CZK','Pending','Tereza Kovářová');
update sales set status = 'Completed' where id = '5a000000-0000-0000-0000-0000000000f1';
reset role;
select number as cert from certificates where sale_id = '5a000000-0000-0000-0000-0000000000f1' \gset
select test.ok(:'cert' ~ '^ART-[0-9]{4}-[0-9]{4,}-[A-Z2-9]{4}$', 'certificate numbers end in a random part');
set local role anon; select test.anon();
select test.ok((select owner_display is not null from verify_certificate(:'cert')), 'the check page shows the owner for a full number');
select test.ok((select count(*) = 0 from verify_certificate(regexp_replace(:'cert', '-[A-Z2-9]{4}$', ''))), 'a number without its ending finds nothing');
rollback;
