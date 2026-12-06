import { ICONS } from "./icons.js";
import { settings } from "./settings.js";
import { WEB_VERSION } from "./version.js";
import { nativeVersion } from "./updater.js";
// Нэвтрэх (Google OAuth), Нэр#код профайл, leaderboard.
// Нэвтрээгүй бол оноо зөвхөн төхөөрөмж дээр (localStorage) хадгалагдана.
// window.supabase нь js/vendor/supabase.js (UMD)-ээс ирнэ.
import { i18n } from "./i18n.js";
import { SUPABASE_URL, SUPABASE_KEY } from "./config.js";

const t = (k) => i18n.t(k);
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const fullName = (p) => `${p.name}#${p.tag}`;

// Capacitor (Android/iOS) дотор ажиллаж байгаа эсэх
const Cap = window.Capacitor;
const isNative = !!Cap?.isNativePlatform?.();
const NATIVE_REDIRECT = "mn.poppy.game://auth-callback";
// Bundler ашиглаагүй тул native bridge-ийн Capacitor.Plugins-ийг шууд ашиглана
const plugin = (name) => (isNative ? (Cap.Plugins?.[name] ?? Cap.registerPlugin?.(name) ?? null) : null);
const Browser = plugin("Browser");
const CapApp = plugin("App");

const NAME_RE = /^[A-Za-zА-Яа-яЁёӨөҮү0-9_]{3,16}$/;

const overlay = document.getElementById("overlay");
const panel = overlay.querySelector(".panel");
let appVersion = null;
nativeVersion().then((v) => { appVersion = v; });
const PRIVACY_URL = "https://b140920622.github.io/poppy/privacy.html";
const accountBtn = document.getElementById("account");
const inboxBtn = document.getElementById("inbox");
const inboxDot = inboxBtn.querySelector(".dot");
inboxBtn.insertAdjacentHTML("afterbegin", ICONS.bell);
const boardBtn = document.getElementById("board");

let sb = null;
let session = null;
let profile = null;
let view = null;        // одоо нээлттэй дэлгэц
let hooks = { getLocalBest: () => 0, onRemoteBest: () => {} };

function errKey(e) {
  const m = `${e?.message || ""} ${e?.code || ""}`.toLowerCase();
  if (m.includes("invalid_name")) return "err_invalid_name";
  if (m.includes("player_not_found")) return "err_player_not_found";
  if (m.includes("cannot_follow_self")) return "err_follow_self";
  if (m.includes("follow_limit")) return "err_follow_limit";
  if (m.includes("name_full")) return "err_name_full";
  if (m.includes("rate") || e?.status === 429) return "err_rate";
  if (m.includes("provider") || m.includes("unsupported")) return "err_provider";
  if (m.includes("fetch") || m.includes("network")) return "err_network";
  return "err_generic";
}

/* ---------------- Өгөгдөл ---------------- */
async function loadProfile() {
  if (!session) { profile = null; return; }
  const { data, error } = await sb
    .from("profiles")
    .select("name, tag, best_score")
    .eq("id", session.user.id)
    .maybeSingle();
  if (error) throw error;
  profile = data;
  if (profile) {
    // Локал шилдгийг server рүү илгээхгүй: түүнийг шалгах боломжгүй (хуурах эрсдэлтэй).
    hooks.onRemoteBest(profile.best_score);
  }
}

/**
 * Тоглолт эхлэхэд server дээр run бүртгэнэ. Нэвтрээгүй эсвэл офлайн бол null.
 * Promise буцаана: тоглолт дуустал хүлээх шаардлагагүй.
 */
export function startRun() {
  if (!sb || !session || !profile) return Promise.resolve(null);
  return sb.rpc("start_run").then(
    ({ data, error }) => (error ? null : data ?? null),
    () => null,
  );
}

