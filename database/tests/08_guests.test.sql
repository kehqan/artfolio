-- Guest messages and old tables.
begin;
set local role anon; select test.anon();
select test.ok(start_guest_conversation('aaaaaaaa-0000-0000-0000-000000000001','Guest','g@example.test','hello','artwork', repeat('x', 500), 'T', jsonb_build_object('pad', repeat('y', 10000))) is not null, 'a guest can write to an artist');
reset role;
select test.ok((select context_meta is null and length(context_id) = 100 from conversations where guest_email = 'g@example.test'), 'oversized guest fields are trimmed');
set local role authenticated; select test.login('cccccccc-0000-0000-0000-000000000003');
select test.ok((select count(*) = 0 from admin_settings), 'admin settings are not readable by members');
rollback;
