// "Rangkai Bunga": a little flower shop. Customers ask for a bouquet; pick the
// right flowers from the buckets, wrap them, tie a ribbon and hand it over.
// Everyone in the room has their own bouquet and can serve any customer.
// Nobody ever gets angry: being quick only earns more stars.
import { mulberry32 } from '../levels.js';

// Order = order in which the kinds are unlocked, and the model name (f0, f1…).
export const FLOWERS = [
  { name: 'Mawar', hue: 'merah' }, { name: 'Tulip', hue: 'pink' }, { name: 'Matahari', hue: 'kuning' },
  { name: 'Lili', hue: 'putih' }, { name: 'Daisy', hue: 'putih' }, { name: 'Lavender', hue: 'ungu' },
  { name: 'Anggrek', hue: 'ungu' }, { name: 'Peoni', hue: 'pink' }, { name: 'Hortensia', hue: 'biru' },
  { name: 'Gerbera', hue: 'oranye' }, { name: 'Iris', hue: 'ungu' }, { name: 'Baby Breath', hue: 'putih' },
  { name: 'Krisan', hue: 'kuning' }, { name: 'Anyelir', hue: 'pink' }, { name: 'Dafodil', hue: 'kuning' },
  { name: 'Kamboja', hue: 'putih' }, { name: 'Dahlia', hue: 'merah' }, { name: 'Poppy', hue: 'merah' },
  { name: 'Melati', hue: 'putih' }, { name: 'Sakura', hue: 'pink' }, { name: 'Teratai', hue: 'pink' },
  { name: 'Kembang Sepatu', hue: 'merah' }, { name: 'Ranunkulus', hue: 'oranye' }, { name: 'Cenderawasih', hue: 'oranye' },
];
export const HUES = { merah: '#e8344a', pink: '#ff8dbb', kuning: '#ffc928', putih: '#ffffff', ungu: '#9a6be0', oranye: '#ff9233', biru: '#7fb2f5' };
export const PAPERS = [
  { name: 'pink', color: '#ff9cc4' }, { name: 'cokelat', color: '#d2a574' }, { name: 'putih', color: '#fffaf2' },
  { name: 'hijau', color: '#9fd8ae' }, { name: 'biru', color: '#9cc9f7' }, { name: 'ungu', color: '#c3a5ee' },
];
export const RIBBONS = [
  { name: 'merah', color: '#e6304b' }, { name: 'emas', color: '#ffc02e' }, { name: 'biru', color: '#3f7fe8' },
  { name: 'putih', color: '#ffffff' }, { name: 'hijau', color: '#2f9e64' }, { name: 'ungu', color: '#8347d1' },
];
const WHO = ['Bu Rina', 'Mas Bayu', 'Mbak Sari', 'Oma Tuti', 'Dimas', 'Kak Putri', 'Pak Joko', 'Teh Lala', 'Bang Reza', 'Nadia', 'Tante Yuni', 'Aldi'];
// Which hair each of them has: 0 short, 1 long, 2 hijab, 3 bun and glasses, 4 cap.
const HAIR = [2, 0, 1, 3, 4, 1, 0, 2, 4, 1, 3, 0];
const WHY = [
  'Buat ulang tahun mama 🎂', 'Buat pacar tersayang 💕', 'Buat wisuda adikku 🎓', 'Mau minta maaf ke istri 😅', 'Buat hias meja makan 🍽️',
  'Buat nembak gebetan 🙈', 'Buat jenguk teman 🤒', 'Buat ibu guru 🍎', 'Buat anniversary 💍', 'Buat diri sendiri dong 😌', 'Buat nikahan sahabat 👰', 'Buat bayi yang baru lahir 🍼',
];
export const MAX_STEMS = 14;
const LEAVE_TIME = 2.6; // a happy customer admires the bouquet, then walks off

// Everything a player can do is one number, sent with the usual `use` message.
export const ACT = { paper: 100, ribbon: 110, clear: 121, give: 130, remove: 140, customer: 200 };

function makeDef(n, seed) {
  return {
    mode: 'flower', n, seed, W: 340, H: 300,
    kinds: Math.min(FLOWERS.length, 12 + (n - 1) * 3),
    goal: Math.min(3 + Math.floor((n - 1) / 2), 8),
    time: 0,
  };
}

