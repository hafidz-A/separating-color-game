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
export const COW_TIME = 20; // seconds a helper cow stays
const COW_R = 14;
const COW_SPEED = 85; // tuned so a cow cuts about half as fast as a mower
const BOOST_TIME = 5; // seconds of extra speed from a ⚡ pickup
const BOOST_MUL = 1.7;
const ITEM_MAX = 3;
const GNOME_SPEED = 42; // a gnome's stroll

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
  place(1 + Math.floor(n / 2), (x, y) => ({ t: 'gnome', x: Math.round(x), y: Math.round(y), r: 12, gift: 1 }));
  if (n >= 2) place(Math.min(1 + Math.floor(n / 3), 5), (x, y) => ({ t: 'bed', x: Math.round(x), y: Math.round(y), w: 80 + Math.round(rng() * 60), h: 40 + Math.round(rng() * 30) }));
  if (n >= 4) place(1 + Math.floor((n - 4) / 4), (x, y) => ({ t: 'pond', x: Math.round(x), y: Math.round(y), r: 55 + Math.round(rng() * 25) }));

  // Grass: 0 cut, 1 tall, 2 extra thick (two passes), 9 = no grass (under things).
  const grass = new Array(cols * rows).fill(1);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = PAD + (c + 0.5) * CELL, y = PAD + (r + 0.5) * CELL;
      const blocked = obs.some((o) => o.t !== 'gnome' && (o.w // gnomes walk about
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
    grass: grass.join(''), regrow: 0, // cut grass stays cut
    time: 0, mowers: [],
  };
}

class MowWorld {
  constructor(def) {
    this.mode = 'mow';
    this.def = def;
    Object.assign(this, { n: def.n, W: def.W, H: def.H, cols: def.cols, rows: def.rows, pad: def.pad, obs: def.obs.map((o) => ({ ...o })), patio: def.patio, regrow: def.regrow });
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
    this.cows = new Map();
    this.cowId = 1;
    this.boosts = new Map(); // ⚡ pickups lying on the lawn
    this.boostId = 1;
    this.boostT = 3;
    // Gnomes that still hold a cow for whoever bumps into them.
    this.gifts = new Set(def.obs.map((o, i) => (o.t === 'gnome' && o.gift ? i : -1)).filter((i) => i >= 0));
    this.gnomes = new Map(); // index in obs -> the walking gnome
    this.obs.forEach((o, i) => {
      if (o.t === 'gnome') this.gnomes.set(i, { i, x: o.x, y: o.y, a: Math.PI / 2, rx: o.x, ry: o.y, ra: Math.PI / 2, v: 0, walk: 0, tx: null, ty: null, wait: 0.5 + (i % 4) * 0.6, giveUp: 0 });
    });
    for (const [pid, x, y, a] of def.mowers || []) this.join(pid, x, y, a);
  }

  join(pid, x, y, a) {
    if (!this.mowers.has(pid)) {
      const k = this.mowers.size;
      const px = x ?? this.patio.x + 30 + (k % 5) * 30;
      const py = y ?? this.patio.y - 30 - Math.floor(k / 5) * 34;
      this.mowers.set(pid, { pid, x: px, y: py, a: a ?? -Math.PI / 2, rx: px, ry: py, ra: a ?? -Math.PI / 2, v: 0, jx: 0, jy: 0, count: 0, acc: 0, cutting: 0, inv: [], boost: 0 });
    }
    if (!this.tools.has(pid)) this.tools.set(pid, { pid, x: 0, y: 0, a: 0, kind: 'mow', down: false, seen: 1 });
  }

  leave(pid) { this.mowers.delete(pid); this.tools.delete(pid); }

  tool(pid) { this.join(pid); return this.tools.get(pid); }

  // Let a helper cow out of the bag: it grazes the nearest tall grass for a while.
  use(pid, slot) {
    const m = this.mowers.get(pid);
    if (!m || !(slot >= 0 && slot < m.inv.length)) return;
    m.inv.splice(slot, 1);
    const id = this.cowId++;
    const x = m.x - Math.cos(m.a) * 30, y = m.y - Math.sin(m.a) * 30;
    this.cows.set(id, { id, owner: pid, x, y, a: m.a, rx: x, ry: y, ra: m.a, until: this.time + COW_TIME, tx: null, ty: null, eating: 0 });
    this.events.push({ k: 'cow', by: pid, x, y });
  }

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

