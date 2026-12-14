// Fetching a page or image that someone typed in, from our server, without
// ever reaching our own network. Used by /api/og-preview.
//
// - Only http(s) on ports 80/443, no user:password in the link.
// - Every address a name resolves to must be public, and the connection is
//   made to the address that was checked (no second DNS lookup that could
//   answer differently).
// - Redirects are followed by hand, each one checked again.
// - At most maxBytes of the body are read, with a time limit.
import { lookup as dnsLookup } from "node:dns";
import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";
import type { LookupFunction } from "node:net";

/** Expands an IPv6 address to 8 numbers (no zone, may end in dotted IPv4). */
function ipv6Groups(ip: string): number[] | null {
  let v = ip.toLowerCase().split("%")[0];
  const dotted = v.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (dotted) {
    const p = dotted[1].split(".").map(Number);
    if (p.some(n => n > 255)) return null;
    v = v.slice(0, -dotted[1].length) + ((p[0] << 8) | p[1]).toString(16) + ":" + ((p[2] << 8) | p[3]).toString(16);
  }
  const halves = v.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const fill = 8 - head.length - tail.length;
  if (halves.length === 1 ? head.length !== 8 : fill < 1) return null;
  const parts = [...head, ...Array(halves.length === 2 ? fill : 0).fill("0"), ...tail];
  const nums = parts.map(h => (/^[0-9a-f]{1,4}$/.test(h) ? parseInt(h, 16) : NaN));
  return nums.some(Number.isNaN) ? null : nums;
}

function privateV4(ip: string): boolean {
  const [a, b] = ip.split(".").map(Number);
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || (a === 192 && b === 0)
    || (a === 198 && (b === 18 || b === 19)) || a >= 224;
}

/** Loopback, private, link-local (cloud metadata), carrier-grade NAT, multicast, reserved, and IPv6 forms of those. */
export function privateAddress(ip: string): boolean {
  if (isIP(ip) === 4) return privateV4(ip);
  const g = ipv6Groups(ip);
  if (!g) return true; // can't read it: don't go there
  const v4 = (hi: number, lo: number) => `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;
  // ::a.b.c.d (old IPv4-compatible) and ::ffff:a.b.c.d (IPv4-mapped), in any spelling.
  if (g.slice(0, 5).every(n => n === 0) && (g[5] === 0 || g[5] === 0xffff)) {
    if (g[5] === 0 && g[6] === 0 && g[7] <= 1) return true; // :: and ::1
    return privateV4(v4(g[6], g[7]));
  }
  if (g[0] === 0x64 && g[1] === 0xff9b) return true;                  // NAT64
  if (g[0] === 0x2002) return privateV4(v4(g[1], g[2]));               // 6to4
  if (g[0] === 0x2001 && g[1] === 0) return true;                      // Teredo
  if (g[0] === 0x2001 && g[1] === 0xdb8) return true;                  // documentation
  return (g[0] & 0xfe00) === 0xfc00 || (g[0] & 0xffc0) === 0xfe80 || (g[0] & 0xffc0) === 0xfec0 || (g[0] & 0xff00) === 0xff00
    || g.every(n => n === 0);
}

/** DNS lookup that refuses names pointing at a private address. The socket connects to what this returns. */
const guardedLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { all: true, verbatim: true }, (err, addrs) => {
    if (err) return callback(err, "", 4);
    if (!addrs.length || addrs.some(a => privateAddress(a.address))) {
      const e = Object.assign(new Error("private address"), { code: "EPRIVATE" });
      return callback(e as NodeJS.ErrnoException, "", 4);
    }
    if ((options as { all?: boolean }).all) return (callback as unknown as (e: null, a: typeof addrs) => void)(null, addrs);
    callback(null, addrs[0].address, addrs[0].family);
  });
};

/** Throws unless the link is http(s), on a normal port, without credentials, and not a private address literal. */
export function checkUrl(raw: string): URL {
  const u = new URL(raw);
  if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error("bad scheme");
  if (u.username || u.password) throw new Error("credentials");
  if (u.port && u.port !== "80" && u.port !== "443") throw new Error("port");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) && privateAddress(host)) throw new Error("private address");
  if (!isIP(host) && (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal") || !host.includes("."))) throw new Error("private name");
  return u;
}

export type Fetched = { status: number; type: string; body: Buffer; url: URL };

function once(url: URL, accept: string, maxBytes: number, timeoutMs: number): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: Buffer }> {
  return new Promise((resolve, reject) => {
    const mod = url.protocol === "https:" ? https : http;
    const req = mod.request(url, {
      method: "GET",
      lookup: guardedLookup,
      timeout: timeoutMs,
      headers: { "User-Agent": "Mozilla/5.0 (compatible; Artomango/1.0; +https://artomango.com)", Accept: accept },
    }, res => {
      const chunks: Buffer[] = [];
      let size = 0;
      res.on("data", (c: Buffer) => {
        chunks.push(c); size += c.length;
        if (size >= maxBytes) { res.destroy(); }
      });
      const done = () => resolve({ status: res.statusCode || 0, headers: res.headers, body: Buffer.concat(chunks).subarray(0, maxBytes) });
      res.on("end", done);
      res.on("close", done);
      res.on("error", reject);
    });
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", reject);
    setTimeout(() => req.destroy(new Error("timeout")), timeoutMs).unref();
    req.end();
  });
}

/** GETs a public link, following up to maxRedirects redirects. Throws when it can't or mustn't. */
export async function publicFetch(raw: string, opts: { accept: string; maxBytes: number; timeoutMs?: number; maxRedirects?: number }): Promise<Fetched> {
  let url = checkUrl(raw);
  const max = opts.maxRedirects ?? 3;
  for (let hop = 0; ; hop++) {
    const r = await once(url, opts.accept, opts.maxBytes, opts.timeoutMs ?? 6000);
    const loc = r.status >= 300 && r.status < 400 ? r.headers.location : undefined;
    if (!loc) return { status: r.status, type: String(r.headers["content-type"] || ""), body: r.body, url };
    if (hop >= max) throw new Error("too many redirects");
    url = checkUrl(new URL(loc, url).toString());
  }
}
