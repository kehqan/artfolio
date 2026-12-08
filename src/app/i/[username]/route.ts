// Short invite link (You › Invite artists): artomango.com/i/<username>
// opens sign-up with the inviter remembered (profiles.referred_by).
import { NextResponse, type NextRequest } from "next/server";

export function GET(req: NextRequest, { params }: { params: { username: string } }) {
  const u = (params.username || "").toLowerCase().replace(/[^a-z0-9._-]/g, "").slice(0, 40);
  const to = new URL(u ? `/register?ref=${encodeURIComponent(u)}` : "/register", req.url);
  return NextResponse.redirect(to, 307);
}
