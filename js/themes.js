// Ертөнцүүд. Ертөнц бүр өөрийн өнгө, чимэглэл, саадын хэв маягтай.
// Оноо өсөх тусам өдөр → үдэш → шөнө → сансар гэж аажмаар шилжинэ.

const SPACE = {
  id: "space", from: 35,
  skyTop: "#05030f", skyMid: "#120a33", skyLow: "#2b1660",
  hillFar: "#2b1660", hillNear: "#2b1660",
  ground: "#3a3550", groundTop: "#9d97c7",
  sun: 0, clouds: 0, moon: 0, stars: 1.4, planets: 1, hills: 0,
};

export const WORLDS = {
  // Анхны ертөнц: болор баганууд
  crystal: {
    obstacle: "crystal",
    stalk: "#3fd0b0", stalkDark: "#1f8f84", stalkTip: "#c9fff0",
    phases: [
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
      SPACE,
    ],
  },

  // Монгол тал нутаг: мөнх хөх тэнгэр, цаст уул, гэр, элсэн чулуун хад
  steppe: {
    obstacle: "cliff",
    stalk: "#e0905f", stalkDark: "#a8532f", stalkTip: "#8fd14f",
    gers: true,
    phases: [
      {
        id: "day", from: 0,
        skyTop: "#1f7cf0", skyMid: "#6fb8ff", skyLow: "#e6f5ff",
        hillFar: "#7d95b8", hillNear: "#86c35a",
        ground: "#9a7446", groundTop: "#8fd14f",
        sun: 1, clouds: 0.8, moon: 0, stars: 0, planets: 0, hills: 1,
      },
      {
        id: "dusk", from: 10,
        skyTop: "#30418c", skyMid: "#f08a4b", skyLow: "#ffd28a",
        hillFar: "#6a5a8a", hillNear: "#a3833f",
        ground: "#6e4b2a", groundTop: "#d8b25a",
        sun: 0.8, clouds: 0.4, moon: 0, stars: 0.2, planets: 0, hills: 1,
      },
      {
        id: "night", from: 20,
        skyTop: "#0b1a45", skyMid: "#1d3a7a", skyLow: "#4a5fa3",
        hillFar: "#24346a", hillNear: "#1f3d3a",
        ground: "#2a2a3a", groundTop: "#4f7a5a",
        sun: 0, clouds: 0, moon: 1, stars: 1.2, planets: 0, hills: 1,
      },
      SPACE,
    ],
  },
  // Япон: Фүжи уул, сакура, пагода, цастай улаан багана
  japan: {
    obstacle: "torii",
    stalk: "#e5462f", stalkDark: "#a8291c", stalkTip: "#ffffff",
    japan: true,
    phases: [
      {
        id: "day", from: 0,
        skyTop: "#3a8ff0", skyMid: "#8cc8ff", skyLow: "#eaf4ff",
        hillFar: "#7f98d0", hillNear: "#eef2fa",
        ground: "#4a4f63", groundTop: "#f4f7ff",
        sun: 1, clouds: 0.8, moon: 0, stars: 0, planets: 0, hills: 1,
      },
      {
        id: "dusk", from: 10,
        skyTop: "#3b3a8a", skyMid: "#f29a8a", skyLow: "#ffd3b8",
        hillFar: "#7d6aa0", hillNear: "#ecdbe8",
        ground: "#3a3550", groundTop: "#f2e6ef",
        sun: 0.8, clouds: 0.4, moon: 0, stars: 0.2, planets: 0, hills: 1,
      },
      {
        id: "night", from: 20,
        skyTop: "#0c1640", skyMid: "#23306e", skyLow: "#50609e",
        hillFar: "#2f3b78", hillNear: "#c3cbe4",
        ground: "#252a40", groundTop: "#dfe6f7",
        sun: 0, clouds: 0, moon: 1, stars: 1.2, planets: 0, hills: 1,
      },
      SPACE,
    ],
  },
};

export const WORLD_IDS = Object.keys(WORLDS);

const COLOR_KEYS = ["skyTop", "skyMid", "skyLow", "hillFar", "hillNear", "ground", "groundTop"];
const NUM_KEYS = ["sun", "clouds", "moon", "stars", "planets", "hills"];

const hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const RGB_CACHE = new Map();
const rgbOf = (phase) => {
  if (!RGB_CACHE.has(phase)) {
    RGB_CACHE.set(phase, Object.fromEntries(COLOR_KEYS.map((k) => [k, hexToRgb(phase[k])])));
  }
  return RGB_CACHE.get(phase);
};

export function phaseIndexForScore(phases, score) {
  let idx = 0;
  phases.forEach((p, i) => { if (score >= p.from) idx = i; });
  return idx;
}

// t: 0..phases.length-1 бутархай утга
export function themeAt(world, t) {
  const { phases } = world;
  const i = Math.max(0, Math.min(phases.length - 1, Math.floor(t)));
  const j = Math.min(phases.length - 1, i + 1);
  const f = Math.max(0, Math.min(1, t - i));
  const A = rgbOf(phases[i]), B = rgbOf(phases[j]);
  const out = {
    obstacle: world.obstacle,
    stalk: world.stalk, stalkDark: world.stalkDark, stalkTip: world.stalkTip,
    gers: !!world.gers,
    japan: !!world.japan,
  };
  for (const k of COLOR_KEYS) {
    out[k] = `rgb(${A[k].map((v, n) => Math.round(v + (B[k][n] - v) * f)).join(",")})`;
  }
  for (const k of NUM_KEYS) out[k] = phases[i][k] + (phases[j][k] - phases[i][k]) * f;
  return out;
}

// Үе шатыг аажим шилжүүлэх хянагч
export function createThemeController({ speed = 0.6, world = "crystal" } = {}) {
  return {
    world: WORLDS[world] ? world : "crystal",
    t: 0,
    target: 0,
    reset() { this.t = 0; this.target = 0; },
    setWorld(id) { if (WORLDS[id]) { this.world = id; this.reset(); } },
    // шинэ үе шатанд орсон бол түүний id-г буцаана
    setScore(score) {
      const phases = WORLDS[this.world].phases;
      const idx = phaseIndexForScore(phases, score);
      if (idx !== this.target) {
        this.target = idx;
        return phases[idx].id;
      }
      return null;
    },
    update(dt) {
      const d = this.target - this.t;
      if (Math.abs(d) < 1e-3) { this.t = this.target; return; }
      this.t += Math.sign(d) * Math.min(Math.abs(d), speed * dt);
    },
    get current() { return themeAt(WORLDS[this.world], this.t); },
  };
}
