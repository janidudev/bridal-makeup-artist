"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, LoaderCircle, ArrowRight } from "lucide-react";
import { advancePrivateSession } from "@/lib/private-session";
import { Button } from "@/components/ui/button";
import { Field, TextInput as Input } from "@/components/display";

export function SignInForm() {
  const router = useRouter();
  const client = useQueryClient();
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setPending(true);
    setError("");
    const fields = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/auth/sign-in", {
        method: "POST",
        body: fields,
        headers: { Accept: "application/json" },
        credentials: "same-origin",
        redirect: "error",
        signal: AbortSignal.timeout(20_000),
      });
      const result = await response.json();
      if (!response.ok || result.signedIn !== true)
        throw new Error(result.error || "Sign-in failed. Please try again.");
      advancePrivateSession();
      await client.cancelQueries({ queryKey: ["admin"] });
      client.removeQueries({ queryKey: ["admin"] });
      client.getMutationCache().clear();
      router.replace("/admin");
    } catch (cause) {
      setError(
        cause instanceof Error && cause.name === "Error"
          ? cause.message
          : "We could not reach your studio. Check your connection and try again.",
      );
      submitting.current = false;
      setPending(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      action="/api/auth/sign-in"
      method="post"
      className="stack"
      aria-busy={pending}
    >
      <Field label="Email address">
        <Input
          name="email"
          type="email"
          autoComplete="username"
          required
          autoCapitalize="none"
          spellCheck={false}
          readOnly={pending}
          aria-describedby={error ? "sign-in-error" : undefined}
        />
      </Field>
      <Field label="Password">
        <div className="auth-password">
          <Input
            name="password"
            type={visible ? "text" : "password"}
            autoComplete="current-password"
            required
            maxLength={128}
            readOnly={pending}
            aria-describedby={error ? "sign-in-error" : undefined}
          />
          <button
            type="button"
            onClick={() => setVisible(!visible)}
            aria-label={visible ? "Hide password" : "Show password"}
            aria-pressed={visible}
          >
            {visible ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
      </Field>
      <p id="sign-in-error" role="alert" className="auth-error">
        {error}
      </p>
      <Button type="submit" disabled={pending}>
        {pending ? (
          <>
            <LoaderCircle
              size={18}
              className="animate-spin motion-reduce:animate-none"
            />{" "}
            Signing in...
          </>
        ) : (
          <>
            Sign in <ArrowRight size={18} />
          </>
        )}
      </Button>
    </form>
  );
}
