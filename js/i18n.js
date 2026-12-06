// Энгийн i18n. Шинэ хэл нэмэхдээ STRINGS-д түлхүүр бүрийг орчуулж нэмнэ.

const STRINGS = {
  mn: {
    tagline: "Дэлбээгээ сэвэлзүүлээд нис!",
    tapToStart: "Товш эсвэл Space дар",
    best: "Шилдэг",
    score: "Оноо",
    gameOver: "Пөк! Унав",
    newBest: "ШИНЭ!",
    tapToRetry: "Дахин тоглох бол товш",
    phase_dusk: "Үдэш боллоо",
    phase_night: "Шөнө боллоо",
    phase_space: "Сансарт гарлаа!",
    muteLabel: "Дуу унтраах/асаах",
    langLabel: "Хэл солих",
    canvasLabel: "Poppy тоглоом",
  },
  en: {
    tagline: "Wiggle your petals and fly!",
    tapToStart: "Tap or press Space",
    best: "Best",
    score: "Score",
    gameOver: "Pop! You fell",
    newBest: "NEW!",
    tapToRetry: "Tap to play again",
    phase_dusk: "Evening falls",
    phase_night: "Night time",
    phase_space: "Into space!",
    muteLabel: "Toggle sound",
    langLabel: "Change language",
    canvasLabel: "Poppy game",
  },
};

export const LANGS = Object.keys(STRINGS);
const KEY = "poppy.lang";

function detect() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved && STRINGS[saved]) return saved;
  } catch { /* ignore */ }
  const nav = (navigator.language || "en").slice(0, 2).toLowerCase();
  return STRINGS[nav] ? nav : "en";
}

let lang = detect();
const listeners = new Set();

export const i18n = {
  get lang() { return lang; },
  t(key) {
    return STRINGS[lang][key] ?? STRINGS.en[key] ?? key;
  },
  set(next) {
    if (!STRINGS[next] || next === lang) return;
    lang = next;
    try { localStorage.setItem(KEY, next); } catch { /* ignore */ }
    document.documentElement.lang = next;
    listeners.forEach((fn) => fn(next));
  },
  next() {
    this.set(LANGS[(LANGS.indexOf(lang) + 1) % LANGS.length]);
  },
  onChange(fn) { listeners.add(fn); },
};

document.documentElement.lang = lang;
