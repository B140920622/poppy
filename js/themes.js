// Оноо өсөх тусам ертөнц өдөр → үдэш → шөнө → сансар гэж аажмаар шилжинэ.
// Өнгө бүрийг хоёр үе шатны хооронд интерполяц хийнэ.

export const PHASES = [
  {
    id: "day", from: 0,
    skyTop: "#5ec8ff", skyMid: "#a6e4ff", skyLow: "#fff1c9",
    hillFar: "#8fd6a0", hillNear: "#5cb98a",
    ground: "#3f8f6e", groundTop: "#b8f07a",
    sun: 1, clouds: 1, moon: 0, stars: 0, planets: 0, hills: 1,
  },
  {
    id: "dusk", from: 10,
    skyTop: "#3b2a7a", skyMid: "#ff7e6b", skyLow: "#ffc27a",
    hillFar: "#7a4a8f", hillNear: "#4e2f72",
    ground: "#2c1d52", groundTop: "#ffb27a",
    sun: 0.8, clouds: 0.5, moon: 0, stars: 0.2, planets: 0, hills: 1,
  },
  {
    id: "night", from: 20,
    skyTop: "#2a1b5c", skyMid: "#6b3fa0", skyLow: "#ff9e7a",
    hillFar: "#4a2f86", hillNear: "#33206a",
    ground: "#1f1446", groundTop: "#7ce0c3",
    sun: 0, clouds: 0, moon: 1, stars: 1, planets: 0, hills: 1,
  },
  {
    id: "space", from: 35,
    skyTop: "#05030f", skyMid: "#120a33", skyLow: "#2b1660",
    hillFar: "#2b1660", hillNear: "#2b1660",
    ground: "#3a3550", groundTop: "#9d97c7",
    sun: 0, clouds: 0, moon: 0, stars: 1.4, planets: 1, hills: 0,
  },
];

const COLOR_KEYS = ["skyTop", "skyMid", "skyLow", "hillFar", "hillNear", "ground", "groundTop"];
const NUM_KEYS = ["sun", "clouds", "moon", "stars", "planets", "hills"];

const hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const RGB = PHASES.map((p) => Object.fromEntries(COLOR_KEYS.map((k) => [k, hexToRgb(p[k])])));

export function phaseIndexForScore(score) {
  let idx = 0;
  PHASES.forEach((p, i) => { if (score >= p.from) idx = i; });
  return idx;
}

// t: 0..PHASES.length-1 бутархай утга
export function themeAt(t) {
  const i = Math.max(0, Math.min(PHASES.length - 1, Math.floor(t)));
  const j = Math.min(PHASES.length - 1, i + 1);
  const f = Math.max(0, Math.min(1, t - i));
  const out = {};
  for (const k of COLOR_KEYS) {
    const a = RGB[i][k], b = RGB[j][k];
    out[k] = `rgb(${a.map((v, n) => Math.round(v + (b[n] - v) * f)).join(",")})`;
  }
  for (const k of NUM_KEYS) out[k] = PHASES[i][k] + (PHASES[j][k] - PHASES[i][k]) * f;
  return out;
}

// Үе шатыг аажим шилжүүлэх хянагч
export function createThemeController({ speed = 0.6 } = {}) {
  return {
    t: 0,
    target: 0,
    reset() { this.t = 0; this.target = 0; },
    // шинэ үе шатанд орсон бол түүний id-г буцаана
    setScore(score) {
      const idx = phaseIndexForScore(score);
      if (idx !== this.target) {
        this.target = idx;
        return PHASES[idx].id;
      }
      return null;
    },
    update(dt) {
      const d = this.target - this.t;
      if (Math.abs(d) < 1e-3) { this.t = this.target; return; }
      this.t += Math.sign(d) * Math.min(Math.abs(d), speed * dt);
    },
    get current() { return themeAt(this.t); },
  };
}
