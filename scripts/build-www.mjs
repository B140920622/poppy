// Вэб файлуудыг www/ руу хуулна (Capacitor-ын webDir).
import { cpSync, rmSync, mkdirSync } from "node:fs";

const OUT = "www";
const FILES = ["index.html", "privacy.html", "delete-account.html", "manifest.webmanifest", "sw.js", "js", "icons"];

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT);
for (const f of FILES) cpSync(f, `${OUT}/${f}`, { recursive: true });
console.log(`Copied ${FILES.length} entries to ${OUT}/`);
