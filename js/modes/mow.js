// Mode: Babat Rumput — everyone rides a little lawn mower around the back
// garden. Driving over tall grass cuts it. Mow most of the lawn together.
import { mulberry32 } from '../levels.js';

export const CELL = 20; // grass cell size (sim units)
export const MOWER_R = 16;
const CUT_R = 22; // reach of the blades
const PAD = 40; // fence margin around the lawn
const MAX_SPEED = 150;
const TURN = 2.6; // radians per second at full stick
const TARGET = 0.9; // share of the lawn to mow

export function makeDef(n, seed) {
  const rng = mulberry32(seed * 101 + n * 31);
  const cols = Math.min(30 + (n - 1) * 4, 70);
  const rows = Math.min(20 + (n - 1) * 3, 50);
  const W = cols * CELL + PAD * 2, H = rows * CELL + PAD * 2;
  const obs = []; // {t:'tree'|'gnome'|'bed'|'pond', x, y, r} or rect {w,h}
  const patio = { x: W / 2 - 90, y: H - PAD - 70, w: 180, h: 70 }; // start area near the house
  const free = (x, y, r) => {
    if (x - r < PAD + 10 || x + r > W - PAD - 10 || y - r < PAD + 10 || y + r > H - PAD - 10) return false;
    if (x + r > patio.x - 40 && x - r < patio.x + patio.w + 40 && y + r > patio.y - 60) return false;
    return obs.every((o) => {
      const ox = o.w ? o.x + o.w / 2 : o.x, oy = o.h ? o.y + o.h / 2 : o.y;
      const orr = o.w ? Math.hypot(o.w, o.h) / 2 : o.r;
      return Math.hypot(ox - x, oy - y) > orr + r + 50;
    });
  };
  const place = (count, make) => {
    for (let k = 0, tries = 0; k < count && tries < 400; tries++) {
      const o = make(PAD + rng() * (W - PAD * 2), PAD + rng() * (H - PAD * 2));
      const cx = o.w ? o.x + o.w / 2 : o.x, cy = o.h ? o.y + o.h / 2 : o.y;
      const r = o.w ? Math.hypot(o.w, o.h) / 2 : o.r;
      if (free(cx, cy, r)) { obs.push(o); k++; }
    }
  };
  place(2 + Math.floor(n * 0.8), (x, y) => ({ t: 'tree', x: Math.round(x), y: Math.round(y), r: 22 + Math.round(rng() * 10) }));
  place(Math.floor(n / 2), (x, y) => ({ t: 'gnome', x: Math.round(x), y: Math.round(y), r: 12 }));
  if (n >= 2) place(Math.min(1 + Math.floor(n / 3), 5), (x, y) => ({ t: 'bed', x: Math.round(x), y: Math.round(y), w: 80 + Math.round(rng() * 60), h: 40 + Math.round(rng() * 30) }));
  if (n >= 4) place(1 + Math.floor((n - 4) / 4), (x, y) => ({ t: 'pond', x: Math.round(x), y: Math.round(y), r: 55 + Math.round(rng() * 25) }));

  // Grass: 0 cut, 1 tall, 2 extra thick (two passes), 9 = no grass (under things).
  const grass = new Array(cols * rows).fill(1);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = PAD + (c + 0.5) * CELL, y = PAD + (r + 0.5) * CELL;
      const blocked = obs.some((o) => (o.w
        ? x > o.x - 6 && x < o.x + o.w + 6 && y > o.y - 6 && y < o.y + o.h + 6
        : Math.hypot(x - o.x, y - o.y) < o.r + 6))
        || (x > patio.x && x < patio.x + patio.w && y > patio.y);
      if (blocked) grass[r * cols + c] = 9;
    }
  }
  // Thick patches from level 3.
  if (n >= 3) {
    const patches = 2 + Math.floor(n / 2);
    for (let p = 0; p < patches; p++) {
      const pc = Math.floor(rng() * cols), pr = Math.floor(rng() * rows), rad = 2 + Math.floor(rng() * 3);
      for (let r = pr - rad; r <= pr + rad; r++) for (let c = pc - rad; c <= pc + rad; c++) {
        if (r < 0 || c < 0 || r >= rows || c >= cols) continue;
        if (Math.hypot(r - pr, c - pc) <= rad && grass[r * cols + c] === 1) grass[r * cols + c] = 2;
      }
    }
  }

  return {
    mode: 'mow', n, seed, W, H, cols, rows, pad: PAD, obs, patio,
    grass: grass.join(''), regrow: n >= 5 ? Math.min(0.6 + (n - 5) * 0.25, 3) : 0, // cells per second
    time: 0, mowers: [],
  };
}

