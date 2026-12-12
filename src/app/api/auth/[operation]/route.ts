import { NextResponse } from "next/server";
import { studioAuth } from "@/lib/backend/auth";
import { environment, productionMode } from "@/lib/backend/config";
import { sql } from "@/lib/backend/db";
import { HttpError, json, rateLimit, sameOrigin } from "@/lib/backend/http";

function redirect(path: string, authResponse?: Response) {
  const response = NextResponse.redirect(
    new URL(path, environment.origin),
    303,
  );
  response.headers.set("Cache-Control", "private, no-store");
  for (const cookie of authResponse?.headers.getSetCookie() ?? [])
    response.headers.append("Set-Cookie", cookie);
  return response;
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ operation: string }> },
) {
  const { operation } = await params;
  if (operation === "request-reset" && productionMode)
    return redirect("/login?reset=1#password-reset");

  return new Response(null, {
    status: 405,
    headers: { Allow: "POST, OPTIONS", "Cache-Control": "private, no-store" },
  });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ operation: string }> },
) {
  if (!productionMode) return json({ error: "Unavailable in demo mode." }, 404);
  try {
    sameOrigin(request);
    const { operation } = await params;
    const api = studioAuth().api;
    const headers = request.headers;
    if (operation === "sign-out") {
      const result = await api.signOut({ headers, asResponse: true });
      return redirect(
        result.ok ? "/login" : "/login?status=unavailable",
        result,
      );
    }
    await rateLimit(request, "auth");
    const fields = await request.formData();
    const email = String(fields.get("email") ?? "")
      .trim()
      .toLowerCase()
      .slice(0, 254);
    const password = String(fields.get("password") ?? "");
    if (operation === "sign-in") {
      if (password.length > 128) return redirect("/login?status=invalid");
      const [owner] =
        await sql()`select 1 from studio.auth_users u join studio.artists a
        on a.auth_user_id::text=u.id where u.email=${email} and a.active`;
      if (!owner) return redirect("/login?status=invalid");
      const result = await api.signInEmail({
        headers,
        body: { email, password },
        asResponse: true,
      });
      return redirect(result.ok ? "/admin" : "/login?status=invalid", result);
    }
    if (operation === "request-reset") {
      const [owner] =
        await sql()`select 1 from studio.auth_users u join studio.artists a
        on a.auth_user_id::text=u.id where u.email=${email} and a.active`;
      if (owner) await api.requestPasswordReset({ headers, body: { email } });
      return redirect("/login?status=requested");
    }
    if (operation === "update-password") {
      const token = String(fields.get("token") ?? "");
      if (!/^[a-zA-Z0-9_-]{12,160}$/.test(token))
        return redirect("/login?status=expired");
      if (password.length < 12 || password.length > 128)
        return redirect(
          "/reset-password?status=invalid&token=" + encodeURIComponent(token),
        );
      const result = await api.resetPassword({
        headers,
        body: { newPassword: password, token },
        asResponse: true,
      });
      return redirect(
        result.ok ? "/login?status=updated" : "/login?status=expired",
        result,
      );
    }
    return json({ error: "Unknown operation." }, 404);
  } catch (error) {
    if (error instanceof HttpError && error.status === 403)
      return json({ error: error.message }, 403);
    return redirect("/login?status=unavailable");
  }
}
