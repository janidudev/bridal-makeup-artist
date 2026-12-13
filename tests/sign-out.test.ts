import { beforeEach, expect, it, vi } from "vitest";
import { endOwnerSession } from "@/lib/sign-out";

const fixture = vi.hoisted(() => ({
  signOut: vi.fn(),
  signInEmail: vi.fn(),
  owner: vi.fn(),
}));
vi.mock("@/lib/backend/auth", () => ({
  studioAuth: () => ({
    api: { signOut: fixture.signOut, signInEmail: fixture.signInEmail },
  }),
}));
vi.mock("@/lib/backend/config", () => ({
  productionMode: true,
  environment: { origin: "https://studio.example" },
}));
vi.mock("@/lib/backend/db", () => ({ sql: () => fixture.owner }));
vi.mock("@/lib/backend/http", () => {
  class HttpError extends Error {
    constructor(
      readonly status: number,
      message: string,
    ) {
      super(message);
    }
  }
  return {
    HttpError,
    json: (data: unknown, status = 200) =>
      Response.json(data, {
        status,
        headers: { "Cache-Control": "private, no-store" },
      }),
    rateLimit: vi.fn(),
    sameOrigin: (request: Request) => {
      if (request.headers.get("origin") !== "https://studio.example")
        throw new HttpError(403, "Invalid origin");
    },
  };
});
import { POST } from "@/app/api/auth/[operation]/route";

const context = { params: Promise.resolve({ operation: "sign-out" }) };
function request(
  accept = "application/json",
  origin = "https://studio.example",
) {
  return new Request("https://studio.example/api/auth/sign-out", {
    method: "POST",
    headers: { accept, origin, cookie: "session=fixture" },
  });
}
beforeEach(() => {
  fixture.signOut.mockReset();
});

it("confirms JSON sign-out and forwards every cookie deletion", async () => {
  const headers = new Headers();
  headers.append("Set-Cookie", "session=; Max-Age=0; Path=/; HttpOnly");
  headers.append("Set-Cookie", "session_data=; Max-Age=0; Path=/; HttpOnly");
  fixture.signOut.mockResolvedValue(new Response(null, { headers }));
  const response = await POST(request(), context);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ signedOut: true });
  expect(response.headers.getSetCookie()).toHaveLength(2);
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect(fixture.signOut.mock.calls[0][0].headers.get("cookie")).toBe(
    "session=fixture",
  );
});

it("preserves the native form redirect", async () => {
  fixture.signOut.mockResolvedValue(new Response(null));
  const response = await POST(request("text/html"), context);
  expect(response.status).toBe(303);
  expect(response.headers.get("location")).toBe("https://studio.example/login");
});

it.each(["rejection", "exception"])(
  "does not report success on server %s",
  async (mode) => {
    if (mode === "rejection")
      fixture.signOut.mockResolvedValue(new Response(null, { status: 500 }));
    else fixture.signOut.mockRejectedValue(new Error("Database unavailable"));
    const response = await POST(request(), context);
    expect(response.status).toBe(503);
    expect(response.headers.has("location")).toBe(false);
  },
);

it("rejects cross-origin sign-out before touching the session", async () => {
  expect(
    (await POST(request("application/json", "https://other.example"), context))
      .status,
  ).toBe(403);
  expect(fixture.signOut).not.toHaveBeenCalled();
});

it("the client awaits explicit confirmation and sends a same-origin POST", async () => {
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValue(Response.json({ signedOut: true }));
  await endOwnerSession(fetcher);
  expect(fetcher).toHaveBeenCalledWith(
    "/api/auth/sign-out",
    expect.objectContaining({
      method: "POST",
      credentials: "same-origin",
      redirect: "error",
      headers: { Accept: "application/json" },
    }),
  );
});

it.each([
  new Response(null, { status: 503 }),
  Response.json({}),
  new Response("<html>Login</html>"),
])(
  "the client refuses unsuccessful or unconfirmed responses",
  async (response) => {
    await expect(
      endOwnerSession(vi.fn<typeof fetch>().mockResolvedValue(response)),
    ).rejects.toThrow();
  },
);

function loginRequest(origin = "https://studio.example") {
  return new Request("https://studio.example/api/auth/sign-in", {
    method: "POST",
    headers: { Accept: "application/json", Origin: origin },
    body: new URLSearchParams({
      email: "artist@example.com",
      password: "fixture-password",
    }),
  });
}
const loginContext = { params: Promise.resolve({ operation: "sign-in" }) };
it("JSON sign-in returns once with session cookies and no redirect", async () => {
  fixture.owner.mockResolvedValue([{}]);
  fixture.signInEmail.mockResolvedValue(
    new Response(null, {
      headers: { "Set-Cookie": "session=fixture; HttpOnly; SameSite=Lax" },
    }),
  );
  const response = await POST(loginRequest(), loginContext);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ signedIn: true });
  expect(response.headers.has("location")).toBe(false);
  expect(response.headers.getSetCookie()).toHaveLength(1);
});
it("JSON invalid credentials return an inline error", async () => {
  fixture.owner.mockResolvedValue([{}]);
  fixture.signInEmail.mockResolvedValue(new Response(null, { status: 401 }));
  const response = await POST(loginRequest(), loginContext);
  expect(response.status).toBe(401);
  expect(await response.json()).toHaveProperty("error");
});
it("JSON sign-in preserves origin checks", async () => {
  expect(
    (await POST(loginRequest("https://other.example"), loginContext)).status,
  ).toBe(403);
});