class MowWorld {
  constructor(def) {
    this.mode = 'mow';
    this.def = def;
    Object.assign(this, { n: def.n, W: def.W, H: def.H, cols: def.cols, rows: def.rows, pad: def.pad, obs: def.obs, patio: def.patio, regrow: def.regrow });
    this.time = def.time || 0;
    this.grass = Uint8Array.from(String(def.grass), (ch) => +ch);
    this.total = 0;
    for (const g of this.grass) if (g !== 9) this.total++;
    this.cut = 0;
    for (const g of this.grass) if (g === 0) this.cut++;
    this.rng = mulberry32(def.seed * 7 + 3);
    this.mowers = new Map();
    this.tools = new Map();
    this.events = [];
    this.changed = [];
    this.regrowAcc = 0;
    this.thickAt = new Map(); // thick cells: when their first pass happened
    for (const [pid, x, y, a] of def.mowers || []) this.join(pid, x, y, a);
  }

  join(pid, x, y, a) {
    if (!this.mowers.has(pid)) {
      const k = this.mowers.size;
      const px = x ?? this.patio.x + 30 + (k % 5) * 30;
      const py = y ?? this.patio.y - 30 - Math.floor(k / 5) * 34;
      this.mowers.set(pid, { pid, x: px, y: py, a: a ?? -Math.PI / 2, rx: px, ry: py, ra: a ?? -Math.PI / 2, v: 0, jx: 0, jy: 0, count: 0, acc: 0, cutting: 0 });
    }
    if (!this.tools.has(pid)) this.tools.set(pid, { pid, x: 0, y: 0, a: 0, kind: 'mow', down: false, seen: 1 });
  }

  leave(pid) { this.mowers.delete(pid); this.tools.delete(pid); }

  tool(pid) { this.join(pid); return this.tools.get(pid); }

  setInput(pid, inp) {
    this.join(pid);
    const m = this.mowers.get(pid);
    m.jx = Math.max(-1, Math.min(1, (+inp.jx || 0) / 100));
    m.jy = Math.max(-1, Math.min(1, (+inp.jy || 0) / 100));
  }

  cellAt(x, y) {
    const c = Math.floor((x - this.pad) / CELL), r = Math.floor((y - this.pad) / CELL);
    if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return -1;
    return r * this.cols + c;
  }

  collide(m) {
    const R = MOWER_R;
    m.x = Math.max(this.pad + R, Math.min(this.W - this.pad - R, m.x));
    m.y = Math.max(this.pad + R, Math.min(this.H - this.pad - R, m.y));
    for (const o of this.obs) {
      if (o.w) {
        const qx = Math.max(o.x, Math.min(o.x + o.w, m.x)), qy = Math.max(o.y, Math.min(o.y + o.h, m.y));
        const d = Math.hypot(m.x - qx, m.y - qy);
        if (d < R && d > 1e-6) { m.x = qx + (m.x - qx) / d * R; m.y = qy + (m.y - qy) / d * R; m.v *= 0.5; }
      } else {
        const d = Math.hypot(m.x - o.x, m.y - o.y), min = o.r + R;
        if (d < min && d > 1e-6) { m.x = o.x + (m.x - o.x) / d * min; m.y = o.y + (m.y - o.y) / d * min; m.v *= 0.5; }
      }
    }
  }

