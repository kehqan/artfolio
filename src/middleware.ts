import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { adminCodeFresh } from "@/lib/admin-code";

export async function middleware(request: NextRequest) {
  // QR codes are upper case (lib/labels qrUrl, lib/promote): /S/CODE is served by /s/CODE
  // and /P/CODE by /p/CODE,
  // before anything else so a scan opens as fast as possible.
  if (request.nextUrl.pathname.startsWith("/S/") || request.nextUrl.pathname.startsWith("/P/")) {
    const url = request.nextUrl.clone();
    url.pathname = "/" + request.nextUrl.pathname[1].toLowerCase() + "/" + request.nextUrl.pathname.slice(3);
    return NextResponse.rewrite(url);
  }
  const path = request.nextUrl.pathname;
  // Usage counts (src/app/api/e) need no session: don't make them wait on auth.
  if (path === "/api/e") return NextResponse.next();
  // A visitor with no sign-in cookie can't have a session to check or refresh,
  // so skip the round trip to Supabase. Most public traffic (QR scans, profiles,
  // the home page) is like this and now gets its page without waiting on auth.
  const hasSession = request.cookies.getAll().some(c => c.name.startsWith("sb-") && c.name.includes("-auth-token"));
  if (!hasSession) {
    if (path.startsWith("/dashboard") || path === "/welcome" || path.startsWith("/print") || path.startsWith("/admin")) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    return NextResponse.next();
  }
  let supabaseResponse = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return request.cookies.getAll(); },
        setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );
  const { data: { user } } = await supabase.auth.getUser();
  if (!user && (path.startsWith("/dashboard") || path === "/welcome" || path.startsWith("/print"))) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  // A new artist's first visit to Home starts the welcome flow (src/app/welcome).
  // Sign-up sets welcome: "pending"; the flow sets "done" when it ends.
  if (user && path === "/dashboard" && user.user_metadata?.welcome === "pending" && user.user_metadata?.role === "artist") {
    return NextResponse.redirect(new URL("/welcome", request.url));
  }
  if (path.startsWith("/admin") || path.startsWith("/dashboard/admin")) {
    if (!user) return NextResponse.redirect(new URL("/login", request.url));
    const { data: me } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
    if (me?.role !== "admin") return NextResponse.redirect(new URL("/dashboard", request.url));
    // Admin also needs a code from an authenticator app, entered in the last
    // 12 hours (the database checks the same in is_admin()). /admin/verify
    // asks for it, or sets the app up the first time.
    if (path !== "/admin/verify") {
      const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (!adminCodeFresh(aal?.currentLevel, aal?.currentAuthenticationMethods)) {
        const to = new URL("/admin/verify", request.url);
        to.searchParams.set("next", path);
        return NextResponse.redirect(to);
      }
    }
    supabaseResponse.headers.set("X-Robots-Tag", "noindex, nofollow");
    supabaseResponse.headers.set("Cache-Control", "no-store");
  }
  if (user && (request.nextUrl.pathname === "/login" || request.nextUrl.pathname === "/register")) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }
  return supabaseResponse;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|woff2?|txt|xml|json|webmanifest)$).*)"],
};
