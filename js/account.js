// Нэвтрэх (имэйл OTP), Нэр#код профайл, leaderboard.
// window.supabase нь js/vendor/supabase.js (UMD)-ээс ирнэ.
import { i18n } from "./i18n.js";
import { SUPABASE_URL, SUPABASE_KEY } from "./config.js";

const t = (k) => i18n.t(k);
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const fullName = (p) => `${p.name}#${p.tag}`;

const NAME_RE = /^[A-Za-zА-Яа-яЁёӨөҮү0-9_]{3,16}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const overlay = document.getElementById("overlay");
const panel = overlay.querySelector(".panel");
const accountBtn = document.getElementById("account");
const boardBtn = document.getElementById("board");

let sb = null;
let session = null;
let profile = null;
let view = null;        // одоо нээлттэй дэлгэц
let email = "";
let hooks = { getLocalBest: () => 0, onRemoteBest: () => {} };

function errKey(e) {
  const m = `${e?.message || ""} ${e?.code || ""}`.toLowerCase();
  if (m.includes("invalid_name")) return "err_invalid_name";
  if (m.includes("name_full")) return "err_name_full";
  if (m.includes("rate") || e?.status === 429) return "err_rate";
  if (m.includes("expired") || m.includes("invalid") || m.includes("otp")) return "err_code";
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
    const local = hooks.getLocalBest();
    if (local > profile.best_score) await submitScore(local);
    else hooks.onRemoteBest(profile.best_score);
  }
}

export async function submitScore(score) {
  if (!sb || !session || !profile || score <= 0) return;
  try {
    const { data, error } = await sb.rpc("submit_score", { p_score: score });
    if (error) throw error;
    profile.best_score = data;
    hooks.onRemoteBest(data);
  } catch { /* офлайн: дараагийн нэвтрэлтэд локал шилдгийг илгээнэ */ }
}

