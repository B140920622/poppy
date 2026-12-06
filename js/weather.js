// Санамсаргүй цаг агаар: цас, бороо, манан, шуурга.
// Зөвхөн дүрслэл: тоглолтын физик, саадад огт нөлөөлөхгүй.

const TYPES = {
  clear:    { weight: 34 },
  snow:     { weight: 20, n: 90 },
  rain:     { weight: 20, n: 110 },
  fog:      { weight: 12 },
  blizzard: { weight: 14, n: 170 },
};
const MAX = 170;
const FADE = 0.5;               // эрчим 1 сек орчимд шилжинэ
const HOLD = [16, 30];          // нэг цаг агаар үргэлжлэх хугацаа (сек)

const rnd = (a, b) => a + Math.random() * (b - a);

function pick(except) {
  const ids = Object.keys(TYPES).filter((k) => k !== except);
  let r = Math.random() * ids.reduce((s, k) => s + TYPES[k].weight, 0);
  for (const k of ids) { r -= TYPES[k].weight; if (r <= 0) return k; }
  return "clear";
}

export function createWeather() {
  const drops = Array.from({ length: MAX }, () => ({ x: 0, y: 0, v: 0, s: 0, p: 0 }));
  const w = {
    type: pick(),
    next: null,
    level: 0,                   // одоогийн цаг агаарын эрчим 0..1
    timer: rnd(...HOLD),
    fogX: 0,
    W: 360, H: 640, floor: 560,

    seed(W, H) {
      for (const d of drops) { d.x = rnd(0, W + 40); d.y = rnd(-20, H * 0.85); d.v = Math.random(); d.s = Math.random(); d.p = rnd(0, 6.28); }
    },

    update(dt, W, H, floor) {
      if (W !== this.W) this.seed(W, H);
      this.W = W; this.H = H; this.floor = floor;
      this.fogX += dt * 12;

      this.timer -= dt;
      if (this.timer <= 0 && !this.next) this.next = pick(this.type);
      if (this.next) {
        this.level = Math.max(0, this.level - dt * FADE);
        if (this.level === 0) { this.type = this.next; this.next = null; this.timer = rnd(...HOLD); }
      } else {
        this.level = Math.min(1, this.level + dt * FADE);
      }

      const t = this.type;
      if (t === "clear" || t === "fog") return;
      for (const d of drops) {
        if (t === "rain") { d.x += (-140) * dt; d.y += (520 + d.v * 160) * dt; }
        else if (t === "snow") { d.p += dt * 2; d.x += (-25 + Math.sin(d.p) * 18) * dt; d.y += (35 + d.v * 40) * dt; }
        else { d.x += (-230 - d.v * 120) * dt; d.y += (70 + d.v * 90) * dt; }      // шуурга
        // Доод хэсэгт хүрвэл дээрээс, зүүн ирмэгээс гарвал баруун ирмэгээс (дурын өндөрт) дахин гарна.
        // Эс тэгвээс шуурганы хурдан хэвтээ хөдөлгөөнөөс болж ширхэгүүд зөвхөн дээд хэсэгт бөөгнөрнө.
        if (d.y > floor) { d.x = rnd(0, W + 60); d.y = rnd(-40, -4); }
        else if (d.x < -20) { d.x = W + rnd(5, 60); d.y = rnd(-40, floor); }
      }
    },

    // Саадны ард: манан, тэнгэр бараантах
    drawBack(ctx, strength) {
      const k = this.level * strength;
      if (k < 0.01) return;
      const { W, H, floor } = this;
      if (this.type === "rain" || this.type === "blizzard") {
        ctx.fillStyle = this.type === "rain" ? `rgba(30,40,70,${0.22 * k})` : `rgba(220,228,240,${0.25 * k})`;
        ctx.fillRect(0, 0, W, H);
      }
      if (this.type === "fog" || this.type === "blizzard") {
        const a = (this.type === "fog" ? 0.5 : 0.3) * k;
        for (let i = 0; i < 4; i++) {
          const y = floor - 40 - i * 90;
          const x = (((i * 140 - this.fogX * (1 + i * 0.3)) % (W + 300)) + W + 300) % (W + 300) - 150;
          const g = ctx.createRadialGradient(x, y, 10, x, y, 170);
          g.addColorStop(0, `rgba(235,238,245,${a})`);
          g.addColorStop(1, "rgba(235,238,245,0)");
          ctx.fillStyle = g;
          ctx.fillRect(x - 170, y - 170, 340, 340);
        }
        ctx.fillStyle = `rgba(230,234,242,${a * 0.35})`;
        ctx.fillRect(0, 0, W, H);
      }
    },

    // Дүрийн өмнө: цас, бороо (сийрэг, саадыг халхлахгүй)
    drawFront(ctx, strength) {
      const k = this.level * strength;
      const t = this.type;
      if (k < 0.01 || t === "clear" || t === "fog") return;
      const n = Math.round(TYPES[t].n * k);
      if (t === "rain") {
        ctx.strokeStyle = "rgba(205,222,255,0.55)";
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const d = drops[i], len = 10 + d.s * 8;
          ctx.moveTo(d.x, d.y);
          ctx.lineTo(d.x + len * 0.26, d.y - len);
        }
        ctx.stroke();
      } else {
        ctx.fillStyle = "rgba(255,255,255,0.9)";
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const d = drops[i], r = (t === "snow" ? 1.4 : 1) + d.s * 1.4;
          ctx.moveTo(d.x + r, d.y);
          ctx.arc(d.x, d.y, r, 0, Math.PI * 2);
        }
        ctx.fill();
      }
    },
  };
  w.seed(360, 640);
  return w;
}
