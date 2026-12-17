-- Ask with a note: the café's page shows the words, never who wrote them.
begin;
set local role authenticated; select test.login('aaaaaaaa-0000-0000-0000-000000000001');
select test.allowed($$insert into wish_asks (place_id, artwork_ids, note) select id, '{a0000000-0000-0000-0000-00000000000a}', '  I paint Letná at dawn, it would suit your window.  ' from wish_places where name = 'Místo'$$, 'A asks with a note');
select test.refused($$update wish_asks set note = repeat('x', 301) where artist_id = 'aaaaaaaa-0000-0000-0000-000000000001'$$, 'a note over 300 characters is refused');
select test.login('cccccccc-0000-0000-0000-000000000003');
select test.ok((select notes = array['I paint Letná at dawn, it would suit your window.'] from wish_pitch((select id from wish_places where name = 'Místo'))), 'someone else sees the trimmed note on the café page, without a name');
select test.allowed($$insert into wish_asks (place_id, artwork_ids) select id, '{}' from wish_places where name = 'Místo'$$, 'C asks without a note');
select test.ok((select cardinality(notes) = 1 and asks = 2 from wish_pitch((select id from wish_places where name = 'Místo'))), 'an ask without a note adds no empty line');
rollback;
