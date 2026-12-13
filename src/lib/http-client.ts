import { recordProfileResponse } from "./query-profile";

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const start =
    process.env.NEXT_PUBLIC_STUDIO_RENDER_PROFILE === "1"
      ? performance.now()
      : 0;
  const response = await fetch(path, {
    ...init,
    cache: "no-store",
    credentials: "same-origin",
    headers: {
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...init.headers,
    },
  });
  const body = await response.json().catch(() => ({
    error: "The booking service is temporarily unavailable.",
  }));
  if (
    process.env.NEXT_PUBLIC_STUDIO_RENDER_PROFILE === "1" &&
    typeof window !== "undefined"
  )
    recordProfileResponse(init.signal, path, start, response.status);
  if (!response.ok)
    throw new ApiError(
      response.status,
      body.error ?? "The booking service could not complete this request.",
    );
  return body as T;
}
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
export function isProduction() {
  return (
    typeof document !== "undefined" &&
    document.documentElement.dataset.bookingMode === "neon"
  );
}