  collide(m, R = MOWER_R) {
    m.x = Math.max(this.pad + R, Math.min(this.W - this.pad - R, m.x));
    m.y = Math.max(this.pad + R, Math.min(this.H - this.pad - R, m.y));
    for (const o of this.obs) {
      if (o.t === 'gnome') continue; // they get nudged aside instead, see stepGnomes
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

  // Bumping a gnome that still has its gift gives that player a cow.
  checkGifts(m) {
    for (const i of this.gifts) {
      const o = this.obs[i];
      if (Math.hypot(m.x - o.x, m.y - o.y) > o.r + MOWER_R + 6) continue;
      if (m.inv.length >= ITEM_MAX) continue;
      this.gifts.delete(i);
      m.inv.push('cow');
      this.events.push({ k: 'drop', by: m.pid, w: 'cow', x: o.x, y: o.y });
    }
  }

  // Gnomes stroll from spot to spot, stop to look around, and hop out of a
  // mower's way (after handing over their gift they dodge early).
  stepGnomes(dt, ms) {
    for (const g of this.gnomes.values()) {
      let near = null, nd = Infinity;
      for (const m of ms) { const d = Math.hypot(m.x - g.x, m.y - g.y); if (d < nd) { nd = d; near = m; } }
      const dodge = near && !this.gifts.has(g.i) && nd < 62 && Math.abs(near.v) > 20;
      if (dodge) {
        const side = Math.cos(near.a) * (g.y - near.y) - Math.sin(near.a) * (g.x - near.x) >= 0 ? 1 : -1;
        const a = near.a + side * Math.PI / 2;
        g.tx = g.x + Math.cos(a) * 70; g.ty = g.y + Math.sin(a) * 70;
        g.wait = 0; g.giveUp = 1;
      } else if (g.wait > 0) {
        g.wait -= dt;
      } else if (g.tx == null) {
        for (let k = 0; k < 20 && g.tx == null; k++) {
          const a = this.rng() * Math.PI * 2, d = 90 + this.rng() * 220;
          const x = g.x + Math.cos(a) * d, y = g.y + Math.sin(a) * d;
          const c = this.cellAt(x, y);
          if (c >= 0 && this.grass[c] !== 9) { g.tx = x; g.ty = y; g.giveUp = d / GNOME_SPEED + 1.5; }
        }
        if (g.tx == null) g.wait = 0.5;
      }
      g.walk = 0;
      if (g.tx != null && g.wait <= 0) {
        g.giveUp -= dt;
        const want = Math.atan2(g.ty - g.y, g.tx - g.x);
        const da = Math.atan2(Math.sin(want - g.a), Math.cos(want - g.a));
        const turn = (dodge ? 14 : 4.5) * dt;
        g.a += Math.max(-turn, Math.min(turn, da));
        const sp = GNOME_SPEED * (dodge ? 2.4 : 1) * (Math.abs(da) > 1 ? 0.25 : 1);
        g.x += Math.cos(g.a) * sp * dt;
        g.y += Math.sin(g.a) * sp * dt;
        g.walk = dodge ? 2 : 1;
        if (Math.hypot(g.tx - g.x, g.ty - g.y) < 8 || g.giveUp <= 0) {
          g.tx = g.ty = null;
          g.wait = this.rng() < 0.45 ? 0.8 + this.rng() * 1.8 : 0;
        }
      }
      const o = this.obs[g.i];
      for (const m of ms) {
        const dx = g.x - m.x, dy = g.y - m.y, d = Math.hypot(dx, dy), min = o.r + MOWER_R;
        if (d < min && d > 1e-6) { g.x += dx / d * (min - d); g.y += dy / d * (min - d); }
      }
      this.collide(g, 10);
      o.x = g.rx = g.x; o.y = g.ry = g.y; g.ra = g.a;
    }
  }

  // Cut grass within `rad` of (bx, by), credited to `pid`. Returns cells touched.
  cutAt(bx, by, rad, pid) {
    let touched = 0;
    const c0 = Math.floor((bx - rad - this.pad) / CELL), c1 = Math.floor((bx + rad - this.pad) / CELL);
    const r0 = Math.floor((by - rad - this.pad) / CELL), r1 = Math.floor((by + rad - this.pad) / CELL);
    const m = this.mowers.get(pid);
    for (let r = Math.max(0, r0); r <= Math.min(this.rows - 1, r1); r++) {
      for (let c = Math.max(0, c0); c <= Math.min(this.cols - 1, c1); c++) {
        const i = r * this.cols + c;
        const g = this.grass[i];
        if (g === 0 || g === 9) continue;
        // Thick grass: the second pass only counts after a short moment.
        if (g === 1 && this.time - (this.thickAt.get(i) ?? -9) < 0.7) continue;
        const cx = this.pad + (c + 0.5) * CELL, cy = this.pad + (r + 0.5) * CELL;
        if (Math.hypot(cx - bx, cy - by) > rad) continue;
        touched++;
        if (g === 2) { this.grass[i] = 1; this.thickAt.set(i, this.time); this.changed.push(i); continue; }
        this.grass[i] = 0;
        this.cut++;
        this.changed.push(i);
        if (m) {
          m.count++;
          m.acc++;
          if (m.acc >= 25) {
            m.acc -= 25;
            this.events.push({ k: 'point', by: pid, x: bx, y: by, ring: '#9be29b', pts: 1, sfx: 'pop', text: '+1' });
          }
        }
      }
    }
    return touched;
  }

  // Nearest tall grass to (x, y), sampled (good enough for a cow).
  findGrass(x, y) {
    let best = -1, bd = Infinity;
    const near = Math.floor(260 / CELL);
    const cc = Math.floor((x - this.pad) / CELL), cr = Math.floor((y - this.pad) / CELL);
    for (let k = 0; k < 70; k++) {
      const wide = k >= 50;
      const c = wide ? Math.floor(this.rng() * this.cols) : cc + Math.floor((this.rng() - 0.5) * 2 * near);
      const r = wide ? Math.floor(this.rng() * this.rows) : cr + Math.floor((this.rng() - 0.5) * 2 * near);
      if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) continue;
      const g = this.grass[r * this.cols + c];
      if (g !== 1 && g !== 2) continue;
      const px = this.pad + (c + 0.5) * CELL, py = this.pad + (r + 0.5) * CELL;
      const d = Math.hypot(px - x, py - y);
      if (d < bd) { bd = d; best = r * this.cols + c; }
    }
    if (best < 0) return null;
    return [this.pad + (best % this.cols + 0.5) * CELL, this.pad + (Math.floor(best / this.cols) + 0.5) * CELL];
  }

  step(dt) {
    this.time += dt;
    const ms = [...this.mowers.values()];
    for (const m of ms) {
      // Tank-style driving: stick up/down = gas/reverse, left/right = steer.
      const throttle = -m.jy;
      const boosted = m.boost > this.time;
      const want = throttle * MAX_SPEED * (boosted ? BOOST_MUL : 1) * (m.cutting > 0 ? 0.85 : 1);
      m.v += (want - m.v) * Math.min(1, dt * 5);
      m.a += m.jx * TURN * dt * (m.v < -5 ? -1 : 1);
      m.x += Math.cos(m.a) * m.v * dt;
      m.y += Math.sin(m.a) * m.v * dt;
      this.collide(m);

      // Cut the grass under the blades (just in front of the seat).
      m.cutting = 0;
      if (Math.abs(m.v) > 8) m.cutting = this.cutAt(m.x + Math.cos(m.a) * 8, m.y + Math.sin(m.a) * 8, CUT_R, m.pid);
      this.checkGifts(m);
      for (const b of this.boosts.values()) {
        if (Math.hypot(b.x - m.x, b.y - m.y) < 28) {
          this.boosts.delete(b.id);
          m.boost = this.time + BOOST_TIME;
          this.events.push({ k: 'boost', by: m.pid, x: b.x, y: b.y });
        }
      }
      m.rx = m.x; m.ry = m.y; m.ra = m.a;
    }
    // ⚡ pickups appear in random open spots (up to two at a time).
    this.boostT -= dt;
    if (this.boostT <= 0) {
      this.boostT = 6 + this.rng() * 5;
      if (this.boosts.size < 2) {
        for (let k = 0; k < 30; k++) {
          const i = Math.floor(this.rng() * this.grass.length);
          if (this.grass[i] === 9) continue;
          const x = this.pad + (i % this.cols + 0.5) * CELL, y = this.pad + (Math.floor(i / this.cols) + 0.5) * CELL;
          if (ms.some((m) => Math.hypot(m.x - x, m.y - y) < 120)) continue;
          this.boosts.set(this.boostId, { id: this.boostId, x, y });
          this.boostId++;
          break;
        }
      }
    }

    // Helper cows: walk to the nearest tall grass and eat it.
    for (const cow of [...this.cows.values()]) {
      if (this.time >= cow.until) { this.cows.delete(cow.id); this.events.push({ k: 'cowbye', by: cow.owner, x: cow.x, y: cow.y }); continue; }
      const cell = cow.tx != null ? this.cellAt(cow.tx, cow.ty) : -1;
      if (cow.tx == null || cell < 0 || this.grass[cell] === 0 || Math.hypot(cow.tx - cow.x, cow.ty - cow.y) < 8) {
        const t = this.findGrass(cow.x, cow.y);
        if (t) { cow.tx = t[0]; cow.ty = t[1]; } else { cow.tx = null; }
      }
      if (cow.tx != null) {
        const want = Math.atan2(cow.ty - cow.y, cow.tx - cow.x);
        let da = want - cow.a;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        cow.a += Math.max(-3 * dt, Math.min(3 * dt, da));
        const sp = Math.abs(da) > 1.2 ? COW_SPEED * 0.3 : COW_SPEED;
        cow.x += Math.cos(cow.a) * sp * dt;
        cow.y += Math.sin(cow.a) * sp * dt;
        cow.v = sp;
        this.collide(cow, COW_R);
      }
      cow.eating = this.cutAt(cow.x + Math.cos(cow.a) * 14, cow.y + Math.sin(cow.a) * 14, 19, cow.owner);
      cow.rx = cow.x; cow.ry = cow.y; cow.ra = cow.a;
    }

    this.stepGnomes(dt, ms);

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
      obs: this.obs.map((o, i) => (o.t === 'gnome' ? { ...o, x: Math.round(o.x), y: Math.round(o.y), gift: this.gifts.has(i) ? 1 : 0 } : o)),
      mowers: [...this.mowers.values()].map((m) => [m.pid, Math.round(m.x), Math.round(m.y), +m.a.toFixed(2)]),
    };
  }

