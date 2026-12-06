// OTA manifest гарын үсгийн unit тест: Node-оор зурж, апп-ын verifyManifest()-ээр шалгана
import { generateKeyPairSync } from "node:crypto";
import { readFileSync } from "node:fs";
const REPO = process.argv[2] ?? new URL("..", import.meta.url).pathname.replace(/\/$/, "");
globalThis.window = {}; // updater.js нь window.Capacitor-ыг уншдаг
const { verifyManifest } = await import(`${REPO}/js/updater.js`);
const { signManifest, signedPayload: nodePayload } = await import(`${REPO}/scripts/ota-sign.mjs`);
const { signedPayload: appPayload } = await import(`${REPO}/js/updater.js`);

let fails = 0;
const check = (n, ok) => { console.log(`${ok ? "PASS" : "FAIL"}  ${n}`); if (!ok) fails++; };
const pair = () => {
  const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  return { priv: privateKey, pub: publicKey.export({ type: "spki", format: "der" }).toString("base64") };
};
const k = pair(), other = pair();
const base = { version: "1.0.2", url: "https://x/ota/poppy-1.0.2.zip", checksum: "a".repeat(64), minNative: "1.0.0", notes: "", date: "d" };
const signed = { ...base, sig: signManifest(base, k.priv) };

const m0 = { version: "1", url: "u", checksum: "c", minNative: undefined };
check("Node ба апп-ын payload ижил", nodePayload(signed) === appPayload(signed) && nodePayload(m0) === appPayload(m0));
check("зөв гарын үсэг хүлээн авна", await verifyManifest(signed, k.pub));
check("notes/date өөрчлөхөд нөлөөлөхгүй", await verifyManifest({ ...signed, notes: "x", date: "y" }, k.pub));
for (const f of ["version", "url", "minNative"]) check(`${f} өөрчилбөл татгалзана`, !(await verifyManifest({ ...signed, [f]: signed[f] + "9" }, k.pub)));
check("checksum өөрчилбөл татгалзана", !(await verifyManifest({ ...signed, checksum: "b".repeat(64) }, k.pub)));
check("minNative устгавал татгалзана", !(await verifyManifest({ ...signed, minNative: undefined }, k.pub)));
check("өөр түлхүүрээр зурсныг татгалзана", !(await verifyManifest({ ...base, sig: signManifest(base, other.priv) }, k.pub)));
check("sig байхгүй бол татгалзана", !(await verifyManifest(base, k.pub)));
check("эвдэрсэн base64 sig татгалзана", !(await verifyManifest({ ...signed, sig: "!!!" }, k.pub)));
check("буруу checksum формат татгалзана", !(await verifyManifest({ ...signed, checksum: "zz" }, k.pub)));
check("null manifest татгалзана", !(await verifyManifest(null, k.pub)));
check("эвдэрсэн public key → false (throw хийхгүй)", !(await verifyManifest(signed, "abc")));

// Репо дахь бодит latest.json нь репогийн нийтийн түлхүүрээр баталгаажна
const real = JSON.parse(readFileSync(`${REPO}/ota/latest.json`, "utf8"));
check("репогийн ota/latest.json баталгаажна", await verifyManifest(real));
console.log(fails ? `\n${fails} FAIL` : "\nБүгд PASS");
process.exit(fails ? 1 : 0);
