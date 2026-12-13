import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { environment } from "./config";
import { studioQueryDb } from "./db";
import * as schema from "./auth-schema";

let instance: ReturnType<typeof makeAuth> | undefined;

function makeAuth() {
  const origin = environment.origin;
  return betterAuth({
    appName: "Bridal Studio",
    baseURL: origin,
    secret: environment.authSecret,
    database: drizzleAdapter(studioQueryDb(), { provider: "pg", schema }),
    advanced: {
      database: { generateId: () => crypto.randomUUID() },
      useSecureCookies: origin.startsWith("https:"),
    },
    // All exposed owner form actions use the existing durable rate limiter.
    rateLimit: { enabled: false },
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      resetPasswordTokenExpiresIn: 30 * 60,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, token }) => {
        const [{ Resend }, { studioEmailHtml }] = await Promise.all([
          import("resend"),
          import("@/lib/studio/email-template"),
        ]);
        const reset = new URL("/reset-password", origin);
        reset.searchParams.set("token", token);
        const text =
          "Use the link below to reset your studio password. It expires in 30 minutes.";
        const { error } = await new Resend(environment.emailKey).emails.send({
          from: environment.emailFrom,
          to: user.email,
          subject: "Reset your studio password",
          text: text + "\n\n" + reset.href,
          html: await studioEmailHtml("Bridal Studio", text, {
            href: reset.href,
            label: "Reset password",
          }),
        });
        if (error) throw new Error("Password reset email could not be sent.");
      },
    },
  });
}

export function studioAuth() {
  return (instance ??= makeAuth());
}