/* ---------------- UI ---------------- */
function refreshHud() {
  accountBtn.hidden = !sb;
  boardBtn.hidden = !sb;
  accountBtn.textContent = profile ? fullName(profile) : `👤 ${t("acc_signIn")}`;
  boardBtn.setAttribute("aria-label", t("board_title"));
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
  email: () => `
    <h2 id="panel-title">${t("acc_signIn")}</h2>
    <p>${t("acc_signInHint")}</p>
    <form data-act="send">
      <label for="f-email">${t("acc_email")}</label>
      <input id="f-email" name="email" type="email" inputmode="email" autocomplete="email" required autofocus value="${esc(email)}" />
      <div class="msg" role="status"></div>
      <button class="btn" type="submit">${t("acc_sendCode")}</button>
    </form>
    <button class="btn ghost" data-act="close" type="button">${t("acc_guest")}</button>`,

  code: () => `
    <h2 id="panel-title">${t("acc_signIn")}</h2>
    <p>${t("acc_codeSent")}<br><strong>${esc(email)}</strong></p>
    <form data-act="verify">
      <label for="f-code">${t("acc_code")}</label>
      <input id="f-code" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6,10}" maxlength="10" required autofocus />
      <div class="msg" role="status"></div>
      <button class="btn" type="submit">${t("acc_verify")}</button>
    </form>
    <button class="btn ghost" data-act="back" type="button">${t("acc_back")}</button>`,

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
    <div class="tagline">${esc(profile.name)}<small>#${esc(profile.tag)}</small></div>
    <p>${t("acc_shareHint")}</p>
    <p>${t("acc_best")}: <strong>${esc(profile.best_score)}</strong></p>
    <div class="msg" role="status"></div>
    <button class="btn" data-act="copy" type="button">${t("acc_copy")}</button>
    <button class="btn ghost" data-act="rename" type="button">${t("acc_rename")}</button>
    <button class="btn ghost" data-act="signout" type="button">${t("acc_signOut")}</button>
    <button class="btn danger" data-act="delete" type="button">${t("acc_delete")}</button>
    <button class="btn ghost" data-act="close" type="button">${t("acc_close")}</button>`,

  confirmDelete: () => `
    <h2 id="panel-title">${t("acc_delete")}</h2>
    <p>${t("acc_deleteConfirm")}</p>
    <div class="msg" role="status"></div>
    <button class="btn danger" data-act="deleteYes" type="button">${t("acc_deleteYes")}</button>
    <button class="btn ghost" data-act="profile" type="button">${t("acc_back")}</button>`,

  board: ({ rows }) => {
    let body;
    if (!rows) body = `<p>${t("board_loading")}</p>`;
    else if (!rows.length) body = `<p>${t("board_empty")}</p>`;
    else body = `<ol class="board">${rows.map((r, i) => {
      const me = profile && r.name === profile.name && r.tag === profile.tag;
      return `<li class="${me ? "me" : ""}"><span class="rank">${i + 1}</span>`
        + `<span class="who">${esc(r.name)}<small>#${esc(r.tag)}</small></span>`
        + `<span class="pts">${esc(r.best_score)}</span></li>`;
    }).join("")}</ol>`;
    return `<h2 id="panel-title">🏆 ${t("board_title")}</h2>
      <div class="msg" role="status"></div>${body}
      <button class="btn ghost" data-act="close" type="button">${t("acc_close")}</button>`;
  },
};

function openAccount() {
  if (!session) render("email");
  else if (!profile) render("name");
  else render("profile");
}

async function openBoard() {
  render("board", {});
  const { data, error } = await sb.from("leaderboard").select("name, tag, best_score");
  if (view !== "board") return;
  if (error) { render("board", { rows: [] }); setMsg(t(errKey(error))); return; }
  render("board", { rows: data });
}

/* ---------------- Үйлдлүүд ---------------- */
const ACTIONS = {
  close,
  back: () => render("email"),
  profile: () => render("profile"),
  rename: () => render("name", { rename: true }),
  delete: () => render("confirmDelete"),

  async send(form) {
    email = form.email.value.trim();
    if (!EMAIL_RE.test(email)) return setMsg(t("err_email"));
    busy(form, true);
    const redirect = location.protocol.startsWith("http") ? location.origin + location.pathname : undefined;
    const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: redirect } });
    busy(form, false);
    if (error) return setMsg(t(errKey(error)));
    render("code");
  },

  async verify(form) {
    const token = form.code.value.trim();
    busy(form, true);
    const { error } = await sb.auth.verifyOtp({ email, token, type: "email" });
    busy(form, false);
    if (error) return setMsg(t(errKey(error)));
    // onAuthStateChange профайлыг ачаална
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

  async copy() {
    try {
      await navigator.clipboard.writeText(fullName(profile));
      setMsg(t("acc_copied"), "ok");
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
  const btn = e.target.closest("button[data-act]");
  if (btn) ACTIONS[btn.dataset.act]?.();
});
overlay.addEventListener("submit", (e) => {
  e.preventDefault();
  ACTIONS[e.target.dataset.act]?.(e.target);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && isOpen()) close();
});

for (const btn of [accountBtn, boardBtn]) btn.addEventListener("pointerdown", (e) => e.stopPropagation());
accountBtn.addEventListener("click", () => { accountBtn.blur(); openAccount(); });
boardBtn.addEventListener("click", () => { boardBtn.blur(); openBoard(); });

i18n.onChange(() => {
  refreshHud();
  if (view && view !== "board") openAccount();
});

/* ---------------- Эхлүүлэх ---------------- */
export async function initAccount(h) {
  hooks = { ...hooks, ...h };
  if (!window.supabase?.createClient) { refreshHud(); return; }
  sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  refreshHud();

  sb.auth.onAuthStateChange((event, s) => {
    session = s;
    // Supabase-ийн callback дотор өөр auth дуудлага хийхгүйн тулд дараагийн tick-д шилжүүлнэ
    setTimeout(async () => {
      try { await loadProfile(); } catch { /* офлайн */ }
      refreshHud();
      if (event === "SIGNED_IN" && (!profile || ["email", "code"].includes(view))) openAccount();
      if (event === "SIGNED_OUT") { profile = null; refreshHud(); }
    }, 0);
  });
}
