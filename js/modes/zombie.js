// Mode: Kabur dari Zombi — everyone stands on the roof of a fleeing police
// car and cures the fast zombies chasing it. Cured zombies turn back into
// happy townsfolk. Zombies that reach the car hurt it (shared health).
import { mulberry32 } from '../levels.js';

export const CAR_Y = 140; // the car's position along the road (sim y)
export const ROAD_W = 560;
const LEN = 1500; // how far back zombies appear
const W = 900;

// Weapons: 0 is the free pistol; the rest drop from cured zombies and last 20 s.
export const WEAPONS = [
  { id: 0, icon: '🔫', name: 'Pistol penawar', rate: 4, color: '#7ee6b8' },
  { id: 1, icon: '💦', name: 'Semprotan', rate: 2.6, color: '#5fc4ff' },
  { id: 2, icon: '⚡', name: 'Senapan cepat', rate: 12, color: '#ffd84d' },
  { id: 3, icon: '💣', name: 'Bom gelembung', rate: 1.6, color: '#ff86c4' },
  { id: 4, icon: '🌈', name: 'Laser pelangi', rate: 6, color: '#c28bff' },
  { id: 5, icon: '❄️', name: 'Pistol es', rate: 4, color: '#a8e6ff' },
];
export const WEAPON_TIME = 20;
const INV_MAX = 3;
export const BOMB_R = 95; // blast radius
export const bombFlight = (dist) => 0.35 + dist / 2400; // seconds a thrown bomb is in the air

// Zombie kinds: speed is how fast they close in on the car.
export const KINDS = [
  { name: 'biasa', hp: 1, speed: 150, r: 17, pts: 1, dps: 5 },
  { name: 'pelari', hp: 1, speed: 270, r: 15, pts: 1, dps: 5 },
  { name: 'gendut', hp: 4, speed: 105, r: 26, pts: 2, dps: 9 },
  { name: 'pelompat', hp: 2, speed: 185, r: 17, pts: 2, dps: 6 },
];

export function makeDef(n, seed) {
  return {
    mode: 'zombie', n, seed, W, H: LEN,
    goal: 450 + n * 110, // metres to the safe base
    carSpeed: 15 + Math.min(n, 15) * 0.7, // metres per second (for the distance bar)
    time: 0, dist: 0, hp: 100, zombies: [], players: [],
  };
}

class ZombieWorld {
  constructor(def) {
    this.mode = 'zombie';
    this.def = def;
    this.n = def.n;
    this.W = def.W;
    this.H = def.H;
    this.goal = def.goal;
    this.carSpeed = def.carSpeed;
    this.time = def.time || 0;
    this.dist = def.dist || 0;
    this.hp = def.hp ?? 100;
    this.rng = mulberry32(def.seed * 17 + def.n);
    this.zombies = new Map();
    this.nextId = 1;
    for (const z of def.zombies || []) this.addZombie(z[1], z[2], z[3], z[0], z[4]);
    this.players = new Map();
    this.tools = new Map();
    this.events = [];
    this.bombs = [];
    this.visual = [];
    for (const p of def.players || []) this.join(p[0]);
    this.spawnT = 1.2;
    this.failed = false;
  }

  // ---- players stand in a row on the car roof ----
  slotX(pid) {
    const ids = [...this.players.keys()].sort((a, b) => a - b);
    const i = Math.max(0, ids.indexOf(pid));
    return this.W / 2 + (i - (ids.length - 1) / 2) * 26;
  }

  join(pid) {
    if (!this.players.has(pid)) {
      this.players.set(pid, { pid, ax: this.W / 2, ay: CAR_Y + 600, fire: false, assist: false, w: 0, until: 0, inv: [], cool: 0 });
    }
    this.tool(pid);
  }

  leave(pid) { this.players.delete(pid); this.tools.delete(pid); }

  tool(pid) {
    let t = this.tools.get(pid);
    if (!t) { t = { pid, x: this.W / 2, y: CAR_Y + 600, a: 0, kind: 'aim', down: false, seen: 0 }; this.tools.set(pid, t); }
    return t;
  }

  setInput(pid, inp) {
    this.join(pid);
    const t = this.tool(pid);
    const p = this.players.get(pid);
    t.seen = 1;
    t.x = p.ax = Math.max(-200, Math.min(this.W + 200, +inp.x || 0));
    t.y = p.ay = Math.max(CAR_Y + 20, Math.min(this.H + 300, +inp.y || 0));
    t.down = p.fire = !!inp.d;
    p.assist = !!inp.as;
  }

