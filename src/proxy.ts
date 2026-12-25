import { NextResponse, type NextRequest } from "next/server";

/**
 * Only scripts that carry the mark of this very reply can run, so a text that managed to look like code would not.
 * `style-src-attr` stays open because bars, levels and the room set their sizes with the style attribute: it cannot run anything.
 * While developing, Next needs to write code and styles on the fly.
 */
export function proxy(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID()), developing = process.env.NODE_ENV === "development";
  const policy = [
    "default-src 'none'", `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${developing ? " 'unsafe-eval'" : ""}`,
    developing ? "style-src 'self' 'unsafe-inline'" : `style-src 'self' 'nonce-${nonce}'`, "style-src-attr 'unsafe-inline'",
    "img-src 'self' data: blob:", "font-src 'self'", `connect-src 'self'${developing ? " ws:" : ""}`, "worker-src 'self'", "manifest-src 'self'", "media-src 'self'",
    "form-action 'self'", "base-uri 'none'", "frame-ancestors 'none'", "object-src 'none'",
  ].join("; ");
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("content-security-policy", policy);
  const reply = NextResponse.next({ request: { headers } });
  reply.headers.set("content-security-policy", policy);
  return reply;
}
export const config = { matcher: ["/((?!api/|_next/|sw\\.js|.*\\.(?:png|webp|svg|ico|webmanifest)$).*)"] };