export async function submitScore(runPromise, score) {
  if (!sb || !session || !profile || score <= 0 || !runPromise) return;
  try {
    const runId = await runPromise;
    if (!runId) return;
    const { data, error } = await sb.rpc("submit_score", { p_run: runId, p_score: score });
    if (error) throw error;
    profile.best_score = data;
    hooks.onRemoteBest(data);
  } catch { /* офлайн эсвэл server татгалзсан: локал шилдэг хэвээр үлдэнэ */ }
}

/* ---------------- UI ---------------- */
function refreshHud() {
  accountBtn.hidden = !sb;
  boardBtn.hidden = !sb;
  if (profile) accountBtn.textContent = fullName(profile); else accountBtn.innerHTML = ICONS.user;
  boardBtn.innerHTML = ICONS.trophy;
  accountBtn.setAttribute("aria-label", profile ? fullName(profile) : t("acc_signIn"));
  boardBtn.setAttribute("aria-label", t("board_title"));
  inboxBtn.hidden = !sb;
  inboxBtn.setAttribute("aria-label", t("inbox_title"));
}

/* ---------------- Мэдэгдлийн хайрцаг ---------------- */
const ANN_SEEN_KEY = "poppy.annSeen";
const inbox = { notes: [], anns: [], tab: "notes" };
const annSeen = () => { try { return localStorage.getItem(ANN_SEEN_KEY) || ""; } catch { return ""; } };
const unreadNotes = () => inbox.notes.filter((n) => !n.read_at).length;
const unreadAnns = () => inbox.anns.filter((a) => a.created_at > annSeen()).length;
function refreshDot() { inboxDot.hidden = unreadNotes() + unreadAnns() === 0; }

async function loadInbox() {
  if (!sb) return;
  const [anns, notes] = await Promise.all([
    sb.from("announcements").select("id, title_mn, body_mn, title_en, body_en, created_at")
      .order("created_at", { ascending: false }).limit(20),
    session
      ? sb.from("notifications").select("id, kind, actor_name, actor_tag, created_at, read_at")
        .order("created_at", { ascending: false }).limit(30)
      : Promise.resolve({ data: [] }),
  ]);
  // Хүснэгт хараахан үүсээгүй, эсвэл офлайн бол чимээгүй өнгөрнө
  inbox.anns = anns.error ? [] : anns.data;
  inbox.notes = notes.error ? [] : notes.data;
  refreshDot();
}

async function markTabRead(tab) {
  if (tab === "anns" && inbox.anns.length) {
    try { localStorage.setItem(ANN_SEEN_KEY, inbox.anns[0].created_at); } catch { /* ignore */ }
  }
  if (tab === "notes" && session && unreadNotes()) {
    await sb.rpc("mark_notifications_read").catch(() => {});
    const now = new Date().toISOString();
    inbox.notes.forEach((n) => { n.read_at ||= now; });
  }
  refreshDot();
}