// The order of customer `id`. Same answer on every device, so it is never sent.
function makeOrder(def, id) {
  const rng = mulberry32(def.seed * 31 + id * 7907 + 5);
  const n = def.n;
  const int = (a, b) => a + Math.floor(rng() * (b - a + 1));
  const kindsWanted = Math.min(n === 1 ? 2 : int(2, 2 + Math.ceil(n / 3)), 5);
  let total = Math.min(kindsWanted + 1 + int(0, 1 + Math.floor(n / 3)), 12);
  if (id === 1 && n === 1) total = 3;
  const items = [];
  const used = new Set();
  // From level 3, some lines only name a colour: "any 2 yellow flowers".
  if (n >= 3 && rng() < 0.5) {
    const count = {};
    for (let i = 0; i < def.kinds; i++) count[FLOWERS[i].hue] = (count[FLOWERS[i].hue] || 0) + 1;
    const hues = Object.keys(count).filter((h) => count[h] >= 2);
    items.push({ hue: hues[int(0, hues.length - 1)], n: 1 });
  }
  while (items.length < kindsWanted) {
    // The newest kinds turn up a bit more often.
    const f = rng() < 0.35 && def.kinds > 12 ? int(def.kinds - 3, def.kinds - 1) : int(0, def.kinds - 1);
    if (used.has(f) || items.some((it) => it.hue === FLOWERS[f].hue)) { if (used.size < 1 || rng() < 0.9) continue; }
    if (used.has(f)) continue;
    used.add(f);
    items.push({ f, n: 1 });
  }
  for (let left = total - items.length; left > 0; left--) items[int(0, items.length - 1)].n++;
  const papers = Math.min(3 + Math.floor((n - 1) / 2), PAPERS.length);
  const who = (id * 5 + def.seed) % WHO.length;
  return {
    id, items, total, paper: int(0, papers - 1), ribbon: int(0, papers - 1),
    name: WHO[who], hair: HAIR[who], why: WHY[int(0, WHY.length - 1)], look: int(0, 999),
    par: 16 + total * 5, // seconds for three stars; twice that for two
  };
}

class FlowerWorld {
  constructor(def) {
    this.mode = 'flower';
    this.def = def;
    Object.assign(this, { n: def.n, W: def.W, H: def.H, kinds: def.kinds });
    this.papers = Math.min(3 + Math.floor((def.n - 1) / 2), PAPERS.length);
    this.time = def.time || 0;
    this.served = def.served || 0;
    this.nextId = def.nextId || 1;
    this.goalNow = def.goalNow || def.goal;
    this.customers = new Map();
    this.florists = new Map(); // pid -> bouquet in the making
    this.tools = new Map();
    this.events = [];
    this.orders = new Map();
    this.doneAt = 0;
    this.slots = 1;
    if (def.cs) this.applySnapshot(def);
  }

  order(id) {
    if (!this.orders.has(id)) this.orders.set(id, makeOrder(this.def, id));
    return this.orders.get(id);
  }

  join(pid) {
    if (!this.florists.has(pid)) this.florists.set(pid, { pid, stems: [], paper: -1, ribbon: -1, target: 0 });
    if (!this.tools.has(pid)) this.tools.set(pid, { pid, x: 0, y: 0, a: 0, kind: 'florist', down: false, seen: 1 });
  }

  leave(pid) { this.florists.delete(pid); this.tools.delete(pid); }
  tool(pid) { this.join(pid); return this.tools.get(pid); }
  setInput(pid) { this.join(pid); }

  waiting() { return [...this.customers.values()].filter((c) => !c.gone); }

  use(pid, act) {
    this.join(pid);
    const p = this.florists.get(pid);
    if (this.doneAt) return;
    if (act >= 0 && act < this.kinds) {
      if (p.stems.length < MAX_STEMS) p.stems.push(act);
      else this.events.push({ k: 'nope', by: pid, x: 0, y: 0 });
    } else if (act >= ACT.paper && act < ACT.paper + this.papers) {
      p.paper = p.paper === act - ACT.paper ? -1 : act - ACT.paper;
    } else if (act >= ACT.ribbon && act < ACT.ribbon + this.papers) {
      p.ribbon = p.ribbon === act - ACT.ribbon ? -1 : act - ACT.ribbon;
    } else if (act === ACT.clear) {
      p.stems = []; p.paper = p.ribbon = -1;
    } else if (act === ACT.give) {
      this.give(p);
    } else if (act >= ACT.remove && act < ACT.remove + p.stems.length) {
      p.stems.splice(act - ACT.remove, 1);
    } else if (act >= ACT.customer) {
      const c = this.customers.get(act - ACT.customer);
      if (c && !c.gone) p.target = c.id;
    }
  }

