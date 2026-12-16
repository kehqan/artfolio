-- Places to ask: asks, keeps, seen counts, admin results and merging.
begin;
set local role authenticated; select test.login('aaaaaaaa-0000-0000-0000-000000000001');
select test.allowed($$insert into wish_keeps (place_id) select id from wish_places where name = 'Místo'$$, 'A keeps a live place');
select test.allowed($$insert into wish_asks (place_id, artwork_ids) select id, '{a0000000-0000-0000-0000-00000000000a}' from wish_places where name = 'Místo'$$, 'A asks with her own work');
select test.refused($$insert into wish_keeps (place_id, artist_id) select id, 'cccccccc-0000-0000-0000-000000000003' from wish_places where name = 'Místo'$$, 'A can''t keep a place for C');
select test.allowed($$select wish_seen_mark(array(select id from wish_places where name in ('Místo', 'Café Letka')))$$, 'A marks two places seen');
select test.ok((select kept and asked and keeps = 1 from wish_feed() where name = 'Místo'), 'the feed says kept, asked, 1 keep');
select test.refused($$select * from wish_seen$$, 'nobody reads the seen list directly');
select test.refused($$select * from admin_wish_places()$$, 'an artist can''t read admin counts');
select test.refused($$select * from admin_wish_works((select id from wish_places where name = 'Místo'))$$, 'an artist can''t read the works offered');
select test.refused($$insert into wish_places (name, found_by, reviewed) values ('Sneaky', 'aaaaaaaa-0000-0000-0000-000000000001', true)$$, 'an artist can''t suggest a place as already reviewed');
select test.allowed($$insert into wish_places (name, found_by) values ('Café Nová', 'aaaaaaaa-0000-0000-0000-000000000001')$$, 'A suggests a place');

select test.login('cccccccc-0000-0000-0000-000000000003');
select test.ok((select count(*) = 0 from wish_keeps), 'C can''t see A''s keeps');
select test.ok((select not kept and keeps = 1 from wish_feed() where name = 'Místo'), 'C sees the keep count, not as his');
select test.refused($$delete from wish_keeps where artist_id = 'aaaaaaaa-0000-0000-0000-000000000001'$$, 'C can''t remove A''s keep');

select test.login_mfa('dddddddd-0000-0000-0000-000000000004');
select test.ok((select keeps = 1 and seen = 1 and asks = 1 from admin_wish_places() a join wish_places p using (id) where p.name = 'Místo'), 'admin sees asks, keeps and seen');
select test.ok((select n = 1 and title = 'Public work' from admin_wish_works((select id from wish_places where name = 'Místo'))), 'admin sees the work offered');
select test.allowed($$select admin_wish_merge((select id from wish_places where name = 'Café Nová'), (select id from wish_places where name = 'Café Letka'))$$, 'admin merges a suggestion');
select test.ok((select count(*) = 0 from wish_places where name = 'Café Nová'), 'the suggestion is gone after merging');
select test.allowed($$update wish_places set status = 'open' where name = 'Místo'$$, 'admin opens Místo''s wall');
select test.login('aaaaaaaa-0000-0000-0000-000000000001');
select test.ok((select count(*) = 1 from notifications where type = 'wish_open' and user_id = 'aaaaaaaa-0000-0000-0000-000000000001'), 'A (asked and kept) gets one notification');
rollback;
