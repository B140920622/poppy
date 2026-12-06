// Хэрэглэгчийн тохиргоо (төхөөрөмж дээр хадгална)
const KEY = "poppy.settings";
const DEFAULTS = { sound: true, vibrate: true };
const listeners = new Set();

function load() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; }
  catch { return { ...DEFAULTS }; }
}

export const settings = {
  ...load(),
  set(key, value) {
    this[key] = value;
    try { localStorage.setItem(KEY, JSON.stringify({ sound: this.sound, vibrate: this.vibrate })); } catch { /* ignore */ }
    listeners.forEach((fn) => fn(key, value));
  },
  toggle(key) { this.set(key, !this[key]); },
  onChange(fn) { listeners.add(fn); },
};
