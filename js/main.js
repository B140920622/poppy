import { i18n } from "./i18n.js";
import { createThemeController, WORLD_IDS } from "./themes.js";
import { ICONS } from "./icons.js";
import { settings } from "./settings.js";
import { WEB_VERSION } from "./version.js";
import { initUpdater, STORE_URL } from "./updater.js";
import { createWeather } from "./weather.js";
import { BIRDS, BIRD_IDS } from "./birds.js";
const weather = createWeather();
import { initAccount, startRun, submitScore, isOpen as panelOpen, openSettings } from "./account.js";

/* =========================================================
 * Тохиргоо. Бүх хэмжээ "world unit"-ээр, хурд нь секундээр.
 * Дэлгэцийн өндөр үргэлж WORLD_H unit тул ямар ч утсан дээр
 * хүндрэл ижил байна.
 * ========================================================= */
const CONFIG = {
  WORLD_H: 640,
  MAX_ASPECT: 0.75,       // өргөн / өндөр харьцааны дээд хязгаар
  GROUND_H: 90,
  GRAVITY: 1650,          // unit/s²
  FLAP_VELOCITY: -520,    // unit/s
  MAX_FALL: 760,
  SPEED_START: 175,       // unit/s
  SPEED_MAX: 245,
  GAP_START: 175,
  GAP_MIN: 138,
  STALK_W: 66,
  SPACING: 235,           // багана хоорондын хэвтээ зай
  RESTART_DELAY: 0.6,     // сек, санамсаргүй дахин эхлэхээс сэргийлнэ
  FIXED_DT: 1 / 120,
  STORAGE_KEY: "poppy.best",
};

const PALETTE = {
  outline: "#1a1033",
  poppy: "#ff5d8f",
  poppyLight: "#ff9fbd",
  petal: "#ffcf4a",
  text: "#fff7ec",
};

/* ---------------- Canvas & хэмжээ ---------------- */
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const settingsBtn = document.getElementById("settings");
const langBtn = document.getElementById("lang");
const $ = (id) => document.getElementById(id);
const wname = $("wname");
const overEl = $("over");
const overScore = $("over-score");
const WORLD_KEY = "poppy.world";
const BIRD_KEY = "poppy.bird";
let birdId = (() => { try { const b = localStorage.getItem(BIRD_KEY); return BIRDS[b] ? b : "snow"; } catch { return "snow"; } })();
const theme = createThemeController({
  world: (() => { try { return localStorage.getItem(WORLD_KEY) || "steppe"; } catch { return "steppe"; } })(),
});

const view = { cssW: 0, cssH: 0, dpr: 1, scale: 1, worldW: 360 };

function resize() {
  const cssH = window.innerHeight;
  const cssW = Math.min(window.innerWidth, Math.round(cssH * CONFIG.MAX_ASPECT));
  // 2-оос дээш DPR нүдэнд бараг ялгаагүй ч GPU ачааллыг 2 дахин нэмдэг
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  view.cssW = cssW;
  view.cssH = cssH;
  view.dpr = dpr;
  view.scale = cssH / CONFIG.WORLD_H;
  view.worldW = cssW / view.scale;

  canvas.style.width = cssW + "px";
  canvas.style.height = cssH + "px";
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);

  stars.regen();
}

/* ---------------- Хадгалалт (алдаанаас хамгаалсан) ---------------- */
const storage = {
  getBest() {
    try {
      const n = parseInt(localStorage.getItem(CONFIG.STORAGE_KEY), 10);
      return Number.isFinite(n) && n > 0 ? n : 0;
    } catch { return 0; }
  },
  setBest(v) {
    try { localStorage.setItem(CONFIG.STORAGE_KEY, String(v)); } catch { /* private mode */ }
  },
};

/* ---------------- Дуу (WebAudio, файлгүй) ---------------- */
/* ---------------- Haptics ---------------- */
// Native апп дээр Capacitor Haptics, вэб дээр navigator.vibrate ашиглана
const haptics = (() => {
  const H = window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins?.Haptics : null;
  const vib = (ms) => { try { navigator.vibrate?.(ms); } catch { /* дэмжихгүй */ } };
  return {
    tap() { if (settings.vibrate) H ? H.impact({ style: "LIGHT" }).catch(() => {}) : vib(8); },
    hit() { if (settings.vibrate) H ? H.impact({ style: "HEAVY" }).catch(() => {}) : vib([30, 40, 30]); },
  };
})();

const sound = {
  ctx: null,
  get muted() { return !settings.sound; },
  unlock() {
    if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) this.ctx = new AC();
  },
  tone(freqFrom, freqTo, dur, type = "sine", vol = 0.12) {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqFrom, t);
    osc.frequency.exponentialRampToValueAtTime(freqTo, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  },
  flap() { this.tone(520, 880, 0.09, "triangle", 0.08); },
  score() { this.tone(880, 1320, 0.12, "sine", 0.1); },
  hit() { this.tone(220, 60, 0.35, "sawtooth", 0.1); },
};

function applyLang() {
  langBtn.textContent = i18n.lang.toUpperCase();
  langBtn.setAttribute("aria-label", i18n.t("langLabel"));
  settingsBtn.setAttribute("aria-label", i18n.t("set_title"));
  canvas.setAttribute("aria-label", i18n.t("canvasLabel"));
  settingsBtn.innerHTML = ICONS.gear;
  wname.textContent = i18n.t("world_" + theme.world);
  $("bname").textContent = i18n.t("bird_" + birdId);
  $("ver").textContent = "v" + WEB_VERSION;
  $("bprev").setAttribute("aria-label", i18n.t("birdPrev"));
  $("bnext").setAttribute("aria-label", i18n.t("birdNext"));
  $("wprev").setAttribute("aria-label", i18n.t("worldPrev"));
  $("wnext").setAttribute("aria-label", i18n.t("worldNext"));
  $("over-title").textContent = i18n.t("gameOver");
  $("over-score-label").textContent = i18n.t("score");
  $("over-best-label").textContent = i18n.t("best") + ":";
  $("over-new").textContent = i18n.t("newBest");
  $("over-retry").innerHTML = ICONS.replay + `<span>${i18n.t("retry")}</span>`;
  $("over-board").innerHTML = ICONS.trophy + `<span>${i18n.t("board_title")}</span>`;
}
i18n.onChange(applyLang);
applyLang();

