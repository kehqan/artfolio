-- Test people: A artist, B venue, C another artist, D admin.
insert into auth.users (id, email, raw_user_meta_data) values
 ('aaaaaaaa-0000-0000-0000-000000000001','a@example.test','{"role":"artist"}'),
 ('bbbbbbbb-0000-0000-0000-000000000002','b@example.test','{"role":"venue"}'),
 ('cccccccc-0000-0000-0000-000000000003','c@example.test','{"role":"artist"}'),
 ('dddddddd-0000-0000-0000-000000000004','d@example.test','{"role":"artist"}') on conflict do nothing;
insert into profiles (id, email, full_name, username, role) values
 ('aaaaaaaa-0000-0000-0000-000000000001','a@example.test','Ada Artist','ada','artist'),
 ('bbbbbbbb-0000-0000-0000-000000000002','b@example.test','Bea Venue','bea','venue'),
 ('cccccccc-0000-0000-0000-000000000003','c@example.test','Carl Other','carl','artist'),
 ('dddddddd-0000-0000-0000-000000000004','d@example.test','Dee Admin','dee','admin') on conflict (id) do update set full_name = excluded.full_name, username = excluded.username, role = excluded.role;
insert into artworks (id, user_id, title, price, currency, status, images, visibility_online, location_lat, location_lng) values
 ('a0000000-0000-0000-0000-00000000000a','aaaaaaaa-0000-0000-0000-000000000001','Public work',12000,'CZK','available','{https://x/1.jpg}',null,null,null),
 ('a0000000-0000-0000-0000-00000000000b','aaaaaaaa-0000-0000-0000-000000000001','Secret work',9000,'CZK','available','{https://x/2.jpg}','private',50.08,14.42)
 on conflict do nothing;
insert into payment_methods (user_id, kind, enabled, config) values
 ('aaaaaaaa-0000-0000-0000-000000000001','bank_qr',true,'{"account":"123456789","bank_code":"0800","iban":"CZ6508000000192000145399"}') on conflict do nothing;
insert into conversations (id, participant_a, participant_b) values
 ('c0000000-0000-0000-0000-0000000000aa','aaaaaaaa-0000-0000-0000-000000000001','bbbbbbbb-0000-0000-0000-000000000002') on conflict do nothing;
insert into messages (id, conversation_id, sender_id, body) values
 ('e0000000-0000-0000-0000-0000000000aa','c0000000-0000-0000-0000-0000000000aa','aaaaaaaa-0000-0000-0000-000000000001','Hello from Ada') on conflict do nothing;
