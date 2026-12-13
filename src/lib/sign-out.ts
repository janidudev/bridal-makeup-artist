import { advancePrivateSession } from "./private-session";
let leaving = false;

/** Share logout navigation with expired-session handling to avoid competing redirects. */
export function leaveOwnerSession() {
  if (leaving) return;
  leaving = true;
  advancePrivateSession();
  window.location.replace("/login");
}

/** Wait for server confirmation before clearing private state or notifying other tabs. */
export async function endOwnerSession(fetcher: typeof fetch = fetch) {
  const response = await fetcher("/api/auth/sign-out", {
    method: "POST",
    credentials: "same-origin",
    headers: { Accept: "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error("Sign-out failed.");
  const result: unknown = await response.json();
  if (
    !result ||
    typeof result !== "object" ||
    !("signedOut" in result) ||
    result.signedOut !== true
  )
    throw new Error("Sign-out was not confirmed.");
}
