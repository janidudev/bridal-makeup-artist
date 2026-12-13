import "@fontsource-variable/manrope";
import { SignInForm } from "@/features/auth/sign-in-form";
import { Sparkles } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Field, TextInput as Input } from "@/components/display";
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
    <main className="studio-auth auth-page">
      <div className="auth-card stack">
        <span className="auth-brand">
          <Sparkles size={20} /> Bridal Studio
        </span>
        <div className="auth-heading">
          <h1>Welcome back</h1>
          <p>Sign in to manage your appointments and enquiries.</p>
        </div>
        {productionMode ? (
          <>
            {status && notices[status] && (
              <p role="status" className="callout">
                {notices[status]}
              </p>
            )}
            <SignInForm />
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