  snapshot() {
    const mw = [];
    for (const m of this.mowers.values()) mw.push(m.pid, Math.round(m.x * 2), Math.round(m.y * 2), Math.round(m.a * 100), m.cutting ? 1 : 0, Math.round(m.v), Math.max(0, Math.ceil((m.boost - this.time) * 10)));
    // Cells that changed since the last snapshot: index * 4 + new value.
    const gc = this.changed.map((i) => i * 4 + this.grass[i]);
    this.changed.length = 0;
    const cw = [];
    for (const c of this.cows.values()) cw.push(c.id, c.owner, Math.round(c.x * 2), Math.round(c.y * 2), Math.round(c.a * 100), Math.ceil((c.until - this.time) * 10), c.eating ? 1 : 0);
    const iv = [];
    for (const m of this.mowers.values()) iv.push(m.pid, m.inv.length);
    const bs = [];
    for (const b of this.boosts.values()) bs.push(b.id, Math.round(b.x), Math.round(b.y));
    const gn = [];
    for (const g of this.gnomes.values()) gn.push(g.i, Math.round(g.x * 2), Math.round(g.y * 2), Math.round(g.a * 100), g.walk);
    return { mw, gc, cut: this.cut, cw, gf: [...this.gifts], iv, bs, gn };
  }