  use(pid, slot) {
    const p = this.players.get(pid);
    if (!p || !(slot >= 0 && slot < p.inv.length)) return;
    p.w = p.inv.splice(slot, 1)[0];
    p.until = this.time + WEAPON_TIME;
    this.events.push({ k: 'weapon', by: pid, w: p.w });
  }

  addZombie(x, y, kind, id, state = 0) {
    const K = KINDS[kind];
    const z = { id: id ?? this.nextId++, x, y, rx: x, ry: y, kind, hp: K.hp, state, t: 0, frozen: 0, wob: this.rng() * 6.28, leapFrom: null };
    if (id && id >= this.nextId) this.nextId = id + 1;
    this.zombies.set(z.id, z);
    return z;
  }

  spawn() {
    const n = this.n;
    const kinds = [0];
    if (n >= 2) kinds.push(1);
    if (n >= 3) kinds.push(2);
    if (n >= 4) kinds.push(3);
    const pack = 1 + Math.floor(this.rng() * Math.min(4, 1 + n / 3));
    for (let i = 0; i < pack; i++) {
      const kind = kinds[Math.floor(this.rng() * kinds.length)];
      const x = this.W / 2 + (this.rng() - 0.5) * (ROAD_W - 60);
      this.addZombie(x, this.H + this.rng() * 200, kind);
    }
    this.spawnT = Math.max(0.35, 1.5 - n * 0.09) * (0.6 + this.rng() * 0.8);
  }

  // Cure `z` by `pid` (one hit). Returns true when it turned back into a human.
  hit(z, pid, dmg = 1) {
    if (z.state === 2) return false;
    z.hp -= dmg;
    if (z.hp > 0) return false;
    z.state = 2;
    z.t = 0;
    const K = KINDS[z.kind];
    this.events.push({ k: 'point', by: pid, x: z.x, y: z.y, ring: '#7ee6b8', pts: K.pts, sfx: 'pop', text: `+${K.pts}` });
    // Sometimes a cured zombie drops a better weapon for whoever cured it.
    const p = this.players.get(pid);
    if (p && p.inv.length < INV_MAX && this.rng() < (z.kind ? 0.16 : 0.09)) {
      const w = 1 + Math.floor(this.rng() * (WEAPONS.length - 1));
      p.inv.push(w);
      this.events.push({ k: 'drop', by: pid, w, x: z.x, y: z.y });
    }
    return true;
  }

  // Zombies a ray from (x0,y0) toward (x1,y1) touches, nearest first.
  rayHits(x0, y0, x1, y1, pad = 0) {
    const dx = x1 - x0, dy = y1 - y0;
    const L = Math.hypot(dx, dy) || 1;
    const ux = dx / L, uy = dy / L;
    const out = [];
    for (const z of this.zombies.values()) {
      if (z.state === 2) continue;
      const px = z.x - x0, py = z.y - y0;
      const along = px * ux + py * uy;
      if (along < 0 || along > 2400) continue;
      const off = Math.abs(px * uy - py * ux);
      if (off < KINDS[z.kind].r + pad) out.push({ z, along });
    }
    return out.sort((a, b) => a.along - b.along).map((h) => h.z);
  }

  fire(p, x0, y0) {
    let ax = p.ax, ay = p.ay;
    if (p.assist) {
      // Touch/trackpad: gently pull the shot onto the nearest zombie near the crosshair.
      let best = null, bd = 70;
      for (const z of this.zombies.values()) {
        if (z.state === 2) continue;
        const d = Math.hypot(z.x - ax, z.y - ay);
        if (d < bd) { bd = d; best = z; }
      }
      if (best) { ax = best.x; ay = best.y; }
    }
    const w = p.w;
    if (w === 1) {
      const base = Math.atan2(ay - y0, ax - x0);
      for (let k = -2; k <= 2; k++) {
        const a = base + k * 0.11;
        const z = this.rayHits(x0, y0, x0 + Math.cos(a), y0 + Math.sin(a), 6)[0];
        if (z) this.hit(z, p.pid);
      }
    } else if (w === 3) {
      // Thrown, not shot: it lands after a moment. Lead the zombie under the
      // crosshair so it runs into the blast.
      let t = null, td = 70;
      for (const z of this.zombies.values()) {
        const d = z.state === 2 ? Infinity : Math.hypot(z.x - ax, z.y - ay);
        if (d < td) { td = d; t = z; }
      }
      let T = bombFlight(Math.hypot(ax - x0, ay - y0));
      if (t && t.state === 0) {
        ax = t.x;
        for (let k = 0; k < 2; k++) {
          ay = Math.max(CAR_Y + 60, t.y - KINDS[t.kind].speed * this.speedUp() * T);
          T = bombFlight(Math.hypot(ax - x0, ay - y0));
        }
      }
      this.bombs.push({ by: p.pid, x: ax, y: ay, t: T });
      this.events.push({ k: 'throw', by: p.pid, x: ax, y: ay });
    } else if (w === 4) {
      for (const z of this.rayHits(x0, y0, ax, ay, 8).slice(0, 6)) this.hit(z, p.pid);
    } else {
      const z = this.rayHits(x0, y0, ax, ay, w === 2 ? 4 : 2)[0];
      if (z) {
        if (w === 5) { z.frozen = 2.5; this.hit(z, p.pid, 2); }
        else this.hit(z, p.pid);
      }
    }
  }

