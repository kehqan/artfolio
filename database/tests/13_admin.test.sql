-- Admin needs a fresh authenticator code; admin changes are logged.
begin;
set local role authenticated;
select test.login('dddddddd-0000-0000-0000-000000000004');
select test.ok(not is_admin(), 'admin with only a password is not admin');
select test.refused($$select * from admin_people()$$, 'no admin list without the code');
select test.refused($$update artworks set hidden_by_admin = now() where id = 'a0000000-0000-0000-0000-00000000000a'$$, 'no hiding works without the code');
select test.login_mfa('dddddddd-0000-0000-0000-000000000004', '13 hours');
select test.ok(not is_admin(), 'a code from 13 hours ago is too old');
select test.login_mfa('dddddddd-0000-0000-0000-000000000004');
select test.ok(is_admin(), 'admin with a fresh code is admin');
select test.allowed($$update artworks set hidden_by_admin = now(), hidden_note = 'test' where id = 'a0000000-0000-0000-0000-00000000000a'$$, 'admin hides A''s work');
select test.ok((select count(*) = 1 from admin_log where target = 'artworks' and action = 'update'
                and target_id = 'a0000000-0000-0000-0000-00000000000a' and changed ? 'hidden_by_admin'), 'the hide is in the admin log');
select test.refused($$delete from admin_log$$, 'the admin can''t wipe the log');
select test.refused($$update admin_log set action = 'x'$$, 'the admin can''t edit the log');
select test.login_mfa('aaaaaaaa-0000-0000-0000-000000000001');
select test.ok(not is_admin(), 'an artist with a code is still not admin');
select test.ok((select count(*) = 0 from admin_log), 'an artist can''t read the log');
select test.refused($$insert into admin_log (action, target) values ('update', 'x')$$, 'an artist can''t write the log');
rollback;
