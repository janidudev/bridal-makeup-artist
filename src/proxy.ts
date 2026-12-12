import { NextResponse } from "next/server";

export function proxy() {
  const response = NextResponse.next();
  response.headers.set("Cache-Control", "private, no-store");
  // Send only the origin so form submissions carry it without exposing reset tokens.
  response.headers.set("Referrer-Policy", "strict-origin");
  return response;
}

export const config = {
  matcher: ["/admin/:path*", "/login", "/reset-password", "/api/auth/:path*"],
};