  speedUp() { return 1 + Math.min(this.n, 15) * 0.05; }

  step(dt) {
    this.time += dt;
    this.dist += this.carSpeed * dt;

    this.spawnT -= dt;
    if (this.spawnT <= 0 && this.dist < this.goal - 40) this.spawn();

    // Shooting
    for (const p of this.players.values()) {
      if (p.w && this.time >= p.until) p.w = 0;
      p.cool -= dt;
      if (p.fire && p.cool <= 0) {
        p.cool = 1 / WEAPONS[p.w].rate;
        this.fire(p, this.slotX(p.pid), CAR_Y);
      }
    }

    // Bombs in the air
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i];
      b.t -= dt;
      if (b.t > 0) continue;
      this.bombs.splice(i, 1);
      for (const z of [...this.zombies.values()]) if (z.state !== 2 && Math.hypot(z.x - b.x, z.y - b.y) < BOMB_R) this.hit(z, b.by, 3);
      this.events.push({ k: 'boom', by: b.by, x: b.x, y: b.y });
    }

    // Zombies
    const speedUp = this.speedUp();
    let clinging = 0;
    for (const z of [...this.zombies.values()]) {
      const K = KINDS[z.kind];
      z.t += dt;
      if (z.state === 2) {
        // Cured: stop running and fall behind as the car drives on.
        z.y += 230 * dt;
        if (z.y > this.H + 300) this.zombies.delete(z.id);
      } else if (z.frozen > 0) {
        z.frozen -= dt;
        z.y += 90 * dt;
        z.state = 3;
      } else if (z.state === 4) {
        // Leaping onto the car.
        const k = Math.min(1, z.t / 0.6);
        z.x = z.leapFrom[0] + (this.W / 2 + (z.id % 5 - 2) * 18 - z.leapFrom[0]) * k;
        z.y = z.leapFrom[1] + (CAR_Y + 40 - z.leapFrom[1]) * k;
        if (k >= 1) { z.state = 1; z.t = 0; }
      } else if (z.state === 1) {
        clinging++;
        this.hp -= K.dps * dt;
      } else {
        z.state = 0;
        z.y -= K.speed * speedUp * dt;
        // Close in on the car sideways as they get near.
        const near = Math.max(0, 1 - (z.y - CAR_Y) / 700);
        z.x += (this.W / 2 - z.x) * near * dt * 1.6 + Math.sin(this.time * 3 + z.wob) * 20 * dt;
        if (z.kind === 3 && z.y < CAR_Y + 320 && !z.leapFrom) {
          z.leapFrom = [z.x, z.y]; z.state = 4; z.t = 0;
        } else if (z.y <= CAR_Y + 55) {
          z.y = CAR_Y + 48 + (z.id % 3) * 6;
          z.x = this.W / 2 + ((z.id % 7) - 3) * 22;
          z.state = 1; z.t = 0;
          this.events.push({ k: 'bump', by: -1, x: z.x, y: z.y });
        }
      }
      z.rx = z.x; z.ry = z.y;
    }
    this.hp = Math.max(0, this.hp);
    this.clinging = clinging;
    if (this.hp <= 0) this.failed = true;
  }

  get done() { return !this.failed && this.dist >= this.goal; }

  progress() { return { done: Math.min(this.goal, Math.floor(this.dist)), total: this.goal }; }

  // Bomb throws and blasts wait here for the 3D scene to show them.
  applyEvent(ev) {
    if ((ev.k === 'throw' || ev.k === 'boom') && this.visual.length < 40) this.visual.push(ev);
  }

  describe() {
    return {
      ...this.def, time: this.time, dist: this.dist, hp: this.hp,
      zombies: [...this.zombies.values()].map((z) => [z.id, Math.round(z.x), Math.round(z.y), z.kind, z.state]),
      players: [...this.players.keys()].map((pid) => [pid]),
    };
  }

  snapshot() {
    const zs = [];
    for (const z of this.zombies.values()) zs.push(z.id, Math.round(z.x * 2), Math.round(z.y * 2), z.kind, z.state);
    const pl = [];
    for (const p of this.players.values()) {
      const left = p.w ? Math.max(0, Math.ceil((p.until - this.time) * 10)) : 0;
      pl.push(p.pid, Math.round(p.ax), Math.round(p.ay), p.fire ? 1 : 0, p.w, left, p.inv[0] ?? -1, p.inv[1] ?? -1, p.inv[2] ?? -1);
    }
    return { zs, pl, hp: Math.round(this.hp * 10) / 10, dist: Math.round(this.dist), fail: this.failed ? 1 : 0 };
  }

  applySnapshot(msg) {
    if (typeof msg.hp === 'number') this.hp = msg.hp;
    if (typeof msg.dist === 'number') this.dist = msg.dist;
    this.failed = !!msg.fail;
    if (Array.isArray(msg.zs)) {
      const seen = new Set();
      for (let i = 0; i + 4 < msg.zs.length; i += 5) {
        const id = msg.zs[i];
        let z = this.zombies.get(id);
        const x = msg.zs[i + 1] / 2, y = msg.zs[i + 2] / 2;
        if (!z) z = this.addZombie(x, y, msg.zs[i + 3] & 3, id);
        z.x = x; z.y = y;
        const st = msg.zs[i + 4] | 0;
        if (st !== z.state) z.t = 0;
        z.state = st;
        seen.add(id);
      }
      for (const id of [...this.zombies.keys()]) if (!seen.has(id)) this.zombies.delete(id);
    }
    if (Array.isArray(msg.pl)) {
      const seen = new Set();
      for (let i = 0; i + 8 < msg.pl.length; i += 9) {
        const pid = msg.pl[i];
        this.join(pid);
        const p = this.players.get(pid);
        p.ax = msg.pl[i + 1]; p.ay = msg.pl[i + 2]; p.fire = !!msg.pl[i + 3];
        p.w = msg.pl[i + 4] | 0;
        p.left = (msg.pl[i + 5] | 0) / 10;
        p.inv = [msg.pl[i + 6], msg.pl[i + 7], msg.pl[i + 8]].filter((w) => w >= 0);
        seen.add(pid);
      }
      for (const pid of [...this.players.keys()]) if (!seen.has(pid)) this.players.delete(pid);
    }
  }

  clientTick(dt) {
    const k = 1 - Math.exp(-dt * 16);
    for (const z of this.zombies.values()) { z.t += dt; z.rx += (z.x - z.rx) * k; z.ry += (z.y - z.ry) * k; }
  }

  // Seconds of the active weapon left, for the HUD (host knows it exactly).
  weaponLeft(pid) {
    const p = this.players.get(pid);
    if (!p || !p.w) return 0;
    return p.left ?? Math.max(0, p.until - this.time);
  }
}

export default {
  id: 'zombie',
  name: 'Kabur dari Zombi',
  icon: '🧟',
  ui: { tools: false, rotate: false, weapons: true },
  hint: 'Tembak zombi yang mengejar mobil. Ketuk ikon senjata untuk memakainya (20 detik)',
  hints: {
    mouse: 'Arahkan mouse untuk membidik, tahan klik untuk menembak · Klik ikon senjata / F = pakai senjata (20 detik)',
    trackpad: 'Gerakkan kursor untuk membidik, klik sekali = tembak terus, klik lagi = berhenti · F / ikon = pakai senjata',
    touch: 'Geser jari di mana saja seperti trackpad: bidikan ikut bergerak & otomatis menembak · Ketuk ikon senjata untuk memakainya',
  },
  makeDef,
  create: (def) => new ZombieWorld(def),
  hud(w) {
    return { count: `🏁 ${Math.min(w.goal, Math.floor(w.dist))} / ${w.goal} m`, sub: `❤️ Mobil ${Math.ceil(w.hp)}%` };
  },
};