  step(dt) {
    this.time += dt;
    const ms = [...this.mowers.values()];
    for (const m of ms) {
      // Tank-style driving: stick up/down = gas/reverse, left/right = steer.
      const throttle = -m.jy;
      const want = throttle * MAX_SPEED * (m.cutting > 0 ? 0.85 : 1);
      m.v += (want - m.v) * Math.min(1, dt * 5);
      m.a += m.jx * TURN * dt * (m.v < -5 ? -1 : 1);
      m.x += Math.cos(m.a) * m.v * dt;
      m.y += Math.sin(m.a) * m.v * dt;
      this.collide(m);

      // Cut the grass under the blades (just in front of the seat).
      m.cutting = 0;
      const bx = m.x + Math.cos(m.a) * 8, by = m.y + Math.sin(m.a) * 8;
      const c0 = Math.floor((bx - CUT_R - this.pad) / CELL), c1 = Math.floor((bx + CUT_R - this.pad) / CELL);
      const r0 = Math.floor((by - CUT_R - this.pad) / CELL), r1 = Math.floor((by + CUT_R - this.pad) / CELL);
      if (Math.abs(m.v) > 8) {
        for (let r = Math.max(0, r0); r <= Math.min(this.rows - 1, r1); r++) {
          for (let c = Math.max(0, c0); c <= Math.min(this.cols - 1, c1); c++) {
            const i = r * this.cols + c;
            const g = this.grass[i];
            if (g === 0 || g === 9) continue;
            // Thick grass: the second pass only counts after a short moment.
            if (g === 1 && this.time - (this.thickAt.get(i) ?? -9) < 0.7) continue;
            const cx = this.pad + (c + 0.5) * CELL, cy = this.pad + (r + 0.5) * CELL;
            if (Math.hypot(cx - bx, cy - by) > CUT_R) continue;
            m.cutting++;
            // Thick grass needs a second pass; wait a moment between passes.
            if (g === 2) { this.grass[i] = 1; this.thickAt.set(i, this.time); this.changed.push(i); continue; }
            this.grass[i] = 0;
            this.cut++;
            this.changed.push(i);
            m.count++;
            m.acc++;
            if (m.acc >= 25) {
              m.acc -= 25;
              this.events.push({ k: 'point', by: m.pid, x: m.x, y: m.y, ring: '#9be29b', pts: 1, sfx: 'pop', text: '+1' });
            }
          }
        }
      }
      m.rx = m.x; m.ry = m.y; m.ra = m.a;
    }
    // Mowers bump each other gently.
    for (let i = 0; i < ms.length; i++) for (let j = i + 1; j < ms.length; j++) {
      const a = ms[i], b = ms[j];
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), min = MOWER_R * 2;
      if (d < min && d > 1e-6) { const p = (min - d) / 2; a.x -= dx / d * p; a.y -= dy / d * p; b.x += dx / d * p; b.y += dy / d * p; }
    }
    // Later levels: grass slowly grows back in random cut spots.
    if (this.regrow > 0 && !this.done) {
      this.regrowAcc += this.regrow * dt;
      while (this.regrowAcc >= 1) {
        this.regrowAcc -= 1;
        for (let k = 0; k < 12; k++) {
          const i = Math.floor(this.rng() * this.grass.length);
          if (this.grass[i] === 0) {
            const x = this.pad + (i % this.cols + 0.5) * CELL, y = this.pad + (Math.floor(i / this.cols) + 0.5) * CELL;
            if (ms.some((m) => Math.hypot(m.x - x, m.y - y) < 60)) continue;
            this.grass[i] = 1; this.cut--; this.changed.push(i);
            break;
          }
        }
      }
    }
  }

  get share() { return this.total ? this.cut / this.total : 1; }
  get done() { return this.share >= TARGET; }
  progress() { return { done: this.cut, total: this.total }; }
  applyEvent() {}

  describe() {
    return {
      ...this.def, time: this.time, grass: Array.from(this.grass).join(''),
      mowers: [...this.mowers.values()].map((m) => [m.pid, Math.round(m.x), Math.round(m.y), +m.a.toFixed(2)]),
    };
  }

  snapshot() {
    const mw = [];
    for (const m of this.mowers.values()) mw.push(m.pid, Math.round(m.x * 2), Math.round(m.y * 2), Math.round(m.a * 100), m.cutting ? 1 : 0, Math.round(m.v));
    // Cells that changed since the last snapshot: index * 4 + new value.
    const gc = this.changed.map((i) => i * 4 + this.grass[i]);
    this.changed.length = 0;
    return { mw, gc, cut: this.cut };
  }

  applySnapshot(msg) {
    if (Array.isArray(msg.gc)) {
      for (const v of msg.gc) {
        const i = Math.floor(v / 4), g = v % 4;
        if (i >= 0 && i < this.grass.length && this.grass[i] !== 9) this.grass[i] = g;
      }
    }
    if (typeof msg.cut === 'number') this.cut = msg.cut;
    if (Array.isArray(msg.mw)) {
      const seen = new Set();
      for (let i = 0; i + 5 < msg.mw.length; i += 6) {
        const pid = msg.mw[i];
        this.join(pid, msg.mw[i + 1] / 2, msg.mw[i + 2] / 2, msg.mw[i + 3] / 100);
        const m = this.mowers.get(pid);
        m.x = msg.mw[i + 1] / 2; m.y = msg.mw[i + 2] / 2; m.a = msg.mw[i + 3] / 100;
        m.cutting = msg.mw[i + 4]; m.v = msg.mw[i + 5];
        seen.add(pid);
      }
      for (const pid of [...this.mowers.keys()]) if (!seen.has(pid)) this.mowers.delete(pid);
    }
  }

  clientTick(dt) {
    const k = 1 - Math.exp(-dt * 14);
    for (const m of this.mowers.values()) {
      m.rx += (m.x - m.rx) * k; m.ry += (m.y - m.ry) * k;
      let da = m.a - m.ra;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      m.ra += da * k;
    }
  }
}

export default {
  id: 'mow',
  name: 'Babat Rumput',
  icon: '🌱',
  ui: { tools: false, rotate: false, view: true, stick: true },
  hint: 'Gerakkan analog: atas = maju, bawah = mundur, kiri/kanan = belok. Lewati rumput tinggi untuk memotongnya',
  hints: {
    mouse: 'WASD / panah atau geser analog di kiri bawah: atas = maju, kiri/kanan = belok · 🗺️ = lihat seluruh halaman',
    trackpad: 'WASD / panah atau geser analog di kiri bawah: atas = maju, kiri/kanan = belok · 🗺️ = lihat seluruh halaman',
    touch: 'Geser analog di kiri bawah: atas = maju, bawah = mundur, kiri/kanan = belok · 🗺️ = lihat seluruh halaman',
  },
  makeDef,
  create: (def) => new MowWorld(def),
  hud(w) {
    return { count: `🌱 ${Math.floor(w.share * 100)}% terpotong`, sub: `target ${Math.round(TARGET * 100)}%${w.regrow ? ' · rumput tumbuh lagi!' : ''}` };
  },
};
