-- "Only me" works: the artist, admins, and people in a deal with the work.
begin;
set local role anon; select test.anon();
select test.ok((select count(*) = 1 from artworks where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'), 'visitors see only the public work');
select test.ok((select count(*) = 0 from artworks where visibility_online = 'private'), 'visitors can''t list Only me works');
set local role authenticated; select test.login('cccccccc-0000-0000-0000-000000000003');
select test.ok((select count(*) = 1 from artworks where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'), 'other members see only the public work');
select test.login('aaaaaaaa-0000-0000-0000-000000000001');
select test.ok((select count(*) = 2 from artworks where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'), 'the artist sees both');
select test.login_mfa('dddddddd-0000-0000-0000-000000000004');
select test.ok((select count(*) = 2 from artworks where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'), 'an admin sees both');
select test.login('aaaaaaaa-0000-0000-0000-000000000001');
select test.allowed($$insert into deals (artist_id, venue_id, started_by, artwork_ids) values ('aaaaaaaa-0000-0000-0000-000000000001','bbbbbbbb-0000-0000-0000-000000000002','aaaaaaaa-0000-0000-0000-000000000001','{a0000000-0000-0000-0000-00000000000b}')$$, 'A offers the Only me work to B');
select test.login('bbbbbbbb-0000-0000-0000-000000000002');
select test.ok((select count(*) = 2 from artworks where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'), 'B, in the deal, sees it');
rollback;
