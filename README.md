# Poppy

Дэлбээн титэмтэй ягаан Poppy-г товшилтоор нисгэж, гэрэлтэх болор багануудын завсраар гаргах энгийн мобайл тоглоом.

## Тоглох
- `index.html`-ийг браузерт нээнэ (build шаардлагагүй).
- **Товших / Space / ↑ / Enter** — нисэх
- **M** эсвэл 🔊 товч — дуу унтраах/асаах

## Техникийн онцлог
- Fixed-timestep (1/120 с) физик — 60Hz, 120Hz дэлгэц дээр хурд ижил.
- Логик өндөр 640 unit — бүх утсан дээр хүндрэл ижил.
- `devicePixelRatio`-д тааруулсан тод зураг.
- Game over-ийн дараа 0.6 с хүлээлт — санамсаргүй дахин эхлэхээс сэргийлнэ.
- `localStorage` алдаанаас хамгаалсан (private mode).
- Дуу нь WebAudio-гоор үүсдэг, гадны файлгүй.
- Оноо нэмэгдэхэд хурд аажим өсөж, завсар нарийсна.

## Ертөнцүүд
Оноогоор аажмаар шилжинэ (`js/themes.js`):
| Оноо | Ертөнц |
|---|---|
| 0+ | Өдөр — нар, үүл |
| 10+ | Үдэш |
| 20+ | Шөнө — сар, од |
| 35+ | Сансар — гариг |

Ертөнцүүд (🌏 товчоор солино): **Монгол тал нутаг** (цаст уул, гэр, элсэн чулуун хад) ба **Болор ертөнц**.

## Хэл
`js/i18n.js` — одоогоор `mn`, `en`. Төхөөрөмжийн хэлийг автоматаар таниад, зүүн дээд товчоор солино.

## PWA
`manifest.webmanifest` + `sw.js` (network-first кэш). Утсан дээрээ "Add to Home Screen" хийж суулгана.
Локалаар ажиллуулах: `python3 -m http.server` (ES module тул `file://`-ээр нээгдэхгүй).

## Бүртгэл ба `Нэр#код`
- Нэвтрэлт: Supabase Auth, **Google-ээр нэвтрэх**. Нэвтрэхгүйгээр зочноор тоглож болно (оноо зөвхөн утсан дээр хадгалагдана).
- Тоглогчийн нэр давхардаж болно; `lower(name) + tag` давхардахгүй (unique index). Код нь санамсаргүй 100000–999999, нэр солиход шинэчлэгдэнэ.
- Шилдэг оноо серверт хадгалагдаж, 🏆 самбарт шилдэг 50 харагдана.
- Бүртгэл устгах боломжтой (App Store / Play Store шаардлага).
- Схем: `supabase/migrations/`. Хүснэгтийг шууд өөрчлөх эрхгүй, зөвхөн `claim_name`, `submit_score`, `delete_account` функцээр.
- Supabase Dashboard → Auth → Providers → Google идэвхтэй, Google Cloud OAuth client-ийн redirect URI: `https://rdpzezgbroqaifhlfeog.supabase.co/auth/v1/callback`.

> Анхаар: оноог клиентээс илгээдэг тул хуурах боломжтой. Store-д гаргахаас өмнө серверт тоглолтын шалгалт нэмэх хэрэгтэй.

## Android (Capacitor)
Package: `mn.poppy.game`. Шаардлага: Node 20+, Android Studio.
```bash
git checkout claude/project-thread-zoqwpa
npm install
npm run android:sync   # вэб файлуудыг www/ руу хуулж, android/-д синк хийнэ
npm run android:open   # Android Studio нээгдэнэ → ▶ Run
```
- Вэб код өөрчлөгдөх бүрт `npm run android:sync` дахин ажиллуулна.
- Google нэвтрэлт: системийн хөтөч нээгдэж, `mn.poppy.game://auth-callback` deep link-ээр апп руу буцна (PKCE). Supabase → URL Configuration → Redirect URLs-д бүртгэсэн.
