-- Chats: once sent, a message's words and sender stay as they were.
begin;
set local role authenticated; select test.login('bbbbbbbb-0000-0000-0000-000000000002');
select test.allowed($$update messages set read_by_b = true where conversation_id = 'c0000000-0000-0000-0000-0000000000aa'$$, 'B marks the chat read');
select test.allowed($$update conversations set archived_by_b = true where id = 'c0000000-0000-0000-0000-0000000000aa'$$, 'B archives the chat');
select test.allowed($$update conversations set last_message_at = now(), last_message_preview = 'hi' where id = 'c0000000-0000-0000-0000-0000000000aa'$$, 'the chat preview updates');
select test.refused($$update messages set body = 'changed' where id = 'e0000000-0000-0000-0000-0000000000aa'$$, 'B cannot change A''s words');
select test.refused($$update messages set sender_id = 'bbbbbbbb-0000-0000-0000-000000000002' where id = 'e0000000-0000-0000-0000-0000000000aa'$$, 'B cannot change who sent a message');
select test.refused($$update conversations set participant_a = 'cccccccc-0000-0000-0000-000000000003' where id = 'c0000000-0000-0000-0000-0000000000aa'$$, 'B cannot change who is in the chat');
select test.login('aaaaaaaa-0000-0000-0000-000000000001');
select test.refused($$update messages set body = 'edited' where id = 'e0000000-0000-0000-0000-0000000000aa'$$, 'A cannot rewrite a sent message either');
rollback;
