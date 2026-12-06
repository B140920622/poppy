// OTA manifest-ийн гарын үсэг: зурах (Node) болон шалгахад ашиглах нийтлэг текст.
import { createPrivateKey, sign } from "node:crypto";
import { readFileSync } from "node:fs";

// Гарын үсэг зурах талбарууд. js/updater.js доторх signedPayload()-тай яг адил байх ёстой.
export const signedPayload = (m) =>
  ["poppy-ota-v1", m.version, m.url, m.checksum, m.minNative ?? ""].join("\n");

export function loadSigningKey() {
  const path = process.env.OTA_SIGNING_KEY || "ota-signing-key.pem";
  try {
    return createPrivateKey(readFileSync(path));
  } catch {
    throw new Error(`OTA гарын үсгийн хувийн түлхүүр олдсонгүй: ${path} (OTA_SIGNING_KEY-ээр зааж өгнө үү)`);
  }
}

// WebCrypto-д тохирох raw r||s (IEEE P1363) хэлбэрээр base64 буцаана
export const signManifest = (m, key) =>
  sign("sha256", Buffer.from(signedPayload(m)), { key, dsaEncoding: "ieee-p1363" }).toString("base64");
