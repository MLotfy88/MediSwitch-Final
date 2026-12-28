import { NextResponse } from "next/server";

// Security headers for server-rendered pages. Cloudflare Pages only applies
// public/_headers to static assets, so SSR HTML needs them here.
export function middleware() {
  const res = NextResponse.next();
  res.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  return res;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|images/|favicon\\.ico|icon-|og-image|llms\\.txt|ads\\.txt|sitemap\\.xml|robots\\.txt).*)",
  ],
};
