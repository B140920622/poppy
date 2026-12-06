// OTA багц үүсгэнэ: www/-г zip болгож ota/poppy-<ver>.zip, ota/latest.json бичнэ.
// Хэрэглээ: js/version.js доторх WEB_VERSION-ийг нэмэгдүүлээд
//   OTA_SIGNING_KEY=/зам/poppy-ota-signing-key.pem npm run ota
// дараа нь commit + push. Түлхүүр олдохгүй бол script зогсоно (апп гарын үсэггүй manifest-ийг үл тооно).
// Native plugin нэмсэн / Android код өөрчилсөн бол OTA биш, Play Store-оор гаргаж
// latest.json-ийн minNative-ийг шинэ native хувилбар болгоно.
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, existsSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, relative } from "node:path";
import { zipSync } from "fflate";
import { loadSigningKey, signManifest } from "./ota-sign.mjs";

const BASE = "https://b140920622.github.io/poppy/ota";
const version = readFileSync("js/version.js", "utf8").match(/WEB_VERSION\s*=\s*"([^"]+)"/)[1];

// Түлхүүр байхгүй бол юу ч өөрчлөхөөс өмнө зогсоно
const signingKey = loadSigningKey();

execSync("node scripts/build-www.mjs", { stdio: "inherit" });

const files = {};
(function walk(dir) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p);
    else files[relative("www", p).split("\\").join("/")] = readFileSync(p);
  }
})("www");
const zip = zipSync(files, { level: 9 });

mkdirSync("ota", { recursive: true });
const prevPath = "ota/latest.json";
const prev = existsSync(prevPath) ? JSON.parse(readFileSync(prevPath, "utf8")) : {};
// Өмнөх багцуудыг устгана (репо томрохоос сэргийлнэ)
for (const f of readdirSync("ota")) if (f.endsWith(".zip")) rmSync(join("ota", f));

const name = `poppy-${version}.zip`;
writeFileSync(join("ota", name), zip);
const manifest = {
  version,
  url: `${BASE}/${name}`,
  checksum: createHash("sha256").update(zip).digest("hex"),
  minNative: prev.minNative || "1.0.0",
  notes: prev.version === version ? prev.notes || "" : "",
  date: new Date().toISOString(),
};
manifest.sig = signManifest(manifest, signingKey);
writeFileSync(prevPath, JSON.stringify(manifest, null, 2) + "\n");
console.log(`OTA ${version}: ${name} (${(zip.length / 1024).toFixed(0)} KB)`);
