import crypto from "node:crypto";

function encryptionKey() {
  const value = process.env.DISCORD_WEBHOOK_ENCRYPTION_KEY;
  if (!value) throw new Error("Missing DISCORD_WEBHOOK_ENCRYPTION_KEY");
  const key = Buffer.from(value, "base64");
  if (key.length !== 32) throw new Error("DISCORD_WEBHOOK_ENCRYPTION_KEY must be a base64-encoded 32-byte key");
  return key;
}

export function encryptWebhook(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return { iv: iv.toString("base64"), data: encrypted.toString("base64"), tag: cipher.getAuthTag().toString("base64") };
}

export function decryptWebhook(payload) {
  const decipher = crypto.createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(payload.iv, "base64"));
  decipher.setAuthTag(Buffer.from(payload.tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(payload.data, "base64")), decipher.final()]).toString("utf8");
}

export function validateDiscordWebhook(value) {
  let url;
  try { url = new URL(value); } catch { return false; }
  return url.protocol === "https:" && !url.username && !url.password && !url.port &&
    !url.search && !url.hash &&
    ["discord.com", "discordapp.com"].includes(url.hostname) &&
    /^\/api\/webhooks\/\d+\/[A-Za-z0-9._-]+\/?$/.test(url.pathname);
}
