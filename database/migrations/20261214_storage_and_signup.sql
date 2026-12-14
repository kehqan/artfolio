-- Storage upload rules and the sign-up trigger, as they are on the live
-- database (read on 2026-12-14). Recorded here so the database can be rebuilt from the repo.
-- Safe to run more than once: it puts back exactly these rules.
--
-- Files go in a folder named after the person's user id
-- (avatars: avatars/<user id>.<ext>). Nobody can list other people's files;
-- public buckets are read through their public URLs.

drop policy if exists "Owners delete their own files" on storage.objects;
create policy "Owners delete their own files" on storage.objects for delete
  using (owner_id = (select auth.uid())::text and bucket_id = any (array['avatars', 'post-images', 'artworks', 'artwork-images']));

drop policy if exists "Owners see their own files" on storage.objects;
create policy "Owners see their own files" on storage.objects for select
  using (bucket_id = any (array['artworks', 'artwork-images', 'post-images', 'avatars'])
         and (owner_id = (select auth.uid())::text
              or (string_to_array(name, '/'))[1] = (select auth.uid())::text
              or (bucket_id = 'avatars' and split_part(split_part(name, '/', 2), '.', 1) = (select auth.uid())::text)));

drop policy if exists "Users can delete own artwork images" on storage.objects;
create policy "Users can delete own artwork images" on storage.objects for delete
  using (bucket_id = 'artworks' and auth.uid()::text = (string_to_array(name, '/'))[1]);

drop policy if exists "Users can update own artwork images" on storage.objects;
create policy "Users can update own artwork images" on storage.objects for update
  using (bucket_id = 'artworks' and auth.uid()::text = (string_to_array(name, '/'))[1]);

drop policy if exists "Users can upload artwork images" on storage.objects;
create policy "Users can upload artwork images" on storage.objects for insert
  with check (bucket_id = 'artworks' and auth.uid()::text = (string_to_array(name, '/'))[1]);

drop policy if exists "artwork-images owner delete" on storage.objects;
create policy "artwork-images owner delete" on storage.objects for delete
  using (bucket_id = 'artwork-images' and auth.uid()::text = (string_to_array(name, '/'))[1]);

drop policy if exists "artwork-images owner insert" on storage.objects;
create policy "artwork-images owner insert" on storage.objects for insert
  with check (bucket_id = 'artwork-images' and (string_to_array(name, '/'))[1] = auth.uid()::text);

drop policy if exists "avatars owner insert" on storage.objects;
create policy "avatars owner insert" on storage.objects for insert
  with check (bucket_id = 'avatars' and split_part(split_part(name, '/', 2), '.', 1) = auth.uid()::text);

drop policy if exists "avatars owner modify" on storage.objects;
create policy "avatars owner modify" on storage.objects for update
  using (bucket_id = 'avatars' and split_part(split_part(name, '/', 2), '.', 1) = auth.uid()::text)
  with check (bucket_id = 'avatars' and split_part(split_part(name, '/', 2), '.', 1) = auth.uid()::text);

drop policy if exists "campaign admin write" on storage.objects;
create policy "campaign admin write" on storage.objects for all
  using (bucket_id = 'campaign' and public.is_admin())
  with check (bucket_id = 'campaign' and public.is_admin());

drop policy if exists "post-images owner insert" on storage.objects;
create policy "post-images owner insert" on storage.objects for insert
  with check (bucket_id = 'post-images' and (string_to_array(name, '/'))[1] = auth.uid()::text);

-- New sign-ups get a profile (live trigger, read on 2026-12-14).
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
