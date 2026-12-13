import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, TextInput as Input } from "@/components/display";
import { productionMode } from "@/lib/backend/config";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; token?: string }>;
}) {
  if (!productionMode) redirect("/login");
  const { status, token } = await searchParams;
  if (typeof token !== "string" || !/^[a-zA-Z0-9_-]{12,160}$/.test(token))
    redirect("/login?status=expired");
  return (
    <main className="studio-auth mx-auto mt-16 max-w-sm px-4">
      <form
        className="surface p-6 stack"
        method="post"
        action="/api/auth/update-password"
      >
        <h1 className="text-2xl font-semibold">Set your password</h1>
        <input type="hidden" name="token" value={token} />
        {status === "invalid" && (
          <p role="alert">
            Choose a password of at least 12 characters and try again.
          </p>
        )}
        <Field label="New password">
          <Input
            type="password"
            name="password"
            minLength={12}
            maxLength={128}
            required
            autoComplete="new-password"
          />
        </Field>
        <Button type="submit">Update password</Button>
      </form>
    </main>
  );
}
