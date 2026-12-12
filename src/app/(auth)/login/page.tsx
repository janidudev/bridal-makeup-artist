import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/shared";
import { productionMode } from "@/lib/backend/config";
const notices: Record<string, string> = {
  invalid: "Sign-in failed. Check your email and password.",
  requested:
    "If this address belongs to an account, a reset link will be sent.",
  expired: "This reset link has expired. Request a new one.",
  updated: "Your password was changed. Sign in with your new password.",
  unavailable: "The sign-in service is temporarily unavailable.",
};
export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; reset?: string }>;
}) {
  const { status, reset } = await searchParams;
  return (
    <main className="studio-auth mx-auto mt-18 max-w-sm px-4">
      <div className="surface p-6 stack">
        <h1 className="text-2xl font-semibold">Artist sign-in</h1>
        {productionMode ? (
          <>
            {status && notices[status] && (
              <p role="status" className="callout">
                {notices[status]}
              </p>
            )}
            <form method="post" action="/api/auth/sign-in" className="stack">
              <Field label="Email">
                <Input
                  type="email"
                  name="email"
                  required
                  autoComplete="username"
                />
              </Field>
              <Field label="Password">
                <Input
                  type="password"
                  name="password"
                  required
                  autoComplete="current-password"
                />
              </Field>
              <Button type="submit">Sign in</Button>
            </form>
            <details id="password-reset" open={reset === "1"}>
              <summary className="muted cursor-pointer">
                Forgot your password?
              </summary>
              <form
                method="post"
                action="/api/auth/request-reset"
                className="stack mt-3"
              >
                <Field label="Account email">
                  <Input
                    type="email"
                    name="email"
                    required
                    autoComplete="email"
                  />
                </Field>
                <Button type="submit" variant="outline">
                  Request password reset
                </Button>
              </form>
            </details>
          </>
        ) : (
          <>
            <p className="muted">
              This workspace uses fictional data saved in this browser. You can
              open the demonstration without an account.
            </p>
            <Button asChild>
              <Link href="/admin">Open demo workspace</Link>
            </Button>
          </>
        )}
        <Button variant="outline" asChild>
          <Link href="/">Return to website</Link>
        </Button>
      </div>
    </main>
  );
}
