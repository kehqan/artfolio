/** @type {import('next').NextConfig} */
const { withSentryConfig } = require("@sentry/nextjs/config");

// Files in /public keep the same name when they change, so they get a day of
// browser cache plus a week of "use the old copy while fetching the new one".
// Files Next builds (/_next/static) are already cached for a year, because
// their names change whenever their content does.
const PUBLIC_CACHE = "public, max-age=86400, stale-while-revalidate=604800";

const nextConfig = {
  // Explicitly pass env vars to client bundle at build time
  // This ensures NEXT_PUBLIC_ vars are always available even if set after initial build
  env: {
    NEXT_PUBLIC_GOOGLE_MAPS_API_KEY: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "",
  },
  // Responses are gzip/brotli compressed (Vercel does this at its edge too).
  compress: true,
  // The site never uses next/image, so switch the image resizer off entirely:
  // nothing for anyone to call (several Next.js advisories are about it).
  images: { unoptimized: true },
  // Next 14 only runs src/instrumentation.ts (crash reports) with this on.
  experimental: { instrumentationHook: true },
  // One address per screen (docs/ux handoff, section 3). Old addresses move
  // to the new tab names as each part of the app is rebuilt; query strings
  // carry through. Temporary (307) until launch.
  async redirects() {
    return [
      { source: "/dashboard/artworks", destination: "/dashboard/works", permanent: false },
      { source: "/dashboard/messages", destination: "/dashboard/inbox", permanent: false },
      // First 60 seconds: sign up with Apple, Google or an email code. The old
      // password form stays at /register?classic=1. Query (?ref=, ?role=) is kept.
      { source: "/register", destination: "/start", permanent: false, missing: [{ type: "query", key: "classic" }] },
    ];
  },
  async headers() {
    return [
      // Basic browser protections on every page: no framing by other sites
      // (our own site preview still works), no type guessing, no full URLs
      // sent to other sites, no microphone, camera only for our own pages.
      { source: "/:path*", headers: [
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        // Camera on our own pages only: Add a work opens it (docs/ux handoff, W1).
        { key: "Permissions-Policy", value: "camera=(self), microphone=(), payment=(), geolocation=(self)" },
        // Always HTTPS (Vercel sends this too; stating it keeps it if hosting changes).
        { key: "Strict-Transport-Security", value: "max-age=63072000" },
        // The parts of a Content Security Policy that can't break the site:
        // no plugins, no <base> hijack, forms only post here, only we may
        // frame our pages, and any http:// asset is fetched as https://.
        // (Limiting scripts too needs per-request nonces, which would turn off
        // the CDN caching of public pages; not worth it at this size.)
        { key: "Content-Security-Policy", value: "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'; upgrade-insecure-requests" },
      ] },
      { source: "/demo/:path*", headers: [{ key: "Cache-Control", value: PUBLIC_CACHE }] },
      { source: "/brand/:path*", headers: [{ key: "Cache-Control", value: PUBLIC_CACHE }] },
      // Paintings: never re-checked. A changed painting gets a new file name (sparrow-2.webp).
      { source: "/art/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      { source: "/:file(favicon\\.ico|favicon\\.svg|favicon-16\\.png|favicon-32\\.png|apple-touch-icon\\.png|icon-192\\.png|icon-512\\.png|icon-maskable-192\\.png|icon-maskable-512\\.png|logo\\.png|manifest\\.json)", headers: [{ key: "Cache-Control", value: PUBLIC_CACHE }] },
    ];
  },
};

// Crash reports (Sentry). Without SENTRY_AUTH_TOKEN the build still works, it
// just doesn't upload source maps (then stack traces show minified code).
module.exports = withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  url: process.env.SENTRY_URL || undefined,
  silent: !process.env.CI,
  telemetry: false,
  widenClientFileUpload: true,
  sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN, deleteSourcemapsAfterUpload: true },
  // Errors only: leave the tracing and replay code out of the pages people download.
  bundleSizeOptimizations: {
    excludeDebugStatements: true,
    excludeTracing: true,
    excludeReplayIframe: true,
    excludeReplayShadowDom: true,
    excludeReplayWorker: true,
  },
  suppressOnRouterTransitionStartWarning: true,
});
