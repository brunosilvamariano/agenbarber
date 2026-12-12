import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { fail } from "../http/errors.mjs";
import { integrationEncryptionKey } from "../config/environment.mjs";
function key() {
  try {
    return integrationEncryptionKey();
  } catch {
    fail(
      503,
      "A proteção das integrações precisa ser configurada no servidor.",
    );
  }
}
export function encryptSecret(value) {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key(), iv);
  const encoded = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), encoded]
    .map((part) => part.toString("base64url"))
    .join(".");
}
export function decryptSecret(value) {
  const [iv, tag, encoded] = value
    .split(".")
    .map((part) => Buffer.from(part, "base64url"));
  const decipher = createDecipheriv("aes-256-gcm", key(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encoded), decipher.final()]).toString(
    "utf8",
  );
}