const fmtDate = (iso) => {
  const d = new Date(iso);
  // Зарим WebView mn-MN locale дэмждэггүй тул гараар форматлана
  return i18n.lang === "mn" ? `${d.getMonth() + 1}-р сарын ${d.getDate()}` : d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

async function openInbox(tab) {
  // Уншаагүй мэдэгдэлгүй бол мэдээний таб руу шууд орно
  inbox.tab = tab || (unreadNotes() || !unreadAnns() ? "notes" : "anns");
  render("inbox");
  await loadInbox().catch(() => {});
  if (view !== "inbox") return;
  render("inbox", { fresh: true });
  markTabRead(inbox.tab);
}

export const isOpen = () => !overlay.hidden;

function close() {
  overlay.hidden = true;
  view = null;
}

function render(next, extra = {}) {
  view = next;
  overlay.hidden = false;
  panel.innerHTML = VIEWS[next](extra);
  panel.querySelector("[autofocus]")?.focus();
}

function setMsg(text, kind = "err") {
  const el = panel.querySelector(".msg");
  if (el) { el.textContent = text; el.className = `msg ${kind}`; }
}

function busy(form, on) {
  form.querySelectorAll("button, input").forEach((el) => { el.disabled = on; });
}

const VIEWS = {
  signin: () => `
    <h2 id="panel-title">${t("acc_signIn")}</h2>
    <p>${t("acc_signInHint")}</p>
    <div class="msg" role="status"></div>
    <button class="btn google" data-act="google" type="button">
      <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
      ${t("acc_google")}
    </button>
    <button class="btn ghost" data-act="close" type="button">${t("acc_guest")}</button>`,

  name: ({ rename } = {}) => `
    <h2 id="panel-title">${rename ? t("acc_rename") : t("acc_pickName")}</h2>
    <p>${rename ? t("acc_renameWarn") : t("acc_pickNameHint")}</p>
    <form data-act="claim">
      <label for="f-name">${t("acc_name")}</label>
      <input id="f-name" name="name" maxlength="16" autocomplete="nickname" required autofocus value="${esc(profile?.name || "")}" />
      <div class="msg" role="status"></div>
      <button class="btn" type="submit">${t("acc_save")}</button>
    </form>
    <button class="btn ghost" data-act="${rename ? "profile" : "close"}" type="button">${rename ? t("acc_back") : t("acc_close")}</button>`,

  profile: () => `
    <h2 id="panel-title">${t("acc_you")}</h2>
    <div class="tagline has-copy">
      <span>${esc(profile.name)}<small>#${esc(profile.tag)}</small></span>
      <button class="copy" data-act="copy" type="button" aria-label="${t("acc_copy")}" title="${t("acc_copy")}">${ICONS.copy}</button>
    </div>
    <p>${t("acc_shareHint")}</p>
    <p>${t("acc_best")}: <strong>${esc(profile.best_score)}</strong></p>
    <div class="msg" role="status"></div>
    <button class="btn ghost" data-act="rename" type="button">${t("acc_rename")}</button>
    <button class="btn ghost" data-act="close" type="button">${t("acc_close")}</button>`,

  inbox: ({ fresh } = {}) => {
    const notesTab = inbox.tab === "notes";
    const cnt = (n) => (n ? `<span class="cnt">${n}</span>` : "");
    const seen = annSeen();
    let body;
    if (!fresh && !inbox.notes.length && !inbox.anns.length) body = `<p>${t("board_loading")}</p>`;
    else if (notesTab && !session) body = `<p>${t("inbox_signIn")}</p>`;
    else if (notesTab) {
      body = inbox.notes.length
        ? `<ul class="inbox">${inbox.notes.map((n) => `<li class="${n.read_at ? "" : "new"}">`
          + t("inbox_followed").replace("{who}", `<b style="display:inline">${esc(n.actor_name)}#${esc(n.actor_tag)}</b>`)
          + `<time>${fmtDate(n.created_at)}</time></li>`).join("")}</ul>`
        : `<p>${t("inbox_noNotes")}</p>`;
    } else {
      const en = i18n.lang === "en";
      body = inbox.anns.length
        ? `<ul class="inbox">${inbox.anns.map((a) => `<li class="${a.created_at > seen ? "new" : ""}">`
          + `<b>${esc(en ? a.title_en : a.title_mn)}</b>${esc(en ? a.body_en : a.body_mn)}`
          + `<time>${fmtDate(a.created_at)}</time></li>`).join("")}</ul>`
        : `<p>${t("inbox_noNews")}</p>`;
    }
    return `<h2 id="panel-title">${t("inbox_title")}</h2>
      <div class="tabs" role="tablist">
        <button class="tab ${notesTab ? "on" : ""}" role="tab" aria-selected="${notesTab}" data-act="inboxNotes" type="button">${t("inbox_notes")}${cnt(unreadNotes())}</button>
        <button class="tab ${notesTab ? "" : "on"}" role="tab" aria-selected="${!notesTab}" data-act="inboxAnns" type="button">${t("inbox_news")}${cnt(unreadAnns())}</button>
      </div>
      ${body}
      <button class="btn ghost" data-act="close" type="button">${t("acc_close")}</button>`;
  },

  settings: () => `
    <h2 id="panel-title">${t("set_title")}</h2>
    <div class="toggles">
      <button class="tile ${settings.sound ? "" : "off"}" data-act="toggleSound" type="button" aria-pressed="${settings.sound}">
        ${settings.sound ? ICONS.soundOn : ICONS.soundOff}<span>${t("set_sound")}</span><small>${t(settings.sound ? "set_on" : "set_off")}</small>
      </button>
      <button class="tile ${settings.vibrate ? "" : "off"}" data-act="toggleVibrate" type="button" aria-pressed="${settings.vibrate}">
        ${settings.vibrate ? ICONS.vibrateOn : ICONS.vibrateOff}<span>${t("set_vibrate")}</span><small>${t(settings.vibrate ? "set_on" : "set_off")}</small>
      </button>
    </div>
    ${session ? `<button class="btn ghost" data-act="accountMenu" type="button">${t("set_account")}</button>` : ""}
    <button class="btn ghost" data-act="close" type="button">${t("acc_close")}</button>
    <a class="link" href="${PRIVACY_URL}" data-act="privacy">${t("set_privacy")}</a>
    <p class="ver-line" style="margin:8px 0 0;text-align:center;font-size:12px;opacity:0.5">${t("set_version")} ${WEB_VERSION}${appVersion ? ` · ${t("set_app")} ${appVersion}` : ""}</p>`,

  // Эмзэг үйлдлүүдийг тусдаа дэд цэсэнд нууна (хүүхэд санамсаргүй дарахаас сэргийлнэ)
  accountMenu: () => `
    <h2 id="panel-title">${t("set_account")}</h2>
    ${profile ? `<div class="tagline">${esc(profile.name)}<small>#${esc(profile.tag)}</small></div>` : ""}
    <div class="msg" role="status"></div>
    <button class="btn ghost" data-act="signout" type="button">${t("acc_signOut")}</button>
    <button class="btn danger" data-act="delete" type="button">${t("acc_delete")}</button>
    <button class="btn ghost" data-act="settings" type="button">${t("acc_back")}</button>`,

  confirmDelete: () => `
    <h2 id="panel-title">${t("acc_delete")}</h2>
    <p>${t("acc_deleteConfirm")}</p>
    <div class="msg" role="status"></div>
    <button class="btn danger" data-act="deleteYes" type="button">${t("acc_deleteYes")}</button>
    <button class="btn ghost" data-act="accountMenu" type="button">${t("acc_back")}</button>`,

  board: ({ rows, tab = "global" }) => {
    const friends = tab === "friends";
    let body;
    if (friends && !profile) body = `<p>${t("board_friendsSignIn")}</p>`;
    else if (!rows) body = `<p>${t("board_loading")}</p>`;
    else if (!rows.length) body = `<p>${t("board_empty")}</p>`;
    else body = `<ol class="board">${rows.map((r, i) => {
      const me = r.is_me ?? (profile && r.name === profile.name && r.tag === profile.tag);
      const x = friends && !me
        ? `<button class="x" data-act="unfollow" data-name="${esc(r.name)}" data-tag="${esc(r.tag)}" type="button" aria-label="${t("board_unfollow")}">×</button>` : (friends ? "<span></span>" : "");
      return `<li class="${me ? "me" : ""} ${friends ? "f" : ""}"><span class="rank">${i + 1}</span>`
        + `<span class="who">${esc(r.name)}<small>#${esc(r.tag)}</small></span>`
        + `<span class="pts">${esc(r.best_score)}</span>${x}</li>`;
    }).join("")}</ol>`;
    const add = friends && profile ? `
      <form class="addfriend" data-act="follow">
        <input name="who" placeholder="${t("board_addPh")}" autocomplete="off" autocapitalize="off" aria-label="${t("board_addPh")}" required />
        <button class="btn" type="submit">${t("board_follow")}</button>
      </form>` : "";
    return `<h2 id="panel-title">🏆 ${t("board_title")}</h2>
      <div class="tabs" role="tablist">
        <button class="tab ${friends ? "" : "on"}" role="tab" aria-selected="${!friends}" data-act="tabGlobal" type="button">${t("board_global")}</button>
        <button class="tab ${friends ? "on" : ""}" role="tab" aria-selected="${friends}" data-act="tabFriends" type="button">${t("board_friends")}</button>
      </div>
      ${add}
      <div class="msg" role="status"></div>${body}
      <button class="btn ghost" data-act="close" type="button">${t("acc_close")}</button>`;
  },
};

function openAccount() {
  if (!session) render("signin");
  else if (!profile) render("name");
  else render("profile");
}

let boardTab = "global";
async function openBoard(tab = boardTab) {
  boardTab = tab;
  render("board", { tab });
  if (tab === "friends" && !profile) return;
  const { data, error } = tab === "friends"
    ? await sb.rpc("friends_leaderboard")
    : await sb.from("leaderboard").select("name, tag, best_score");
  if (view !== "board" || boardTab !== tab) return;
  if (error) { render("board", { rows: [], tab }); setMsg(t(errKey(error))); return; }
  render("board", { rows: data, tab });
}

export function openSettings() { render("settings"); }

/* ---------------- Үйлдлүүд ---------------- */
const ACTIONS = {
  close,
  profile: () => render("profile"),
  rename: () => render("name", { rename: true }),
  delete: () => render("confirmDelete"),
  settings: () => render("settings"),
  accountMenu: () => render("accountMenu"),
  toggleSound() { settings.toggle("sound"); render("settings"); },
  toggleVibrate() {
    settings.toggle("vibrate");
    if (settings.vibrate) { try { (Cap?.Plugins?.Haptics?.impact?.({ style: "MEDIUM" }) ?? navigator.vibrate?.(15)); } catch { /* ignore */ } }
    render("settings");
  },
  privacy() {
    if (isNative && Browser) Browser.open({ url: PRIVACY_URL });
    else window.open(PRIVACY_URL, "_blank", "noopener");
  },
  tabGlobal: () => openBoard("global"),
  inboxNotes() { inbox.tab = "notes"; render("inbox", { fresh: true }); markTabRead("notes"); },
  inboxAnns() { inbox.tab = "anns"; render("inbox", { fresh: true }); markTabRead("anns"); },
  tabFriends: () => openBoard("friends"),

  async follow(form) {
    const m = form.who.value.trim().match(/^(.+?)\s*#\s*(\d{6})$/);
    if (!m) return setMsg(t("err_bad_tag"));
    busy(form, true);
    const { error } = await sb.rpc("follow_player", { p_name: m[1], p_tag: Number(m[2]) });
    busy(form, false);
    if (error) return setMsg(t(errKey(error)));
    await openBoard("friends");
    setMsg(t("board_followed"), "ok");
  },

  async unfollow(_, btn) {
    btn.disabled = true;
    const { error } = await sb.rpc("unfollow_player", { p_name: btn.dataset.name, p_tag: Number(btn.dataset.tag) });
    if (error) { btn.disabled = false; return setMsg(t(errKey(error))); }
    openBoard("friends");
  },

  async google() {
    const btn = panel.querySelector("[data-act=google]");
    btn.disabled = true;
    if (isNative) {
      // Апп дотор: системийн хөтчөөр нэвтэрч, deep link-ээр буцаж ирнэ (PKCE)
      const { data, error } = await sb.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: NATIVE_REDIRECT, skipBrowserRedirect: true },
      });
      btn.disabled = false;
      if (error) return setMsg(t(errKey(error)));
      await Browser.open({ url: data.url, windowName: "_self" });
      return;
    }
    const redirectTo = location.origin + location.pathname;
    const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo } });
    // Амжилттай бол Google руу шилжинэ; буцаж ирэхэд detectSessionInUrl сессийг үүсгэнэ
    if (error) { btn.disabled = false; setMsg(t(errKey(error))); }
  },

  async claim(form) {
    const name = form.name.value.trim();
    if (!NAME_RE.test(name)) return setMsg(t("err_invalid_name"));
    busy(form, true);
    const { data, error } = await sb.rpc("claim_name", { p_name: name });
    busy(form, false);
    if (error) return setMsg(t(errKey(error)));
    const row = Array.isArray(data) ? data[0] : data;
    profile = { name: row.name, tag: row.tag, best_score: profile?.best_score ?? 0 };
    await loadProfile().catch(() => {});
    refreshHud();
    render("profile");
  },

  async copy(_, btn) {
    try {
      await navigator.clipboard.writeText(fullName(profile));
      setMsg(t("acc_copied"), "ok");
      if (btn) {
        // Хуулсныг тэмдэглэгээгээр харуулаад буцаана
        btn.innerHTML = ICONS.check;
        btn.classList.add("done");
        setTimeout(() => { btn.innerHTML = ICONS.copy; btn.classList.remove("done"); }, 1500);
      }
    } catch { setMsg(fullName(profile), "ok"); }
  },

  async signout() {
    await sb.auth.signOut();
    close();
  },

  async deleteYes() {
    const { error } = await sb.rpc("delete_account");
    if (error) return setMsg(t(errKey(error)));
    await sb.auth.signOut({ scope: "local" });
    close();
  },
};

overlay.addEventListener("pointerdown", (e) => e.stopPropagation());
overlay.addEventListener("click", (e) => {
  if (e.target === overlay) return close();
  const btn = e.target.closest("[data-act]");
  if (btn && btn.tagName !== "FORM") {
    if (btn.tagName === "A") e.preventDefault();
    ACTIONS[btn.dataset.act]?.(null, btn);
  }
});
overlay.addEventListener("submit", (e) => {
  e.preventDefault();
  ACTIONS[e.target.dataset.act]?.(e.target);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && isOpen()) close();
});

for (const btn of [accountBtn, boardBtn, inboxBtn]) btn.addEventListener("pointerdown", (e) => e.stopPropagation());
inboxBtn.addEventListener("click", () => { inboxBtn.blur(); openInbox(); });
accountBtn.addEventListener("click", () => { accountBtn.blur(); openAccount(); });
boardBtn.addEventListener("click", () => { boardBtn.blur(); openBoard(); });

i18n.onChange(() => {
  refreshHud();
  if (view === "settings" || view === "accountMenu") render(view);
  else if (view === "inbox") render("inbox", { fresh: true });
  else if (view && view !== "board") openAccount();
});

/* ---------------- Эхлүүлэх ---------------- */
export async function initAccount(h) {
  hooks = { ...hooks, ...h };
  if (!window.supabase?.createClient) { refreshHud(); return; }
  sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: !isNative, flowType: "pkce" },
  });

  if (isNative) {
    // mn.poppy.game://auth-callback?code=... -> сесс болгож солих
    CapApp.addListener("appUrlOpen", async ({ url }) => {
      if (!url?.startsWith(NATIVE_REDIRECT)) return;
      Browser.close().catch(() => {});
      const params = new URL(url).searchParams;
      const code = params.get("code");
      if (!code) { if (view) setMsg(params.get("error_description") || t("err_generic")); return; }
      const { error } = await sb.auth.exchangeCodeForSession(code);
      if (error && view) setMsg(t(errKey(error)));
    });
  }
  refreshHud();
  loadInbox().catch(() => {});
  // Апп нээлттэй байхад 2 минут тутам шинэ мэдэгдэл шалгана
  setInterval(() => { if (!document.hidden) loadInbox().catch(() => {}); }, 120000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) loadInbox().catch(() => {}); });

  sb.auth.onAuthStateChange((event, s) => {
    session = s;
    // Supabase-ийн callback дотор өөр auth дуудлага хийхгүйн тулд дараагийн tick-д шилжүүлнэ
    setTimeout(async () => {
      try { await loadProfile(); } catch { /* офлайн */ }
      refreshHud();
      // Google-ээс буцаж ирээд анх удаа нэвтэрсэн бол нэр сонгуулна
      if (event === "SIGNED_IN" && (!profile || view === "signin")) openAccount();
      if (event === "SIGNED_OUT") { profile = null; refreshHud(); }
      loadInbox().catch(() => {});
    }, 0);
  });
}