$("wprev").innerHTML = ICONS.prev;
$("wnext").innerHTML = ICONS.next;
function stepWorld(dir) {
  if (game.state !== State.READY) return;
  const i = WORLD_IDS.indexOf(theme.world);
  const next = WORLD_IDS[(i + dir + WORLD_IDS.length) % WORLD_IDS.length];
  theme.setWorld(next);
  try { localStorage.setItem(WORLD_KEY, next); } catch { /* ignore */ }
  game.reset();
  applyLang();
}
$("bprev").innerHTML = ICONS.prev;
$("bnext").innerHTML = ICONS.next;
function stepBird(dir) {
  if (game.state !== State.READY) return;
  const i = BIRD_IDS.indexOf(birdId);
  birdId = BIRD_IDS[(i + dir + BIRD_IDS.length) % BIRD_IDS.length];
  try { localStorage.setItem(BIRD_KEY, birdId); } catch { /* ignore */ }
  poppy.flapAt = game.time;      // сонгоход жаахан дэвнэ
  haptics.tap();
  applyLang();
}
for (const [id, fn] of [["wprev", () => stepWorld(-1)], ["wnext", () => stepWorld(1)], ["bprev", () => stepBird(-1)], ["bnext", () => stepBird(1)]]) {
  $(id).addEventListener("pointerdown", (e) => e.stopPropagation());
  $(id).addEventListener("click", (e) => { e.stopPropagation(); e.currentTarget.blur(); fn(); });
}

/* ---------------- Game over самбар ---------------- */
let overTimer = 0;
function showOver() {
  overEl.hidden = false;
  $("over-best").textContent = game.best;
  $("over-new").hidden = !game.newBest;
  $("over-board").hidden = $("board").hidden;
  // Оноог 0-ээс тоолж өсгөнө
  const target = game.score, t0 = performance.now(), dur = Math.min(700, 120 + target * 40);
  const tick = (now) => {
    if (overEl.hidden) return;
    const k = Math.min(1, (now - t0) / dur);
    overScore.textContent = Math.round(target * (1 - (1 - k) ** 3));
    if (k < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
function hideOver() {
  clearTimeout(overTimer);
  overEl.hidden = true;
}
overEl.addEventListener("pointerdown", (e) => { if (e.target !== overEl) e.stopPropagation(); });
$("over-retry").addEventListener("click", () => game.reset());
$("over-board").addEventListener("click", () => $("board").click());

langBtn.addEventListener("pointerdown", (e) => e.stopPropagation());
langBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  // Тоглолтын дундуур хэл солихгүй
  if (game.state !== State.PLAYING) i18n.next();
  langBtn.blur();
});

settingsBtn.addEventListener("pointerdown", (e) => e.stopPropagation());
settingsBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  settingsBtn.blur();
  if (game.state === State.PLAYING && !game.paused) game.pause();
  openSettings();
});

/* ---------------- Тусламжийн функцууд ---------------- */
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const groundY = () => CONFIG.WORLD_H - CONFIG.GROUND_H;

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h);
}

/* ---------------- Од (арын фон) ---------------- */
const stars = {
  list: [],
  regen() {
    this.list = Array.from({ length: 40 }, () => ({
      x: Math.random() * view.worldW,
      y: Math.random() * CONFIG.WORLD_H * 0.55,
      r: rand(0.6, 1.8),
      p: Math.random() * Math.PI * 2,
    }));
  },
};

