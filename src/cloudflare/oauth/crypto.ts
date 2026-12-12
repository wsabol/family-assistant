const encoder = new TextEncoder();
const decoder = new TextDecoder();

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function encodeBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function encryptionKey(encodedKey: string) {
  const rawKey = base64ToBytes(encodedKey);
  if (rawKey.byteLength !== 32) {
    throw new Error("TOKEN_ENCRYPTION_KEY must be a base64-encoded 32-byte key");
  }
  return crypto.subtle.importKey("raw", rawKey, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function encryptJson(
  value: unknown,
  encodedKey: string,
  context: string,
): Promise<{ encryptedPayload: string; initializationVector: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: encoder.encode(context) },
    await encryptionKey(encodedKey),
    encoder.encode(JSON.stringify(value)),
  );
  return {
    encryptedPayload: bytesToBase64(new Uint8Array(ciphertext)),
    initializationVector: bytesToBase64(iv),
  };
}

export async function decryptJson<T>(
  encryptedPayload: string,
  initializationVector: string,
  encodedKey: string,
  context: string,
): Promise<T> {
  const plaintext = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: base64ToBytes(initializationVector),
      additionalData: encoder.encode(context),
    },
    await encryptionKey(encodedKey),
    base64ToBytes(encryptedPayload),
  );
  return JSON.parse(decoder.decode(plaintext)) as T;
}

export function randomBase64Url(byteLength = 32): string {
  return encodeBase64Url(crypto.getRandomValues(new Uint8Array(byteLength)));
}

export async function sha256Base64Url(value: string): Promise<string> {
  return encodeBase64Url(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value))));
}
