// Энгийн i18n. Шинэ хэл нэмэхдээ STRINGS-д түлхүүр бүрийг орчуулж нэмнэ.

const STRINGS = {
  mn: {
    tagline: "Дэлбээгээ сэвэлзүүлээд нис!",
    tapToStart: "Товшоод нис",
    retry: "Дахин тоглох",
    tapToResume: "Үргэлжлүүлэх бол товш",
    worldPrev: "Өмнөх ертөнц",
    worldNext: "Дараагийн ертөнц",
    birdPrev: "Өмнөх шувуу",
    birdNext: "Дараагийн шувуу",
    bird_snow: "Цасны шувуу",
    bird_samurai: "Самурай шувуу",
    world_japan: "Япон: Фүжи уул",
    best: "Шилдэг",
    score: "Оноо",
    gameOver: "Пөк! Унав",
    newBest: "ШИНЭ!",
    phase_dusk: "Үдэш боллоо",
    phase_night: "Шөнө боллоо",
    phase_space: "Сансарт гарлаа!",
    muteLabel: "Дуу унтраах/асаах",
    langLabel: "Хэл солих",
    canvasLabel: "Poppy тоглоом",
    world_crystal: "Болор ертөнц",
    world_steppe: "Монгол тал нутаг",
    acc_signIn: "Нэвтрэх",
    acc_signInHint: "Нэвтэрвэл шилдэг оноо чинь хадгалагдаж, самбарт гарна. Нэвтрэхгүй бол оноо зөвхөн энэ утсан дээр хадгалагдана.",
    acc_google: "Google-ээр нэвтрэх",
    err_provider: "Google нэвтрэлт хараахан тохируулагдаагүй байна.",
    acc_back: "Буцах",
    acc_guest: "Зочноор тоглох",
    acc_pickName: "Тоглогчийн нэр",
    acc_pickNameHint: "Нэр давхардаж болно. Нэрний ард #-тэй 6 оронтой код автоматаар олгоно.",
    acc_name: "Нэр (3–16 үсэг, тоо, _)",
    acc_save: "Хадгалах",
    acc_you: "Таны тоглогчийн нэр",
    acc_shareHint: "Найздаа энэ бүтэн нэрийг өгвөл тантай андуурагдахгүй.",
    acc_best: "Шилдэг оноо",
    acc_rename: "Нэр солих",
    acc_renameWarn: "Нэр солиход шинэ код олгоно.",
    acc_signOut: "Гарах",
    acc_delete: "Бүртгэл устгах",
    acc_deleteConfirm: "Бүртгэл, оноо бүгд бүр мөсөн устна. Итгэлтэй байна уу?",
    acc_deleteYes: "Тийм, устга",
    acc_close: "Хаах",
    acc_copy: "Хуулах",
    acc_copied: "Хуулагдлаа",
    board_title: "Шилдэг тоглогчид",
    board_empty: "Одоохондоо оноо алга. Эхний хүн нь болоорой!",
    board_loading: "Ачаалж байна…",
    err_invalid_name: "Нэр 3–16 тэмдэгт, зөвхөн үсэг, тоо, _ байна.",
    err_name_full: "Энэ нэр дүүрсэн байна. Өөр нэр сонгоно уу.",
    err_rate: "Хэт олон оролдлого. Хэсэг хүлээгээд дахин оролдоно уу.",
    err_network: "Сүлжээний алдаа. Интернэтээ шалгана уу.",
    err_generic: "Алдаа гарлаа. Дахин оролдоно уу.",
  },
  en: {
    tagline: "Wiggle your petals and fly!",
    tapToStart: "Tap to fly",
    retry: "Play again",
    tapToResume: "Tap to resume",
    worldPrev: "Previous world",
    worldNext: "Next world",
    birdPrev: "Previous bird",
    birdNext: "Next bird",
    bird_snow: "Snow Bird",
    bird_samurai: "Samurai Bird",
    world_japan: "Japan: Mt. Fuji",
    best: "Best",
    score: "Score",
    gameOver: "Pop! You fell",
    newBest: "NEW!",
    phase_dusk: "Evening falls",
    phase_night: "Night time",
    phase_space: "Into space!",
    muteLabel: "Toggle sound",
    langLabel: "Change language",
    canvasLabel: "Poppy game",
    world_crystal: "Crystal Land",
    world_steppe: "Mongolian Steppe",
    acc_signIn: "Sign in",
    acc_signInHint: "Sign in to save your best score and join the leaderboard. Without signing in, scores stay on this device.",
    acc_google: "Sign in with Google",
    err_provider: "Google sign-in isn't set up yet.",
    acc_back: "Back",
    acc_guest: "Play as guest",
    acc_pickName: "Player name",
    acc_pickNameHint: "Names can repeat. A 6-digit #code is added after your name automatically.",
    acc_name: "Name (3–16 letters, digits, _)",
    acc_save: "Save",
    acc_you: "Your player name",
    acc_shareHint: "Share this full name so friends can find exactly you.",
    acc_best: "Best score",
    acc_rename: "Change name",
    acc_renameWarn: "Changing your name gives you a new code.",
    acc_signOut: "Sign out",
    acc_delete: "Delete account",
    acc_deleteConfirm: "Your account and scores will be deleted forever. Are you sure?",
    acc_deleteYes: "Yes, delete",
    acc_close: "Close",
    acc_copy: "Copy",
    acc_copied: "Copied",
    board_title: "Top players",
    board_empty: "No scores yet. Be the first!",
    board_loading: "Loading…",
    err_invalid_name: "Name must be 3–16 letters, digits or _.",
    err_name_full: "This name is full. Please pick another.",
    err_rate: "Too many attempts. Please wait a bit and try again.",
    err_network: "Network error. Check your connection.",
    err_generic: "Something went wrong. Please try again.",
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
