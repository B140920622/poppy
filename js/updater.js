// OTA (Play Store-гүй) шинэчлэлт.
// - Жижиг засвар: ota/latest.json дахь шинэ вэб багцыг арын горимд татаж, апп background руу ороход идэвхжүүлнэ.
// - Том шинэчлэл: native апп minNative-аас хуучин бол Store-оос заавал шинэчлүүлнэ.
// Google Play бодлогоор WebView доторх HTML/JS-ийг шинэчлэх нь зөвшөөрөгдөнө; native код зөвхөн Store-оор.
import { WEB_VERSION } from "./version.js";
import { OTA_PUBLIC_KEY } from "./ota-key.js";

const MANIFEST_URL = "https://b140920622.github.io/poppy/ota/latest.json";
export const STORE_URL = "https://play.google.com/store/apps/details?id=mn.poppy.game";

const Cap = window.Capacitor;
const isNative = !!Cap?.isNativePlatform?.();
const Updater = isNative ? Cap.Plugins?.CapacitorUpdater : null;
const App = isNative ? Cap.Plugins?.App : null;

// "1.2.10" > "1.2.9"
export function cmpVer(a = "0", b = "0") {
  const pa = String(a).split(".").map(Number), pb = String(b).split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return Math.sign(d);
  }
  return 0;
}

// scripts/ota-sign.mjs доторх signedPayload()-тай яг адил байх ёстой
export const signedPayload = (m) =>
  ["poppy-ota-v1", m.version, m.url, m.checksum, m.minNative ?? ""].join("\n");

const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/**
 * Manifest-ийн ECDSA P-256 гарын үсгийг шалгана. Checksum гарын үсэгт багтдаг тул
 * plugin zip-ийн SHA-256-г шалгахад бүх гинж баталгаажна.
 * GitHub Pages эвдэрсэн ч хувийн түлхүүргүйгээр хорлонтой багц түгээх боломжгүй.
 */
export async function verifyManifest(m, publicKey = OTA_PUBLIC_KEY) {
  if (!m || typeof m.sig !== "string" || !m.version || !m.url || !/^[0-9a-f]{64}$/.test(m.checksum ?? "")) return false;
  try {
    const key = await crypto.subtle.importKey("spki", b64(publicKey), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    return await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" }, key, b64(m.sig), new TextEncoder().encode(signedPayload(m)));
  } catch { return false; }
}

export async function nativeVersion() {
  try { return (await App?.getInfo())?.version ?? null; } catch { return null; }
}

export async function initUpdater({ onForceUpdate } = {}) {
  if (!isNative) return;
  // Шинэ багц амжилттай ачаалсныг мэдэгдэнэ (эс бөгөөс plugin өмнөх хувилбар руу буцаана)
  Updater?.notifyAppReady?.().catch(() => {});

  let m;
  try {
    const r = await fetch(`${MANIFEST_URL}?t=${Date.now()}`, { cache: "no-store" });
    if (!r.ok) return;
    m = await r.json();
  } catch { return; }      // офлайн: чимээгүй өнгөрнө
  // Гарын үсэггүй / хуурамч manifest-ийг бүхэлд нь үл тооно (force update-ийг ч мөн)
  if (!(await verifyManifest(m))) return;

  const nv = await nativeVersion();
  if (m.minNative && nv && cmpVer(nv, m.minNative) < 0) { onForceUpdate?.(m); return; }
  if (!Updater || !m.version || !m.url || cmpVer(m.version, WEB_VERSION) <= 0) return;

  try {
    const { bundles = [] } = await Updater.list();
    let b = bundles.find((x) => x.version === m.version && x.status !== "error");
    if (!b) b = await Updater.download({ url: m.url, version: m.version, checksum: m.checksum });
    await Updater.next({ id: b.id });
    // Апп background руу ороход шууд солино (хэрэглэгч тоглож байх үед reload хийхгүй)
    App?.addListener("appStateChange", ({ isActive }) => {
      if (!isActive) Updater.set({ id: b.id }).catch(() => {});
    });
  } catch { /* дараагийн удаа дахин оролдоно */ }
}
