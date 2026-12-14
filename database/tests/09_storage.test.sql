-- Storage: people upload only into their own folder.
begin;
insert into storage.buckets (id, name, public) values ('artworks','artworks',true) on conflict do nothing;
set local role authenticated; select test.login('cccccccc-0000-0000-0000-000000000003');
select test.allowed($$insert into storage.objects (bucket_id, name, owner_id) values ('artworks', 'cccccccc-0000-0000-0000-000000000003/a.jpg', 'cccccccc-0000-0000-0000-000000000003')$$, 'C uploads into their own folder');
select test.refused($$insert into storage.objects (bucket_id, name, owner_id) values ('artworks', 'aaaaaaaa-0000-0000-0000-000000000001/a.jpg', 'cccccccc-0000-0000-0000-000000000003')$$, 'C cannot upload into A''s folder');
select test.refused($$insert into storage.objects (bucket_id, name, owner_id) values ('campaign', 'x.jpg', 'cccccccc-0000-0000-0000-000000000003')$$, 'only admins upload home page photos');
rollback;
