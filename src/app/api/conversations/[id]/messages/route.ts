// src/app/api/conversations/[id]/messages/route.ts
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { MESSAGE_MAX, dbRefusal, isUuid, text } from "@/lib/validate";

export async function GET(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const conversationId = params.id;
    if (!isUuid(conversationId)) return NextResponse.json({ error: "Conversation not found" }, { status: 404 });

    // Verify access
    const { data: convo } = await supabase
      .from("conversations")
      .select("*")
      .eq("id", conversationId)
      .or(`participant_a.eq.${user.id},participant_b.eq.${user.id}`)
      .single();

    if (!convo) return NextResponse.json({ error: "Conversation not found" }, { status: 404 });

    // Fetch messages and mark the unread ones as read, at the same time.
    const isA = convo.participant_a === user.id;
    const readCol = isA ? "read_by_a" : "read_by_b";
    const [{ data: messages }] = await Promise.all([
      supabase
        .from("messages")
        .select("*")
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: true }),
      supabase
        .from("messages")
        .update({ [readCol]: true })
        .eq("conversation_id", conversationId)
        .eq(readCol, false)
        .neq("sender_id", user.id),
    ]);

    return NextResponse.json({ messages: messages || [], conversation: convo });
  } catch (e) {
    console.error("Messages GET error:", e);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

export async function POST(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const conversationId = params.id;
    if (!isUuid(conversationId)) return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
    const input = await request.json().catch(() => null);
    const msgBody = text(input?.body, MESSAGE_MAX);
    const template_key = typeof input?.template_key === "string" && /^[a-z_]{1,32}$/.test(input.template_key) ? input.template_key : null;

    if (!msgBody) return NextResponse.json({ error: "Message body required" }, { status: 400 });

    // Verify access & get convo
    const { data: convo } = await supabase
      .from("conversations")
      .select("*")
      .eq("id", conversationId)
      .or(`participant_a.eq.${user.id},participant_b.eq.${user.id}`)
      .single();

    if (!convo) return NextResponse.json({ error: "Conversation not found" }, { status: 404 });

    const isA = convo.participant_a === user.id;

    const { data: message, error } = await supabase
      .from("messages")
      .insert({
        conversation_id: conversationId,
        sender_id: user.id,
        body: msgBody,
        template_key,
        read_by_a: isA ? true : false,
        read_by_b: isA ? false : true,
      })
      .select()
      .single();

    const refused = dbRefusal(error);
    if (refused) return NextResponse.json({ error: refused.error }, { status: refused.status });
    if (error) return NextResponse.json({ error: "Your message didn't send. Please try again." }, { status: 500 });

    // Update conversation preview
    await supabase.from("conversations").update({
      last_message_at: new Date().toISOString(),
      last_message_preview: msgBody.slice(0, 120),
      // A new message brings an archived chat back for both people.
      archived_by_a: false,
      archived_by_b: false,
    }).eq("id", conversationId);

    // Notify the other participant
    const recipientId = isA ? convo.participant_b : convo.participant_a;
    if (recipientId) {
      await supabase.from("notifications").insert({
        user_id: recipientId,
        type: "message",
        title: "New message",
        body: msgBody.slice(0, 80),
        data: { conversation_id: conversationId },
      });
    }

    return NextResponse.json({ message });
  } catch (e) {
    console.error("Messages POST error:", e);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
