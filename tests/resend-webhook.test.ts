import { createHmac } from "node:crypto";
import { expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({
  secret: "c3R1ZGlvLXRlc3Qtd2ViaG9vay1zaWduaW5nLWtleQ==",
}));
vi.mock("@/lib/backend/config", () => ({
  environment: {
    emailKey: "re_fixture",
    emailWebhookSecret: "whsec_" + fixture.secret,
  },
}));
vi.mock("@/lib/backend/server", () => ({
  sql: () => {
    throw new Error(
      "Invalid or unsupported events must never access the database.",
    );
  },
}));
import { recordDeliveryWebhook } from "@/lib/studio/delivery";

it("uses the Resend signing secret to verify the original webhook body", async () => {
  const body = JSON.stringify({ type: "fixture.ignored", data: {} });
  const id = "msg_fixture";
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = createHmac("sha256", Buffer.from(fixture.secret, "base64"))
    .update([id, timestamp, body].join("."))
    .digest("base64");
  const request = new Request("https://studio.example/api/jobs/delivery", {
    method: "POST",
    headers: {
      "svix-id": id,
      "svix-timestamp": timestamp,
      "svix-signature": "v1," + signature,
    },
  });
  expect(await recordDeliveryWebhook(request, body)).toBe(true);
  expect(await recordDeliveryWebhook(request, body + " ")).toBe(false);
  expect(await recordDeliveryWebhook(new Request(request.url), body)).toBe(
    false,
  );
});
