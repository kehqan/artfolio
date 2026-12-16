import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isUuid, text } from "@/lib/validate";

export async function POST(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const artworkId = params.id;
    if (!isUuid(artworkId)) return NextResponse.json({ error: "Artwork not found" }, { status: 404 });

    // Fetch artwork
    const { data: artwork } = await supabase
      .from("artworks")
      .select("id, user_id, authentication_status, title")
      .eq("id", artworkId)
      .single();

    if (!artwork) {
      return NextResponse.json({ error: "Artwork not found" }, { status: 404 });
    }

    // Check permissions: owner or admin. Galleries are not verified yet, so the
    // gallery role cannot certify other people's work.
    const { data: profile } = await supabase
      .from("profiles")
      .select("role, full_name")
      .eq("id", user.id)
      .single();

    const isOwner = artwork.user_id === user.id;
    // Admin powers need the admin's authenticator code too (is_admin()).
    const { data: isAdmin } = await supabase.rpc("is_admin");

    if (!isOwner && !isAdmin) {
      return NextResponse.json(
        { error: "Only the artwork owner or an admin can authenticate" },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    const authentication_status = body?.authentication_status;
    const authenticated_by = text(body?.authenticated_by, 200);
    const notes = text(body?.notes, 2000);

    // Validate status
    const validStatuses = ["original", "limited_edition", "reproduction"];
    if (!authentication_status || !validStatuses.includes(authentication_status)) {
      return NextResponse.json(
        { error: `Invalid status. Must be one of: ${validStatuses.join(", ")}` },
        { status: 400 }
      );
    }

    const oldStatus = artwork.authentication_status;
    const authenticator = authenticated_by || profile?.full_name || "Unknown";

    // Update artwork
    const { data: updated, error: updateErr } = await supabase
      .from("artworks")
      .update({
        authentication_status,
        authenticated_by: authenticator,
        authentication_date: new Date().toISOString().split("T")[0],
        authentication_notes: notes || null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", artworkId)
      .select("id");

    if (updateErr) {
      console.error("Authenticate update error:", updateErr.message);
      return NextResponse.json({ error: "Could not save. Please try again." }, { status: 500 });
    }
    if (!updated?.length) {
      return NextResponse.json({ error: "You don't have permission to change this artwork" }, { status: 403 });
    }

    // Write audit log
    await supabase.from("authentication_log").insert({
      artwork_id: artworkId,
      action: "authenticate",
      old_status: oldStatus,
      new_status: authentication_status,
      performed_by: user.id,
      performer_name: authenticator,
      notes: notes || null,
    });

    return NextResponse.json({
      success: true,
      authentication_status,
      authenticated_by: authenticator,
      authentication_date: new Date().toISOString().split("T")[0],
    });
  } catch (e) {
    console.error("Authenticate API error:", e);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