/* ---------------- Poppy (гол дүр) ---------------- */
const poppy = {
  x: 0, y: 0, vy: 0, r: 16, flapAt: -1,
  squash: 0,       // флап хийхэд сунаж агших эффект
  blink: 0,
  reset() {
    this.x = Math.min(view.worldW * 0.3, 110);
    this.y = CONFIG.WORLD_H * 0.45;
    this.py = undefined;
    this.vy = 0;
    this.squash = 0;
  },
  flap() {
    this.vy = CONFIG.FLAP_VELOCITY;
    this.flapAt = game.time;
    this.squash = 1;
    particles.burst(this.x - 8, this.y + 10, 6);
    sound.flap();
    haptics.tap();
  },
  update(dt) {
    this.squash = Math.max(0, this.squash - dt * 5);
    this.blink -= dt;
    if (this.blink < -3.2) this.blink = 0.12;
  },
  // Далавчны өнцөг: дэвэх үед доош цохино, унах үед дээш өргөнө, цэсэнд сэвэлзэнэ
  wingAngle(t) {
    const since = t - this.flapAt;
    if (since < 0.28) return -1.4 + (since / 0.28) * 1.6;         // доош цохилт
    if (game.state === State.READY) return -0.7 + Math.sin(t * 14) * 0.6;
    if (this.vy > 120) return -1.2 + Math.sin(t * 22) * 0.12;     // унах: далавч дээш
    return 0.15 + Math.sin(t * 9) * 0.08;                         // эвхэж гулсах
  },
  draw(t) {
    const tilt = clamp(this.vy / 900, -0.45, 0.9);
    const sx = 1 + this.squash * 0.08;
    const sy = 1 - this.squash * 0.08;
    const O = "#3a2e45";
    const B = BIRDS[birdId];
    const wing = this.wingAngle(t);
    const R = this.r;

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(tilt);
    ctx.scale(sx, sy);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.strokeStyle = O;
    ctx.lineWidth = 2.2;

    // Толгойн туузны сул үзүүр (биеийн ард намирна)
    if (B.headband) {
      const f = Math.sin(t * 14) * 2;
      ctx.fillStyle = "#ffffff";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-6, -R + 3);
      ctx.lineTo(-22, -R - 2 + f); ctx.lineTo(-21, -R + 3 + f); ctx.lineTo(-7, -R + 6);
      ctx.moveTo(-6, -R + 5);
      ctx.lineTo(-19, -R + 9 - f); ctx.lineTo(-17, -R + 12 - f); ctx.lineTo(-6, -R + 8);
      ctx.fill(); ctx.stroke();
      ctx.lineWidth = 2.2;
    }

    // Богино сүүл
    ctx.fillStyle = B.tail;
    ctx.beginPath();
    ctx.moveTo(-R + 2, -1);
    ctx.lineTo(-R - 9, -5 + Math.sin(t * 6) * 1.2);
    ctx.lineTo(-R - 7, 3);
    ctx.lineTo(-R + 3, 5);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // Тэвэрхэн бөөрөнхий бие
    const g = ctx.createRadialGradient(3, -6, 3, 0, 2, R + 5);
    g.addColorStop(0, B.body[0]);
    g.addColorStop(0.65, B.body[1]);
    g.addColorStop(1, B.body[2]);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, R + 3, R + 0.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Самурай: хар орой, улаан нүүр (биеийн дүрс дотор хайчилна)
    if (B.cap || B.face) {
      ctx.save();
      ctx.clip();
      if (B.cap) {
        ctx.fillStyle = B.cap;
        ctx.beginPath();
        ctx.ellipse(-6, -R + 2, R + 4, 9, -0.25, 0, Math.PI * 2);
        ctx.fill();
      }
      if (B.face) {
        ctx.fillStyle = B.face;
        ctx.beginPath();
        ctx.ellipse(10, -0.5, 7.5, 7, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.beginPath();
    ctx.ellipse(0, 0, R + 3, R + 0.5, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Толгойн тууз: цагаан зурвас, голдоо улаан нар
    if (B.headband) {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(0, 0, R + 3, R + 0.5, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.moveTo(-R, -R + 2); ctx.lineTo(R + 4, -R + 7); ctx.lineTo(R + 4, -R + 13); ctx.lineTo(-R, -R + 8);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = O; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.fillStyle = "#d83a3a";
      ctx.beginPath();
      ctx.arc(4, -R + 7.6, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Хөл
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-3, R - 0.5); ctx.lineTo(-4.5, R + 3.5);
    ctx.moveTo(3, R - 0.5); ctx.lineTo(1.5, R + 3.5);
    ctx.stroke();

    // Далавч: мөрнөөс эргэнэ (эерэг өнцөг = дээш дэвсэх)
    ctx.save();
    ctx.translate(-3, 1);
    ctx.rotate(-wing);
    ctx.fillStyle = B.wing;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(2, -4);
    ctx.bezierCurveTo(-6, -9, -16, -6, -21, -1);   // дээд ирмэг
    ctx.lineTo(-16, 0.5);                           // өдний үзүүрүүд
    ctx.lineTo(-19.5, 4);
    ctx.lineTo(-14, 4.2);
    ctx.lineTo(-15.5, 7.5);
    ctx.quadraticCurveTo(-6, 8.5, 2, 4);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    if (B.wingTip) {
      ctx.save(); ctx.clip();
      ctx.fillStyle = B.wingTip;
      ctx.fillRect(-23, -10, 8, 20);
      ctx.restore();
    }
    ctx.strokeStyle = "rgba(58,46,69,0.35)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-3, 0); ctx.lineTo(-11, 1.5);
    ctx.moveTo(-3, 3); ctx.lineTo(-10, 5);
    ctx.stroke();
    ctx.restore();

    // Нүд
    const eyeH = this.blink > 0 ? 0.5 : 2.6;
    ctx.fillStyle = O;
    ctx.beginPath();
    ctx.ellipse(10, -3.5, 2.3, eyeH, 0, 0, Math.PI * 2);
    ctx.fill();
    if (this.blink <= 0) {
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(10.7, -4.4, 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
    // Шийдэмгий хөмсөг
    if (B.brow) {
      ctx.strokeStyle = O;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(6.5, -8); ctx.lineTo(13, -6);
      ctx.stroke();
    }
    // Хушуу
    ctx.fillStyle = B.beak;
    ctx.strokeStyle = O;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(R + 1.5, -3); ctx.lineTo(R + 6.5, -0.6); ctx.lineTo(R + 1.5, 1.4);
    ctx.closePath();
    ctx.fill();
    if (B.beak !== "#4a3a42") ctx.stroke();
    // Ягаан хацар
    if (B.cheek) {
      ctx.fillStyle = B.cheek;
      ctx.beginPath();
      ctx.ellipse(8.5, 2.5, 3.4, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  },
};

/* ---------------- Тоосонцор ---------------- */
const particles = {
  list: [],
  burst(x, y, n) {
    for (let i = 0; i < n; i++) {
      this.list.push({ x, y, vx: rand(-90, -20), vy: rand(-20, 80), life: rand(0.35, 0.6), max: 0.6 });
    }
  },
  update(dt) {
    for (const p of this.list) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
    }
    this.list = this.list.filter((p) => p.life > 0);
  },
  draw() {
    for (const p of this.list) {
      ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 3, 1.6, p.vx * 0.01, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  },
};

/* ---------------- Болор багана (саад) ---------------- */
const stalks = {
  list: [],
  distToNext: 0,
  reset() {
    this.list = [];
    this.distToNext = 60;
  },
  spawn(gap) {
    const margin = 70;
    const minTop = margin;
    const maxTop = groundY() - gap - margin;
    const top = rand(minTop, maxTop);
    this.list.push({ x: view.worldW + 10, top, gap, passed: false });
  },
  update(dt, speed, gap) {
    const dx = speed * dt;
    this.distToNext -= dx;
    if (this.distToNext <= 0) {
      this.spawn(gap);
      this.distToNext += CONFIG.SPACING;
    }
    for (const s of this.list) s.x -= dx;
    this.list = this.list.filter((s) => s.x + CONFIG.STALK_W > -20);
  },
  // Тойрог vs тэгш өнцөгт — нарийвчилсан мөргөлдөөн
  hits(cx, cy, r) {
    const W = CONFIG.STALK_W;
    for (const s of this.list) {
      if (circleRect(cx, cy, r, s.x, -100, W, s.top + 100)) return true;
      if (circleRect(cx, cy, r, s.x, s.top + s.gap, W, groundY() - (s.top + s.gap))) return true;
    }
    return false;
  },
  drawOne(x, y, w, h, capAtBottom, t, th) {
    const g = ctx.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, th.stalkDark);
    g.addColorStop(0.45, th.stalk);
    g.addColorStop(1, th.stalkDark);
    ctx.fillStyle = g;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 3;
    const tipY = capAtBottom ? y + h : y;
    const dir = capAtBottom ? 1 : -1;
    const cx = x + w / 2;

    if (th.obstacle === "torii") {
      // Улаан лакдсан багана: хар бүс, өргөн дам нуруу, дээрээ цас
      roundRect(x, y, w, h, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.22)";
      ctx.fillRect(x + 8, y + 4, 5, Math.max(0, h - 8));
      const beamH = 14, bandH = 9;
      const beamY = capAtBottom ? tipY - beamH : tipY;
      const bandY = capAtBottom ? beamY - bandH : beamY + beamH;
      ctx.fillStyle = "#2a2233";
      ctx.fillRect(x, bandY, w, bandH);
      ctx.strokeRect(x, bandY, w, bandH);
      ctx.fillStyle = "#3a3346";
      roundRect(x - 10, beamY, w + 20, beamH, 4);
      ctx.fill();
      ctx.stroke();
      // Цас (дам нурууны дээд гадаргуу дээр)
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      const sy0 = beamY + 1;
      ctx.moveTo(x - 12, sy0 + 2);
      for (let i = 0; i <= 6; i++) {
        const px = x - 12 + i * ((w + 24) / 6);
        ctx.quadraticCurveTo(px - (w + 24) / 12, sy0 - 7 - (i % 2) * 2, px, sy0 + (i % 2 ? 3 : 1));
      }
      ctx.lineTo(x + w + 12, sy0 + 4);
      ctx.lineTo(x - 12, sy0 + 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      return;
    }

    if (th.obstacle === "cliff") {
      // Элсэн чулуун хад: давхаргатай, үзүүртээ өвстэй
      roundRect(x, y, w, h, 8);
      ctx.fill();
      ctx.stroke();
      ctx.save();
      roundRect(x, y, w, h, 8);
      ctx.clip();
      ctx.strokeStyle = "rgba(90,35,15,0.35)";
      ctx.lineWidth = 2;
      for (let yy = Math.floor(y / 18) * 18; yy < y + h; yy += 18) {
        ctx.beginPath();
        ctx.moveTo(x, yy + Math.sin(yy * 0.3 + x * 0.05) * 3);
        ctx.lineTo(x + w, yy + 4 + Math.cos(yy * 0.2) * 3);
        ctx.stroke();
      }
      ctx.restore();
      // Өвсөн толгой
      ctx.fillStyle = th.stalkTip;
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 2.5;
      roundRect(x - 5, capAtBottom ? tipY - 12 : tipY - 2, w + 10, 14, 7);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const gx = x + 4 + i * ((w - 8) / 5);
        const base = capAtBottom ? tipY + 2 : tipY - 2;
        ctx.moveTo(gx - 3, base);
        ctx.lineTo(gx, base + dir * (7 + (i % 2) * 4));
        ctx.lineTo(gx + 3, base);
      }
      ctx.fill();
      return;
    }

    roundRect(x, y, w, h, 14);
    ctx.fill();
    ctx.stroke();

    // Гялбаа зураас
    ctx.fillStyle = "rgba(255,255,255,0.25)";
    ctx.fillRect(x + 10, y + 8, 6, Math.max(0, h - 16));

    // Үзүүрийн гэрэлтэх болор
    const pulse = 0.6 + Math.sin(t * 4 + x * 0.05) * 0.25;
    ctx.save();
    // Гэрэлтэлт: shadowBlur-ийн оронд хагас тунгалаг том дугуй (хамаагүй хурдан)
    ctx.globalAlpha *= 0.35 * pulse;
    ctx.fillStyle = th.stalkTip;
    ctx.beginPath();
    ctx.arc(cx, tipY + dir * 4, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.fillStyle = th.stalkTip;
    ctx.beginPath();
    ctx.moveTo(cx - 14, tipY);
    ctx.lineTo(cx, tipY + dir * 14);
    ctx.lineTo(cx + 14, tipY);
    ctx.lineTo(cx, tipY - dir * 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 2;
    ctx.stroke();
  },
  draw(t, th) {
    const W = CONFIG.STALK_W;
    for (const s of this.list) {
      this.drawOne(s.x, -20, W, s.top + 20, true, t, th);
      const by = s.top + s.gap;
      this.drawOne(s.x, by, W, groundY() - by + 20, false, t, th);
    }
  },
};

function circleRect(cx, cy, r, rx, ry, rw, rh) {
  const nx = clamp(cx, rx, rx + rw);
  const ny = clamp(cy, ry, ry + rh);
  const dx = cx - nx, dy = cy - ny;
  return dx * dx + dy * dy < r * r;
}

/* ---------------- Тоглоомын төлөв ---------------- */
const State = Object.freeze({ READY: "READY", PLAYING: "PLAYING", OVER: "OVER" });

const game = {
  state: State.READY,
  score: 0,
  best: storage.getBest(),
  newBest: false,
  time: 0,          // нийт хугацаа (анимейшнд)
  overAt: 0,        // game over болсон хугацаа
  scroll: 0,        // газрын гүйлгээ
  flash: 0,
  shake: 0,
  paused: false,
  run: null,        // server дээрх тоглолтын id (Promise)
  scorePop: 0,      // оноо нэмэгдэхэд тоо томрох эффект
  banner: null,     // { key, until }

  get speed() {
    return Math.min(CONFIG.SPEED_MAX, CONFIG.SPEED_START + this.score * 2.5);
  },
  get gap() {
    return Math.max(CONFIG.GAP_MIN, CONFIG.GAP_START - this.score * 1.2);
  },

  setState(s) {
    this.state = s;
    document.body.classList.toggle("ready", s === State.READY);
    document.body.classList.toggle("playing", s === State.PLAYING);
    document.body.classList.toggle("gameover", s === State.OVER);
  },

  reset() {
    hideOver();
    this.setState(State.READY);
    this.score = 0;
    this.paused = false;
    this.newBest = false;
    this.banner = null;
    theme.reset();
    poppy.reset();
    stalks.reset();
    particles.list = [];
  },

  input() {
    sound.unlock();
    switch (this.state) {
      case State.READY:
        this.setState(State.PLAYING);
        this.run = startRun();
        poppy.flap();
        break;
      case State.PLAYING:
        // Үргэлжлүүлэх товшилт мөн далавч дэвэнэ (эс бөгөөс шууд унаж ялагдана)
        if (this.paused) this.paused = false;
        poppy.flap();
        break;
      case State.OVER:
        if (this.time - this.overAt >= CONFIG.RESTART_DELAY) this.reset();
        break;
    }
  },

  die() {
    if (this.state !== State.PLAYING) return;
    this.setState(State.OVER);
    this.overAt = this.time;
    this.flash = 1;
    this.shake = 0.3;
    sound.hit();
    haptics.hit();
    if (this.score > this.best) {
      this.best = this.score;
      this.newBest = true;
      storage.setBest(this.best);
    }
    if (this.score > 0) submitScore(this.run, this.score);
    this.run = null;
    clearTimeout(overTimer);
    overTimer = setTimeout(showOver, 450);
  },

  pause() {
    if (this.state === State.PLAYING) this.paused = true;
  },

  update(dt) {
    this.time += dt;
    this.scorePop = Math.max(0, this.scorePop - dt * 5);
    if (this.paused) return;
    weather.update(dt, view.worldW, CONFIG.WORLD_H, groundY());
    this.flash = Math.max(0, this.flash - dt * 3);
    this.shake = Math.max(0, this.shake - dt);
    poppy.update(dt);
    particles.update(dt);
    theme.update(dt);

    if (this.state === State.READY) {
      poppy.y = CONFIG.WORLD_H * 0.45 + Math.sin(this.time * 3) * 8;
      this.scroll += CONFIG.SPEED_START * dt;
      return;
    }

    // Физик (PLAYING болон OVER үед Poppy унана)
    poppy.vy = Math.min(CONFIG.MAX_FALL, poppy.vy + CONFIG.GRAVITY * dt);
    poppy.y += poppy.vy * dt;

    const floor = groundY() - poppy.r;
    if (poppy.y >= floor) {
      poppy.y = floor;
      poppy.vy = 0;
      this.die();
    }
    if (poppy.y < poppy.r) {
      poppy.y = poppy.r;
      poppy.vy = Math.max(0, poppy.vy);
    }

    if (this.state !== State.PLAYING) return;

    const speed = this.speed;
    this.scroll += speed * dt;
    stalks.update(dt, speed, this.gap);

    // Хитбоксыг бага зэрэг өршөөнгүй болгоно
    if (stalks.hits(poppy.x, poppy.y, poppy.r - 3)) this.die();

    for (const s of stalks.list) {
      if (!s.passed && s.x + CONFIG.STALK_W < poppy.x - poppy.r) {
        s.passed = true;
        this.score++;
        this.scorePop = 1;
        sound.score();
        const phase = theme.setScore(this.score);
        if (phase) this.banner = { key: "phase_" + phase, until: this.time + 2.2 };
      }
    }
  },
};

/* ---------------- Зурах ---------------- */
function drawBackground(t, th) {
  const H = CONFIG.WORLD_H, W = view.worldW;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, th.skyTop);
  g.addColorStop(0.55, th.skyMid);
  g.addColorStop(0.85, th.skyLow);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Од
  if (th.stars > 0.01) {
    for (const s of stars.list) {
      ctx.globalAlpha = Math.min(1, th.stars * (0.4 + 0.6 * Math.abs(Math.sin(t * 1.5 + s.p))));
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r * (th.planets > 0.5 ? 1.3 : 1), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Нар (үдэш доошилно)
  if (th.sun > 0.01) {
    const sy = 105 + (1 - th.sun) * 260 + (th.sun < 1 ? 150 : 0) * (1 - th.sun);
    ctx.globalAlpha = Math.min(1, th.sun * 1.2);
    ctx.save();
    const glow = ctx.createRadialGradient(W * 0.22, sy, 24, W * 0.22, sy, 64);
    glow.addColorStop(0, "rgba(255,243,176,0.55)");
    glow.addColorStop(1, "rgba(255,243,176,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(W * 0.22 - 64, sy - 64, 128, 128);
    ctx.fillStyle = th.sun > 0.9 ? "#fff6b8" : "#ffd07a";
    ctx.beginPath();
    ctx.arc(W * 0.22, sy, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Үүл
  if (th.clouds > 0.01) {
    ctx.globalAlpha = th.clouds * 0.85;
    ctx.fillStyle = "#fff";
    const span = W + 160;
    for (let i = 0; i < 4; i++) {
      const x = ((i * 170 - game.scroll * 0.08) % span + span) % span - 80;
      const y = 110 + (i % 3) * 55;
      ctx.beginPath();
      ctx.ellipse(x, y, 34, 13, 0, 0, Math.PI * 2);
      ctx.ellipse(x + 22, y - 9, 22, 14, 0, 0, Math.PI * 2);
      ctx.ellipse(x - 20, y - 4, 18, 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Хавирган сар
  if (th.moon > 0.01) {
    ctx.globalAlpha = th.moon;
    ctx.save();
    ctx.beginPath();
    ctx.arc(W * 0.78, 115, 26, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = "#ffe9c7";
    ctx.fill();
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(W * 0.78 + 11, 107, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Гариг
  if (th.planets > 0.01) {
    ctx.globalAlpha = th.planets;
    const px = W * 0.72, py = 150 + Math.sin(t * 0.3) * 6;
    ctx.fillStyle = "#ff8fb1";
    ctx.beginPath();
    ctx.arc(px, py, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.25)";
    ctx.beginPath();
    ctx.arc(px - 10, py - 10, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ffd36e";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(px, py, 56, 13, -0.35, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#7ce0c3";
    ctx.beginPath();
    ctx.arc(W * 0.18, 300, 12, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  if (th.hills > 0.01) {
    ctx.globalAlpha = th.hills;
    if (th.japan) {
      drawFuji(game.scroll * 0.03, th.hillFar);
      drawHills(game.scroll * 0.2, groundY() - 30, 40, 180, th.hillFar);
      drawJapanScenery(game.scroll * 0.35, groundY() - 8, 26, 150, th);
    } else if (th.gers) {
      drawMountains(game.scroll * 0.08, th.hillFar);
      drawHills(game.scroll * 0.35, groundY() - 6, 30, 150, th.hillNear);
      drawGers(game.scroll * 0.35, groundY() - 6, 30, 150, th);
    } else {
      drawHills(game.scroll * 0.15, groundY() - 40, 70, 160, th.hillFar);
      drawHills(game.scroll * 0.35, groundY() - 10, 45, 110, th.hillNear);
    }
    ctx.globalAlpha = 1;
  }
}

function hillY(x, offset, baseY, amp, wave) {
  const u = (x + offset) / wave;
  return baseY - amp * (0.5 + 0.5 * Math.sin(u)) * (0.6 + 0.4 * Math.sin(u * 0.37));
}

// Цаст оргилтой уулс (алс)
function drawMountains(offset, color) {
  const W = view.worldW, base = groundY() - 20, step = 130;
  const start = Math.floor(offset / step) - 1;
  for (let k = start; k * step - offset < W + step; k++) {
    const x = k * step - offset;
    const h = 120 + ((k * 7919) % 5) * 22;
    const peak = base - h;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x - 110, base);
    ctx.lineTo(x, peak);
    ctx.lineTo(x + 110, base);
    ctx.closePath();
    ctx.fill();
    // цас
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.beginPath();
    ctx.moveTo(x - 30, peak + 33);
    ctx.lineTo(x, peak);
    ctx.lineTo(x + 30, peak + 33);
    ctx.lineTo(x + 14, peak + 26);
    ctx.lineTo(x, peak + 36);
    ctx.lineTo(x - 14, peak + 26);
    ctx.closePath();
    ctx.fill();
  }
}

// Фүжи уул: ганц том цаст оргил (маш удаан гүйнэ)
function drawFuji(offset, color) {
  const W = view.worldW, base = groundY() - 20, span = W + 500;
  const x = ((W * 0.62 - offset) % span + span) % span - 120;
  const peak = base - 230, topW = 34;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - 240, base);
  ctx.quadraticCurveTo(x - 90, peak + 60, x - topW, peak);
  ctx.lineTo(x + topW, peak);
  ctx.quadraticCurveTo(x + 90, peak + 60, x + 240, base);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.beginPath();
  ctx.moveTo(x - topW, peak);
  ctx.lineTo(x + topW, peak);
  ctx.lineTo(x + 72, peak + 62);
  ctx.lineTo(x + 46, peak + 52);
  ctx.lineTo(x + 28, peak + 74);
  ctx.lineTo(x + 6, peak + 56);
  ctx.lineTo(x - 16, peak + 78);
  ctx.lineTo(x - 36, peak + 54);
  ctx.lineTo(x - 72, peak + 62);
  ctx.closePath();
  ctx.fill();
}

// Цастай толгод дээрх сакура мод, пагода
function drawJapanScenery(offset, baseY, amp, wave, th) {
  drawHills(offset, baseY, amp, wave, th.hillNear);
  const W = view.worldW, step = 120;
  const start = Math.floor(offset / step) - 1;
  for (let k = start; k * step - offset < W + step; k++) {
    const x = k * step - offset + 40;
    const gy = hillY(x + offset, 0, baseY, amp, wave) + 6;
    const kind = ((k % 5) + 5) % 5;
    ctx.save();
    ctx.translate(x, gy);
    if (kind === 3) drawPagoda(th);
    else if (kind !== 1) drawSakura(k);
    ctx.restore();
  }
}

function drawSakura(k) {
  const s = 0.8 + (((k * 37) % 5) + 5) % 5 * 0.08;
  ctx.fillStyle = "#6b4a4a";
  ctx.fillRect(-3 * s, -26 * s, 6 * s, 26 * s);
  const blobs = [[0, -40, 18], [-14, -32, 13], [14, -32, 13], [-7, -50, 12], [9, -49, 12]];
  ctx.fillStyle = "#f6b6cc";
  ctx.beginPath();
  for (const [bx, by, r] of blobs) { ctx.moveTo((bx + r) * s, by * s); ctx.arc(bx * s, by * s, r * s, 0, Math.PI * 2); }
  ctx.fill();
  ctx.fillStyle = "#ffd6e3";
  ctx.beginPath();
  for (const [bx, by, r] of blobs) { ctx.moveTo((bx - 2 + r * 0.5) * s, (by - 4) * s); ctx.arc((bx - 2) * s, (by - 4) * s, r * 0.5 * s, 0, Math.PI * 2); }
  ctx.fill();
}

function drawPagoda(th) {
  const night = th.moon > 0.5;
  for (let i = 0; i < 3; i++) {
    const y = -16 - i * 18, w = 26 - i * 6;
    ctx.fillStyle = "#c9483a";
    ctx.fillRect(-w / 2 + 3, y, w - 6, 14);
    ctx.fillStyle = night ? "#ffd36e" : "#f3e3c3";
    ctx.fillRect(-3, y + 4, 6, 7);
    // цастай дээвэр
    ctx.fillStyle = "#3a3346";
    ctx.beginPath();
    ctx.moveTo(-w / 2 - 6, y + 2); ctx.lineTo(w / 2 + 6, y + 2); ctx.lineTo(w / 2 - 2, y - 5); ctx.lineTo(-w / 2 + 2, y - 5);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(-w / 2 + 1, y - 7, w - 2, 3);
  }
  ctx.fillStyle = "#3a3346";
  ctx.fillRect(-1, -78, 2, 12);
}

// Гэрүүд (ойрын толгод дээр)
function drawGers(offset, baseY, amp, wave, th) {
  const W = view.worldW, step = 260;
  const start = Math.floor(offset / step) - 1;
  const night = th.moon;
  for (let k = start; k * step - offset < W + step; k++) {
    if (k % 3 === 2) continue;
    const x = k * step - offset + 90;
    const gy = hillY(x + offset, 0, baseY, amp, wave) + 4;
    ctx.save();
    ctx.translate(x, gy);
    // хана
    ctx.fillStyle = "#f6f1e7";
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 2;
    roundRect(-22, -20, 44, 20, 3);
    ctx.fill();
    ctx.stroke();
    // дээвэр
    ctx.beginPath();
    ctx.moveTo(-25, -19);
    ctx.quadraticCurveTo(0, -42, 25, -19);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // тооно
    ctx.fillStyle = "#c0392b";
    ctx.fillRect(-4, -36, 8, 4);
    // хаалга
    ctx.fillStyle = night > 0.5 ? "#ffd36e" : "#e07a2b";
    ctx.fillRect(-5, -14, 10, 14);
    // хээтэй бүс
    ctx.fillStyle = "#2b6cb0";
    ctx.fillRect(-22, -21, 44, 3);
    ctx.restore();
  }
}

function drawHills(offset, baseY, amp, wave, color) {
  const W = view.worldW;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, groundY() + 1);
  for (let x = 0; x <= W + 10; x += 10) {
    const y = hillY(x, offset, baseY, amp, wave);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, groundY() + 1);
  ctx.closePath();
  ctx.fill();
}

function drawGround(th) {
  const W = view.worldW, gy = groundY();
  ctx.fillStyle = th.ground;
  ctx.fillRect(0, gy, W, CONFIG.GROUND_H);

  ctx.fillStyle = th.groundTop;
  ctx.fillRect(0, gy, W, 10);

  // Гүйлгэх хээ
  ctx.globalAlpha = 0.25;
  ctx.fillStyle = th.groundTop;
  const step = 28;
  const off = game.scroll % step;
  for (let x = -off; x < W; x += step) {
    ctx.beginPath();
    ctx.arc(x + 14, gy + 30, 4, 0, Math.PI * 2);
    ctx.arc(x, gy + 55, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.strokeStyle = PALETTE.outline;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, gy);
  ctx.lineTo(W, gy);
  ctx.stroke();
}

function text(str, x, y, size, align = "center") {
  ctx.font = `800 ${size}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(3, size / 7);
  ctx.strokeStyle = PALETTE.outline;
  ctx.strokeText(str, x, y);
  ctx.fillStyle = PALETTE.text;
  ctx.fillText(str, x, y);
}

function drawUI() {
  const W = view.worldW, H = CONFIG.WORLD_H, cx = W / 2;

  if (game.state === State.PLAYING) {
    text(String(game.score), cx, 80, Math.round(54 * (1 + game.scorePop * 0.25)));
    if (game.paused) {
      ctx.fillStyle = "rgba(10,6,28,0.45)";
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 0.6 + 0.4 * Math.sin(game.time * 4);
      text(i18n.t("tapToResume"), cx, H * 0.5, 22);
      ctx.globalAlpha = 1;
      return;
    }
    if (game.banner && game.time < game.banner.until) {
      const left = game.banner.until - game.time;
      ctx.globalAlpha = Math.min(1, left * 2, (2.2 - left) * 4);
      text(i18n.t(game.banner.key), cx, H * 0.2, 24);
      ctx.globalAlpha = 1;
    }
    return;
  }

  if (game.state === State.READY) {
    text("POPPY", cx, H * 0.24, 56);
    text(i18n.t("tagline"), cx, H * 0.24 + 46, 17);
    const a = 0.55 + 0.45 * Math.sin(game.time * 4);
    ctx.globalAlpha = a;
    text(i18n.t("tapToStart"), cx, H * 0.56, 20);
    ctx.globalAlpha = 1;
    if (game.best > 0) text(`${i18n.t("best")}: ${game.best}`, cx, H * 0.56 + 32, 16);
    return;
  }

  // OVER: DOM самбар (#over) харуулна
}

function render() {
  const s = view.scale * view.dpr;
  ctx.setTransform(s, 0, 0, s, 0, 0);

  if (game.shake > 0) {
    const m = game.shake * 14;
    ctx.translate(rand(-m, m), rand(-m, m));
  }

  const th = theme.current;
  // Сансарт цаг агаар байхгүй
  const wx = 1 - (th.planets || 0);
  drawBackground(game.time, th);
  weather.drawBack(ctx, wx);
  stalks.draw(game.time, th);
  drawGround(th);
  particles.draw();
  poppy.draw(game.time);
  weather.drawFront(ctx, wx);
  drawUI();

  if (game.flash > 0) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = `rgba(255,255,255,${game.flash * 0.6})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
}

/* ---------------- Үндсэн давталт (fixed timestep) ---------------- */
// Физик 120Hz-ээр алхдаг; зурахдаа өмнөх ба одоогийн төлвийн хооронд
// интерполяц хийснээр 60/90/120Hz аль ч дэлгэц дээр жигд хөдөлнө.
function snapshot() {
  poppy.py = poppy.y;
  game.pscroll = game.scroll;
  for (const s of stalks.list) s.px = s.x;
}

function renderInterpolated(a) {
  const lerp = (p, c) => (p === undefined ? c : p + (c - p) * a);
  const y = poppy.y, scroll = game.scroll;
  const xs = stalks.list.map((s) => s.x);
  poppy.y = lerp(poppy.py, y);
  game.scroll = lerp(game.pscroll, scroll);
  stalks.list.forEach((s) => { s.x = lerp(s.px, s.x); });
  render();
  poppy.y = y;
  game.scroll = scroll;
  stalks.list.forEach((s, i) => { s.x = xs[i]; });
}
let last = 0;
let acc = 0;
let bootEl = document.getElementById("boot");

function frame(now) {
  if (!last) last = now;
  // Таб нуугдаад буцаж ирэхэд том үсрэлт хийхгүй
  const elapsed = Math.min(0.1, (now - last) / 1000);
  last = now;
  acc += elapsed;
  while (acc >= CONFIG.FIXED_DT) {
    snapshot();
    game.update(CONFIG.FIXED_DT);
    acc -= CONFIG.FIXED_DT;
  }
  renderInterpolated(acc / CONFIG.FIXED_DT);
  if (bootEl) { const el = bootEl; bootEl = null; el.classList.add("out"); setTimeout(() => el.remove(), 400); }
  requestAnimationFrame(frame);
}

/* ---------------- Оролт ---------------- */
canvas.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  game.input();
});
window.addEventListener("keydown", (e) => {
  if (e.repeat || panelOpen()) return;
  if (e.code === "Space" || e.code === "ArrowUp" || e.code === "Enter") {
    e.preventDefault();
    game.input();
  } else if (e.code === "KeyM") {
    settings.toggle("sound");
  }
});
document.addEventListener("visibilitychange", () => {
  last = 0; acc = 0;
  if (document.hidden) game.pause();
});

// Android "Буцах" товч: тоглолтыг pause → самбар хаах → нүүр рүү → апп-аас гарах
const CapApp = window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins?.App : null;
CapApp?.addListener("backButton", () => {
  if (game.state === State.PLAYING && !game.paused) return game.pause();
  if (panelOpen()) return document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  if (game.state !== State.READY) return game.reset();
  CapApp.exitApp();
});

// Y тэнхлэг world unit-ээр тогтмол тул зөвхөн X байрлалыг шинэчилнэ
window.addEventListener("resize", () => {
  resize();
  poppy.x = Math.min(view.worldW * 0.3, 110);
});

/* ---------------- Эхлүүлэх ---------------- */
resize();
game.reset();
requestAnimationFrame(frame);

// OTA шинэчлэлт; native хэт хуучин бол Store-оос заавал шинэчлүүлнэ
initUpdater({
  onForceUpdate() {
    $("force-title").textContent = i18n.t("upd_title");
    $("force-text").textContent = i18n.t("upd_text");
    $("force-btn").textContent = i18n.t("upd_btn");
    $("force").hidden = false;
    game.pause();
  },
});
$("force").addEventListener("pointerdown", (e) => e.stopPropagation());
$("force-btn").addEventListener("click", () => {
  const B = window.Capacitor?.Plugins?.Browser;
  if (B) B.open({ url: STORE_URL }); else window.open(STORE_URL, "_blank", "noopener");
});

initAccount({
  getLocalBest: () => game.best,
  // Өөр төхөөрөмж дээр авсан шилдэг оноог локалд тусгана
  onRemoteBest: (best) => {
    if (best > game.best) { game.best = best; storage.setBest(best); }
  },
});

// Тест/дебагт зориулсан
window.__poppy = { game, poppy, stalks, theme, i18n, CONFIG, weather };

// PWA: зөвхөн http(s) дээр service worker бүртгэнэ
// Capacitor апп дотор файлууд аль хэдийн төхөөрөмж дээр байгаа тул SW хэрэггүй
const isNativeApp = !!window.Capacitor?.isNativePlatform?.();
if (!isNativeApp && "serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => { /* offline-гүйгээр ажиллана */ });
  });
}