  // How the bouquet compares to the order: how many of each line are in, and
  // which stems (by position) nobody asked for.
  check(p) {
    const c = this.customers.get(p.target);
    if (!c || c.gone) return null;
    const o = this.order(c.id);
    const have = o.items.map(() => 0);
    const extra = [];
    const rest = [];
    p.stems.forEach((f, i) => {
      const k = o.items.findIndex((it, j) => it.f === f && have[j] < it.n);
      if (k >= 0) have[k]++; else rest.push(i);
    });
    for (const i of rest) {
      const k = o.items.findIndex((it, j) => it.hue && it.hue === FLOWERS[p.stems[i]].hue && have[j] < it.n);
      if (k >= 0) have[k]++; else extra.push(i);
    }
    const flowers = !extra.length && have.every((h, k) => h === o.items[k].n);
    const paper = p.paper === o.paper, ribbon = p.ribbon === o.ribbon;
    return { c, o, have, extra, flowers, paper, ribbon, ok: flowers && paper && ribbon };
  }

  // What is still wrong, in words (empty = ready to hand over).
  problem(pid) {
    const p = this.florists.get(pid);
    const r = p && this.check(p);
    if (!r) return 'Belum ada pelanggan';
    const k = r.o.items.findIndex((it, i) => r.have[i] < it.n);
    if (k >= 0) {
      const it = r.o.items[k];
      return `Masih kurang ${it.n - r.have[k]} ${it.hue ? `bunga warna ${it.hue}` : FLOWERS[it.f].name}`;
    }
    if (r.extra.length) return `${FLOWERS[p.stems[r.extra[0]]].name} nggak dipesan. Ketuk bunganya di buket untuk mengambilnya`;
    if (!r.paper) return p.paper < 0 ? `Belum dibungkus: pakai kertas ${PAPERS[r.o.paper].name}` : `Kertasnya harus warna ${PAPERS[r.o.paper].name}`;
    if (!r.ribbon) return p.ribbon < 0 ? `Belum dipita: pakai pita ${RIBBONS[r.o.ribbon].name}` : `Pitanya harus warna ${RIBBONS[r.o.ribbon].name}`;
    return '';
  }

  stars(c) {
    const t = this.time - c.t0, par = this.order(c.id).par;
    return t <= par ? 3 : t <= par * 2 ? 2 : 1;
  }

  give(p) {
    const r = this.check(p);
    if (!r) return;
    if (!r.ok) { this.events.push({ k: 'wrong', by: p.pid, x: 0, y: 0, w: r.c.id }); r.c.no = this.time; return; }
    const stars = this.stars(r.c);
    r.c.gone = this.time + LEAVE_TIME;
    r.c.got = { stems: p.stems, paper: p.paper, ribbon: p.ribbon };
    this.served++;
    this.events.push({ k: 'point', by: p.pid, x: 0, y: 0, c: r.c.id, pts: r.o.total + stars * 2, text: `${'⭐'.repeat(stars)} +${r.o.total + stars * 2}`, sfx: 'hole', ti: r.c.id });
    p.stems = []; p.paper = p.ribbon = -1; p.target = 0;
    if (this.served >= this.goalNow) this.doneAt = this.time + LEAVE_TIME * 0.7;
  }