  applySnapshot(msg) {
    if (Array.isArray(msg.gc)) {
      for (const v of msg.gc) {
        const i = Math.floor(v / 4), g = v % 4;
        if (i >= 0 && i < this.grass.length && this.grass[i] !== 9) this.grass[i] = g;
      }
    }
    if (typeof msg.cut === 'number') this.cut = msg.cut;
    if (Array.isArray(msg.bs)) {
      this.boosts = new Map();
      for (let i = 0; i + 2 < msg.bs.length; i += 3) this.boosts.set(msg.bs[i], { id: msg.bs[i], x: msg.bs[i + 1], y: msg.bs[i + 2] });
    }
    if (Array.isArray(msg.gn)) {
      for (let i = 0; i + 4 < msg.gn.length; i += 5) {
        const g = this.gnomes.get(msg.gn[i]);
        if (g) { g.x = msg.gn[i + 1] / 2; g.y = msg.gn[i + 2] / 2; g.a = msg.gn[i + 3] / 100; g.walk = msg.gn[i + 4] | 0; }
      }
    }
    if (Array.isArray(msg.gf)) this.gifts = new Set(msg.gf.filter((i) => this.obs[i] && this.obs[i].t === 'gnome'));
    if (Array.isArray(msg.cw)) {
      const seen = new Set();
      for (let i = 0; i + 6 < msg.cw.length; i += 7) {
        const id = msg.cw[i];
        let c = this.cows.get(id);
        const x = msg.cw[i + 2] / 2, y = msg.cw[i + 3] / 2, a = msg.cw[i + 4] / 100;
        if (!c) { c = { id, rx: x, ry: y, ra: a }; this.cows.set(id, c); }
        Object.assign(c, { owner: msg.cw[i + 1], x, y, a, left: msg.cw[i + 5] / 10, eating: msg.cw[i + 6] });
        seen.add(id);
      }
      for (const id of [...this.cows.keys()]) if (!seen.has(id)) this.cows.delete(id);
    }
    if (Array.isArray(msg.iv)) {
      for (let i = 0; i + 1 < msg.iv.length; i += 2) {
        const m = this.mowers.get(msg.iv[i]);
        if (m) m.inv = new Array(Math.min(ITEM_MAX, msg.iv[i + 1] | 0)).fill('cow');
      }
    }
    if (Array.isArray(msg.mw)) {
      const seen = new Set();
      for (let i = 0; i + 6 < msg.mw.length; i += 7) {
        const pid = msg.mw[i];
        this.join(pid, msg.mw[i + 1] / 2, msg.mw[i + 2] / 2, msg.mw[i + 3] / 100);
        const m = this.mowers.get(pid);
        m.x = msg.mw[i + 1] / 2; m.y = msg.mw[i + 2] / 2; m.a = msg.mw[i + 3] / 100;
        m.cutting = msg.mw[i + 4]; m.v = msg.mw[i + 5];
        m.boostLeft = (msg.mw[i + 6] | 0) / 10;
        seen.add(pid);
      }
      for (const pid of [...this.mowers.keys()]) if (!seen.has(pid)) this.mowers.delete(pid);
    }
  }

