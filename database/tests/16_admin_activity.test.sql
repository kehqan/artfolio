-- Admin sees a person's deals and sales; nobody else does.
begin;
insert into deals (id, artist_id, venue_id, started_by, artwork_ids, status) values
 ('de000000-0000-0000-0000-0000000000a1','aaaaaaaa-0000-0000-0000-000000000001','bbbbbbbb-0000-0000-0000-000000000002','aaaaaaaa-0000-0000-0000-000000000001','{a0000000-0000-0000-0000-00000000000a}','sent');
insert into sales (user_id, sale_price, currency, status, buyer_name, sale_date) values
 ('aaaaaaaa-0000-0000-0000-000000000001',5000,'CZK','pending','Petra','2026-12-01');
set local role authenticated;
select test.login('aaaaaaaa-0000-0000-0000-000000000001');
select test.refused($$select * from admin_person_activity('aaaaaaaa-0000-0000-0000-000000000001')$$, 'an artist can''t call the admin activity list');
select test.login('dddddddd-0000-0000-0000-000000000004');
select test.refused($$select * from admin_person_activity('aaaaaaaa-0000-0000-0000-000000000001')$$, 'admin without a fresh code can''t either');
select test.login_mfa('dddddddd-0000-0000-0000-000000000004');
select test.ok((select count(*) = 1 from admin_person_activity('aaaaaaaa-0000-0000-0000-000000000001') where kind = 'deal' and other = 'Bea Venue' and what = 'Public work'), 'admin sees A''s deal with Bea and the work');
select test.ok((select count(*) = 1 from admin_person_activity('aaaaaaaa-0000-0000-0000-000000000001') where kind = 'sale' and other = 'Petra' and amount = 5000), 'admin sees A''s sale');
select test.ok((select count(*) = 1 from admin_person_activity('bbbbbbbb-0000-0000-0000-000000000002') where kind = 'deal' and other = 'Ada Artist'), 'the venue''s page shows the same deal, from its side');
rollback;
