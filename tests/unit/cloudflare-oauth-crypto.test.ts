import { describe, expect, it } from "vitest";

import { decryptJson, encryptJson } from "../../src/cloudflare/oauth/crypto.js";

const key = Buffer.alloc(32, 7).toString("base64");

describe("Worker OAuth token encryption", () => {
  it("round-trips tokens with an authenticated provider context", async () => {
    const encrypted = await encryptJson({ access_token: "secret" }, key, "google:calendar");
    await expect(decryptJson(
      encrypted.encryptedPayload,
      encrypted.initializationVector,
      key,
      "google:calendar",
    )).resolves.toEqual({ access_token: "secret" });
    await expect(decryptJson(
      encrypted.encryptedPayload,
      encrypted.initializationVector,
      key,
      "google:another-provider",
    )).rejects.toThrow();
  });

  it("requires a 256-bit key", async () => {
    await expect(encryptJson({}, Buffer.alloc(16).toString("base64"), "google:calendar"))
      .rejects.toThrow("32-byte key");
  });
});