  // Seconds of ⚡ speed left for a player (for the item panel).
  boostLeft(pid) {
    const m = this.mowers.get(pid);
    if (!m) return 0;
    return m.boostLeft ?? Math.max(0, m.boost - this.time);
  }

  // Seconds left on the player's longest-running cow (for the item panel).
  cowLeft(pid) {
    let best = 0;
    for (const c of this.cows.values()) if (c.owner === pid) best = Math.max(best, c.left ?? c.until - this.time);
    return best;
  }

  clientTick(dt) {
    const k = 1 - Math.exp(-dt * 14);
    for (const c of [...this.cows.values(), ...this.gnomes.values()]) {
      c.rx += (c.x - c.rx) * k; c.ry += (c.y - c.ry) * k;
      let da = c.a - c.ra;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      c.ra += da * k;
    }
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
  ui: { tools: false, rotate: false, view: true, stick: true, items: true },
  hint: 'Tahan tombol panah: atas = maju, serong = maju sambil belok, bawah = mundur. Lewati rumput tinggi untuk memotongnya',
  hints: {
    mouse: 'Tahan panah / WASD (dua sekaligus = serong) atau klik-tahan tombol panah di layar · Lewati ⚡ = ngebut · Tabrak kurcaci pembawa 🎁 = dapat 🐄, klik ikonnya / F = sapi bantu memotong',
    trackpad: 'Tahan panah / WASD (dua sekaligus = serong) atau klik-tahan tombol panah di layar · Tabrak kurcaci pembawa 🎁 = dapat 🐄, klik ikonnya / F = sapi bantu memotong',
    touch: 'Tahan tombol panah (8 arah): atas = maju, serong = maju sambil belok, bawah = mundur · Lewati ⚡ = ngebut · Tabrak kurcaci pembawa 🎁 = dapat 🐄, ketuk ikonnya = sapi bantu memotong',
  },
  makeDef,
  create: (def) => new MowWorld(def),
  hud(w) {
    return { count: `🌱 ${Math.floor(w.share * 100)}% terpotong`, sub: `target ${Math.round(TARGET * 100)}%${w.regrow ? ' · rumput tumbuh lagi!' : ''}` };
  },
};