  step(dt) {
    this.time += dt;
    // More florists: more customers at once, and more of them to serve.
    const crowd = Math.max(1, this.florists.size);
    this.slots = Math.min(5, Math.max(crowd, this.n >= 6 ? 3 : this.n >= 3 ? 2 : 1));
    if (!this.doneAt) this.goalNow = this.def.goal + (crowd - 1) * 2;
    for (const c of this.customers.values()) if (c.gone && this.time >= c.gone) this.customers.delete(c.id);
    const taken = new Set([...this.customers.values()].map((c) => c.slot));
    for (let s = 0; s < this.slots; s++) {
      if (taken.has(s) || this.served + this.waiting().length >= this.goalNow) continue;
      const id = this.nextId++;
      this.customers.set(id, { id, slot: s, t0: this.time + 1, gone: 0, no: 0 });
      this.events.push({ k: 'bell', by: -1, x: 0, y: 0 });
    }
    // Everybody always has a customer: the one with the fewest florists.
    const open = this.waiting();
    for (const p of this.florists.values()) {
      const c = this.customers.get(p.target);
      if (c && !c.gone) continue;
      const busy = (q) => [...this.florists.values()].filter((o) => o.target === q.id).length;
      const best = open.slice().sort((a, b) => busy(a) - busy(b) || a.id - b.id)[0];
      p.target = best ? best.id : 0;
    }
  }

  get done() { return !!this.doneAt && this.time >= this.doneAt; }
  progress() { return { done: this.served, total: this.goalNow }; }
  clientTick() {}
  applyEvent() {}

  describe() { return { ...this.def, ...this.snapshot(), time: this.time, nextId: this.nextId, served: this.served, goalNow: this.goalNow }; }

  snapshot() {
    return {
      cs: [...this.customers.values()].map((c) => [c.id, c.slot, +c.t0.toFixed(1), +c.gone.toFixed(1), +c.no.toFixed(1), c.got ? [c.got.paper, c.got.ribbon, ...c.got.stems] : 0]),
      fl: [...this.florists.values()].map((p) => [p.pid, p.target, p.paper, p.ribbon, ...p.stems]),
      sv: [this.served, this.goalNow, this.slots, +this.doneAt.toFixed(1)],
    };
  }

  applySnapshot(msg) {
    const stems = (a, from) => a.slice(from, from + MAX_STEMS).filter((f) => FLOWERS[f]);
    if (Array.isArray(msg.cs)) {
      const seen = new Set();
      for (const a of msg.cs) {
        if (!Array.isArray(a) || !Number.isInteger(a[0])) continue;
        const c = this.customers.get(a[0]) || { id: a[0] };
        Object.assign(c, { slot: a[1] | 0, t0: +a[2] || 0, gone: +a[3] || 0, no: +a[4] || 0 });
        c.got = Array.isArray(a[5]) ? { paper: a[5][0], ribbon: a[5][1], stems: stems(a[5], 2) } : null;
        this.customers.set(c.id, c);
        seen.add(c.id);
      }
      for (const id of [...this.customers.keys()]) if (!seen.has(id)) this.customers.delete(id);
    }
    if (Array.isArray(msg.fl)) {
      const seen = new Set();
      for (const a of msg.fl) {
        if (!Array.isArray(a)) continue;
        this.join(a[0]);
        Object.assign(this.florists.get(a[0]), { target: a[1] | 0, paper: PAPERS[a[2]] ? a[2] : -1, ribbon: RIBBONS[a[3]] ? a[3] : -1, stems: stems(a, 4) });
        seen.add(a[0]);
      }
      for (const pid of [...this.florists.keys()]) if (!seen.has(pid)) this.florists.delete(pid);
    }
    if (Array.isArray(msg.sv)) [this.served, this.goalNow, this.slots, this.doneAt] = msg.sv.map((v) => +v || 0);
  }
}

export default {
  id: 'flower',
  name: 'Rangkai Bunga',
  icon: '💐',
  ui: { tools: false, rotate: false, view: false, buttons: true },
  hint: 'Ketuk bunga sesuai kartu pesanan → pilih kertas → pilih pita → Serahkan',
  hints: {
    mouse: 'Klik bunga di ember sesuai pesanan → klik kertas → klik pita → Serahkan (Enter) · Klik bunga di buket = kembalikan',
    trackpad: 'Klik bunga di ember sesuai pesanan → klik kertas → klik pita → Serahkan (Enter) · Klik bunga di buket = kembalikan',
    touch: 'Ketuk bunga di ember sesuai pesanan → ketuk kertas → ketuk pita → Serahkan · Ketuk bunga di buket = kembalikan',
  },
  makeDef,
  create: (def) => new FlowerWorld(def),
  hud(w) {
    return { count: `💐 ${w.served} / ${w.goalNow}`, sub: 'pelanggan dilayani' };
  },
};
