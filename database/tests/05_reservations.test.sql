-- Reservations: open to visitors, within calm limits.
begin;
set local role anon; select test.anon();
select test.ok((select count(*) = 1 from reserve_work('a0000000-0000-0000-0000-00000000000a','bank_qr')), 'a visitor reserves a work');
select test.refused($$select * from reserve_work('a0000000-0000-0000-0000-00000000000b','bank_qr')$$, 'an Only me work can''t be reserved');
-- Reserve and let go until the weekly limit for one work is reached.
reset role; select public_code as code from sales where artwork_id = 'a0000000-0000-0000-0000-00000000000a' and status = 'Pending' \gset
set local role anon;
select test.allowed(format('select reservation_update(%L, %L)', :'code', 'cancel'), 'the visitor lets it go');
select code from reserve_work('a0000000-0000-0000-0000-00000000000a','bank_qr') r(code) \gset
select test.ok(:'code' is not null, 'reserved again');
select test.allowed(format('select reservation_update(%L, %L)', :'code', 'cancel'), 'let go again');
select code from reserve_work('a0000000-0000-0000-0000-00000000000a','bank_qr') r(code) \gset
select test.ok(:'code' is not null, 'reserved a third time');
select test.allowed(format('select reservation_update(%L, %L)', :'code', 'cancel'), 'let go a third time');
select test.refused($$select * from reserve_work('a0000000-0000-0000-0000-00000000000a','bank_qr')$$, 'a fourth reservation in a week is refused');
rollback;
