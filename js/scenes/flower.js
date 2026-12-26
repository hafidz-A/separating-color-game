// 3D view for "Rangkai Bunga": a flower shop seen from the florist's side.
// Buckets of flowers stand on steps in front, your bouquet grows on the work
// table (paper on the left, ribbons on the right), customers wait behind it.
// The steps re-arrange themselves to fit any screen; buckets that don't fit are
// reached by swiping the shelf.
import * as THREE from '../vendor/three.module.min.js';
import { mergeGeometries } from '../vendor/three-addons/BufferGeometryUtils.js';
import { ACT, FLOWERS, HUES, PAPERS, RIBBONS } from '../modes/flower.js';
import { classMaterial, makeInstanced, makeModel, usePack } from '../models.js';

const CELL = 27, RISE = 26, DEPTH = 24; // one bucket on the steps
const EL = 0.5; // how far the camera looks down
const TIE = 13; // height of the bouquet's binding point
const LONG = 29; // stem length above it
const SKIN = ['#ffd9b8', '#f2c096', '#e0a878', '#c98d5e', '#ffe2c8'];
const HAIR = ['#3b2a24', '#5a3d2e', '#7a4b2e', '#2a2433', '#8a5a3a'];
const HIJAB = ['#f7a8c4', '#9ad0c2', '#b9a5e8', '#f4d58a', '#8fb8ea'];
const SHIRT = ['#7fc7ff', '#ffb26b', '#8fdc9c', '#ff9cc4', '#c9b0ff', '#ffe07a'];
const BUCKET = ['#dfe9ee', '#f6d9e3', '#d9ecd9', '#fbeccb'];
// How far each kind tips towards the viewer in its bucket (upright ones less).
const LEAN = [0.75, 0.35, 0.95, 0.8, 1, 0.12, 0.25, 0.7, 0.45, 1, 0.55, 0.3, 0.8, 0.6, 0.95, 0.9, 0.85, 0.85, 0.7, 0.2, 0.75, 0.9, 0.7, 0.15];
// Tall sprays stand deeper, so they don't cover the name tag behind them.
const SINK = { 1: 3, 5: 8, 6: 6, 11: 5, 19: 8, 23: 4 };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const back = (t) => { const c = 1.9; const u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u; };

// ---- plain shapes, used only while (or if) the Blender models can't load ----
function tinted(geo, hex) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.deleteAttribute('uv');
  return g;
}
const ball = (r, x, y, z, hex) => tinted(new THREE.SphereGeometry(r, 10, 7).translate(x, y, z), hex);
const cyl = (a, b, h, y, hex, open) => tinted(new THREE.CylinderGeometry(a, b, h, 14, 1, !!open).translate(0, y, 0), hex);
function simpleParts(name) {
  const W = '#ffffff';
  if (/^f\d+$/.test(name)) {
    const i = +name.slice(1), n = 5 + (i % 4), list = [ball(3, 0, 3, 0, i % 2 ? '#ffd23c' : '#fff0b0')];
    for (let k = 0; k < n; k++) list.push(ball(3.6, Math.sin(k / n * 6.283) * 5, 2.4, Math.cos(k / n * 6.283) * 5, HUES[FLOWERS[i].hue]));
    return { body: [['sheet', mergeGeometries(list)]] };
  }
  switch (name) {
    case 'stem': return { body: [['sheet', cyl(0.5, 0.5, 30, -15, '#5b9a4b')]] };
    case 'bucket': return { body: [['tint', cyl(9.4, 7, 14, 7, W)]] };
    case 'wrap': return { body: [['tintsheet', mergeGeometries([cyl(18, 2.2, 23, 11.5, W, true), cyl(2.2, 7, 12, -6, W, true)])]] };
    case 'bow': return { body: [['tintsheet', mergeGeometries([ball(2, 0, 0, 4, W), ball(3.4, -5, 1, 4, W), ball(3.4, 5, 1, 4, W)])]] };
    case 'roll': return { body: [['tint', cyl(4.6, 4.6, 19, 9.5, W)]] };
    case 'spool': return { body: [['tint', cyl(5.6, 5.6, 8, 4, W)]] };
    case 'plant': return { body: [['paint', mergeGeometries([cyl(8, 6, 13, 6.5, '#e58a63'), ball(10, 0, 22, 0, '#5fae5c')])]] };
    case 'window': return { body: [['glow', tinted(new THREE.BoxGeometry(52, 66, 3).translate(0, 33, 0), '#bfe8ff')]] };
    case 'person': return {
      body: [['shirt', cyl(5, 9, 19, 18, W)], ['paint', cyl(6, 6, 9, 5, '#4b5a86')]],
      head: [['skin', ball(10.4, 0, 38, 0, W)], ['paint', mergeGeometries([ball(1.5, -3.8, 38, 9.2, '#2a2433'), ball(1.5, 3.8, 38, 9.2, '#2a2433')])]],
      armL: [['skin', ball(2.6, -11, 14, 3, W)]], armR: [['skin', ball(2.6, 11, 14, 3, W)]],
    };
    default: return { body: [['hair', ball(10.8, 0, 40.4, -2, W)]] };
  }
}
const PIVOT = { head: [0, 28, 0], armL: [-8.4, 24, 0], armR: [8.4, 24, 0] };

export class FlowerScene {
  build(world, core) {
    this.world = world;
    this.core = core;
    this.hd = usePack('flower', world, core);
    this.cols = 0;
    this.scroll = this.goal = 0;
    this.hint = -1;
    this.root = new THREE.Group();
    core.levelGroup.add(this.root);
    core.hemi.groundColor.set('#ffdccb'); // warm bounce light, so petals don't look grey underneath
    this.people = new Map();
    this.bouquets = new Map();
    this.owners = new Map();
    this.hover = -1;
    this.last = 0;
    this.thumbs = null;
    this.targets = [];
    this.arrange(this.bestFit(core));
  }

  // One model: the Blender one, or its plain stand-in.
  model(name, mats = {}, shadows = true) {
    if (this.hd) return makeModel('flower', name, mats, shadows);
    const root = new THREE.Group(), parts = {};
    for (const [part, prims] of Object.entries(simpleParts(name))) {
      const at = PIVOT[part] || (/^hair/.test(name) ? PIVOT.head : [0, 0, 0]);
      const g = parts[part] = new THREE.Group();
      g.position.set(...at);
      for (const [cls, geo] of prims) {
        const m = new THREE.Mesh(geo.translate(-at[0], -at[1], -at[2]), mats[cls] || classMaterial('#ffffff'));
        m.castShadow = m.receiveShadow = shadows;
        g.add(m);
      }
      root.add(g);
    }
    return { root, parts };
  }

  instanced(name, count, cls) {
    if (this.hd) return makeInstanced('flower', name, count).meshes[cls];
    const m = new THREE.InstancedMesh(simpleParts(name).body[0][1], classMaterial('#ffffff'), count);
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    return m;
  }

  // ---- the shop ----
  rect(core) {
    const r = core.inset;
    return { x: r.left, y: r.top, w: Math.max(80, core.cw - r.left - r.right), h: Math.max(80, core.ch - r.top - r.bottom) };
  }

  // Big flowers first: 1-3 rows of buckets as large as the height allows, as
  // many columns as fit the width. The rest is a swipe away.
  bestFit(core) {
    const r = this.rect(core), n = this.world.kinds;
    let best = null;
    for (let rows = r.h < 330 && r.w > r.h * 1.6 ? 1 : 2; rows <= 3; rows++) { // one row: phone held sideways
      const s = Math.min(r.h / (rows * 34 + 70), r.w / 126); // pixels per unit
      const cols = Math.min(Math.ceil(n / rows), Math.max(4, Math.floor(r.w / s / CELL)));
      const all = rows * cols >= n && s * CELL >= 60; // nicer when nothing is hidden, unless that makes it tiny
      const score = s * s * Math.sqrt(Math.min(n, rows * cols)) * (all ? 1.25 : 1);
      if (!best || score > best.score) best = { rows, cols, score };
    }
    return best;
  }

  arrange({ rows, cols }) {
    const n = this.world.kinds, root = this.root, core = this.core;
    this.cols = cols;
    this.rows = rows;
    this.maxScroll = Math.max(0, Math.ceil(n / rows) - cols) * CELL;
    this.scroll = this.goal = Math.min(this.goal, this.maxScroll);
    root.clear();
    for (const p of this.people.values()) root.add(p.root);
    for (const b of this.bouquets.values()) root.add(b.group);
    const w = this.width = Math.max(cols * CELL, 124) + 6;
    root.position.set(0, -38, rows * DEPTH / 2 + 45);
    const yT = this.yT = rows * RISE, zT = this.zT = -rows * DEPTH - 12;
    const box = (bw, bh, bd, x, y, z, mat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat);
      m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = true;
      root.add(m);
      return m;
    };
    // These fill most of the screen, so they use the cheapest lit material.
    const plain = (color) => new THREE.MeshLambertMaterial({ color });
    const wood = plain('#eccba3'), woodDark = plain('#d9ae7f'), white = plain('#fff7ee');
    const wide = 1600; // the shop goes on past the edges of the screen
    for (let r = 0; r < rows; r++) {
      const y = r * RISE, z = -r * DEPTH;
      box(wide, 2.4, DEPTH, 0, y - 1.2, z, wood);
      box(wide, RISE, 1.6, 0, y - RISE / 2 - 1, z + DEPTH / 2 - 1.4, white);
    }
    box(wide, 400, 4, 0, -RISE - 200, DEPTH / 2 - 4, white);
    box(wide, 3.4, 48, 0, yT - 1.7, zT - 1, woodDark);
    box(wide, RISE, 1.6, 0, yT - RISE / 2 - 2, zT + 21, white);
    box(wide, 26, 8, 0, yT + 8, zT - 30, white);
    box(wide, 2.6, 14, 0, yT + 22, zT - 30, wood);
    // floor and wall behind the customers
    box(wide, 2, 80, 0, yT + 5, zT - 70, plain('#f0d9c4'));
    const wall = zT - 106, pots = [];
    box(wide, 900, 4, 0, yT + 400, wall, plain('#cfe6d6'));
    box(wide, 26, 3, 0, yT + 19, wall + 3, plain('#fff7ee'));
    box(wide, 2.4, 5, 0, yT + 33, wall + 4, plain('#fff7ee'));
    for (const s of [-3, -2, -1, 0, 1, 2, 3]) {
      const win = this.model('window', {}, false).root;
      win.position.set(s * 104 + 52, yT + 50, wall + 4);
      win.scale.setScalar(1.05);
      root.add(win);
      pots.push([s * 104, yT + 6, wall + 18, 1.15]);
    }
    // more greenery beside the buckets, for wide screens
    for (const e of [-1, 1]) {
      for (let r = this.maxScroll ? rows : 0; r <= rows; r++) for (let k = 0; k < (core.cw > core.ch ? 4 : 1); k++) pots.push([e * (w / 2 + 18 + k * 34 + (r % 2) * 15), r * RISE, r < rows ? -r * DEPTH : zT - 2, 0.85 + ((r * 3 + k * 5) % 4) * 0.07]);
    }
    const green = this.hd ? makeInstanced('flower', 'plant', pots.length) : null;
    if (green) {
      const o = new THREE.Object3D();
      pots.forEach(([x, y, z, s], i) => {
        o.position.set(x, y, z); o.scale.setScalar(s); o.rotation.y = i * 1.9; o.updateMatrix();
        for (const m of Object.values(green.meshes)) m.setMatrixAt(i, o.matrix);
      });
      root.add(green.group);
    }

    // buckets and their name tags
    this.spots = [];
    const bm = this.instanced('bucket', n, 'tint');
    bm.material = classMaterial('#ffffff', { roughness: 0.32, metalness: 0.15 });
    const m4 = new THREE.Matrix4(), col = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const r = i % rows, x = (Math.floor(i / rows) - (cols - 1) / 2) * CELL, y = r * RISE, z = -r * DEPTH;
      this.spots.push(V(x, y, z));
      bm.setMatrixAt(i, m4.makeTranslation(x, y, z));
      bm.setColorAt(i, col.set(BUCKET[(i + r) % BUCKET.length]));
    }
    // Buckets and tags slide sideways together; the flowers follow in update().
    this.shelf = new THREE.Group();
    this.shelf.add(bm, this.nameTags(n));
    root.add(this.shelf);
    // Heads and stems: 3 per bucket, the rest for bouquets. The petals' own
    // shading is baked in; skipping their real shadows halves the work.
    this.heads = [];
    for (let i = 0; i < n; i++) { const h = this.instanced(`f${i}`, 3 + 70, 'sheet'); h.castShadow = false; root.add(h); this.heads.push(h); }
    // Show every kind about equally big in its bucket, whatever its real size.
    this.fit = this.heads.map((h) => {
      h.geometry.computeBoundingBox();
      const b = h.geometry.boundingBox;
      return Math.min(1.6, 11.6 / Math.max(b.max.x, -b.min.x, b.max.z, -b.min.z), 25 / b.max.y);
    });
    this.stems = this.instanced('stem', n * 3 + 160, 'sheet');
    root.add(this.stems);

    // paper rolls and ribbon spools on racks beside the bouquet
    this.papers = []; this.ribbons = [];
    const k = this.world.papers, perCol = 3, rcols = Math.ceil(k / perCol);
    for (const side of [-1, 1]) {
      const cx = side * (rcols > 1 ? 41 : 37);
      for (let l = 0; l < perCol; l++) box(rcols * 20 + 2, 1.4, 11, cx, yT + 1 + l * 13.4, zT - 4 - l * 5, wood);
      for (const e of [-1, 1]) box(1.6, 34, 20, cx + e * (rcols * 10 + 1.4), yT + 15, zT - 9, wood);
      for (let i = 0; i < k; i++) {
        const c = Math.floor(i / perCol), l = perCol - 1 - (i % perCol);
        const x = cx + (c - (rcols - 1) / 2) * 20 * side, y = yT + 1.7 + l * 13.4, z = zT - 4 - l * 5;
        const list = side < 0 ? PAPERS : RIBBONS;
        const o = this.model(side < 0 ? 'roll' : 'spool', { tint: classMaterial(list[i].color), tintsheet: classMaterial(list[i].color, { side: THREE.DoubleSide }) }).root;
        if (side < 0) { o.rotation.set(0.5, 0, -Math.PI / 2, 'ZXY'); o.scale.set(0.92, 0.92, 0.92); o.position.set(x - 8.7, y + 4.6, z); } else o.position.set(x, y, z);
        root.add(o);
        (side < 0 ? this.papers : this.ribbons).push({ o, at: V(x, y + 5, z + 4), y0: o.position.y });
      }
    }
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(13, 14, 2, 28), white);
    plate.position.set(0, yT + 1, zT + 4);
    plate.receiveShadow = plate.castShadow = true;
    root.add(plate);
    this.fitKey = '';
  }

  nameTags(n) {
    const c = document.createElement('canvas');
    const cw = 256, ch = 72, per = 4;
    c.width = cw * per; c.height = ch * Math.ceil(n / per);
    const g = c.getContext('2d');
    const geos = [];
    for (let i = 0; i < n; i++) {
      const x = (i % per) * cw, y = Math.floor(i / per) * ch;
      g.fillStyle = '#ffffff';
      g.beginPath(); g.roundRect(x + 4, y + 4, cw - 8, ch - 8, 22); g.fill();
      const label = FLOWERS[i].tag || FLOWERS[i].name;
      let size = 46;
      do { g.font = `600 ${size}px Fredoka, "Segoe UI", sans-serif`; size -= 2; } while (g.measureText(label).width > cw - 32);
      g.fillStyle = '#3a2a5e'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(label, x + cw / 2, y + ch / 2 + 2);
      const p = new THREE.PlaneGeometry(24.5, 6.9);
      const uv = p.attributes.uv;
      for (let k = 0; k < 4; k++) uv.setXY(k, (x + uv.getX(k) * cw) / c.width, 1 - (y + (1 - uv.getY(k)) * ch) / c.height);
      const s = this.spots[i];
      p.rotateX(-0.25).translate(s.x, s.y + 5.4, s.z + 9.6);
      geos.push(p);
    }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    return new THREE.Mesh(mergeGeometries(geos), new THREE.MeshBasicMaterial({ map, transparent: true }));
  }

  // ---- camera: always frame the whole shop between the HUD and the bar ----
  controlsCamera(world, view, core) {
    const r = this.rect(core);
    const fit = this.bestFit(core), cols = fit.cols;
    if (cols !== this.cols || fit.rows !== this.rows) this.arrange(fit);
    const key = [cols, fit.rows, core.cw, core.ch, r.x, r.y, r.w, r.h].map(Math.round).join();
    if (key === this.fitKey && core.camera.fov === 24) return true;
    this.fitKey = key;
    core.setFov(24);
    const cam = core.camera, o = this.root.position, w = this.width / 2;
    const pts = [];
    for (const s of [-w, w]) pts.push(V(s, -2, 11), V(s, 20, 0), V(s, this.yT, this.zT), V(s * 0.8, this.yT + 60, this.zT - 46));
    for (const p of pts) p.add(o);
    const dir = V(0, Math.sin(EL), Math.cos(EL)), up = V(0, Math.cos(EL), -Math.sin(EL)), q = V(), aim = V(0, 0, 0);
    let D = 700;
    for (let i = 0; i < 14; i++) {
      cam.position.copy(aim).addScaledVector(dir, D);
      cam.lookAt(aim);
      cam.updateMatrixWorld();
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const p of pts) {
        q.copy(p).project(cam);
        const sx = (q.x + 1) / 2 * core.cw, sy = (1 - q.y) / 2 * core.ch;
        x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
      }
      const unit = 2 * D * Math.tan(cam.fov * Math.PI / 360) / core.ch; // world units per pixel
      aim.x += ((x0 + x1) / 2 - (r.x + r.w / 2)) * unit;
      aim.addScaledVector(up, -((y0 + y1) / 2 - (r.y + r.h / 2)) * unit);
      D *= Math.max((x1 - x0) / r.w, (y1 - y0) / r.h);
    }
    cam.position.copy(aim).addScaledVector(dir, D);
    cam.lookAt(aim);
    cam.updateMatrixWorld();
    return true;
  }

  // ---- sliding the shelf ----
  get unit() { return Math.max(0.1, this.screen(V(0, 20, 0)).u); } // pixels per unit
  slide(px) { this.goal = this.scroll = Math.max(0, Math.min(this.maxScroll, this.scroll - px / this.unit)); }
  page(dir) { this.goal = Math.max(0, Math.min(this.maxScroll, this.goal + dir * Math.max(1, this.cols - 1) * CELL)); }
  // Brings bucket `i` into view.
  show(i) {
    const s = this.spots && this.spots[i];
    if (!s) return;
    const room = (this.cols - 1) / 2 * CELL + 1;
    if (Math.abs(s.x - this.goal) > room) this.goal = Math.max(0, Math.min(this.maxScroll, s.x));
  }

  // Where the ◀ ▶ buttons go, in pixels.
  shelfAt() {
    const r = this.rect(this.core), y = this.screen(V(0, (this.rows - 1) * RISE / 2 + 14, -(this.rows - 1) * DEPTH / 2)).y;
    return { y: Math.round(y), left: Math.round(r.x), right: Math.round(r.x + r.w) };
  }

  // Makes one thing hop for a moment ("here it is!").
  wink(act) { this.hint = act; this.hintEnd = performance.now() + 2600; if (act < ACT.paper) this.show(act); }
  isPointed(act) { return this.point === act || (this.hint === act && performance.now() < this.hintEnd); }

  // ---- picking: what did the player tap? Returns an action number or -1 ----
  screen(p) {
    const core = this.core, q = p.clone().add(this.root.position), e = q.clone();
    q.project(core.camera);
    e.x += 1; e.project(core.camera);
    return { x: (q.x + 1) / 2 * core.cw, y: (1 - q.y) / 2 * core.ch, u: (e.x - q.x) / 2 * core.cw };
  }

  pick(cx, cy) {
    let best = -1, bd = 1;
    for (const t of this.targets) {
      const s = this.screen(t.at);
      const d = Math.max(Math.abs(cx - s.x) / (t.w * s.u), Math.abs(cy - s.y) / (t.h * s.u)) * (t.first ? 0.45 : 1);
      if (d < bd * (t.first ? 0.45 : 1) && d < bd) { bd = d; best = t.act; }
    }
    return best;
  }

  // Screen position of something the tutorial wants to point at.
  pointAt(act) {
    const t = this.targets.find((q) => q.act === act);
    return t ? this.screen(t.at) : null;
  }

  // ---- bouquets ----
  // Keeps one record per flower so each can fly in from its bucket.
  sync(owner, stems, from) {
    let b = this.bouquets.get(owner);
    if (!b) {
      const paper = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide });
      const ribbon = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, side: THREE.DoubleSide });
      const wrap = this.model('wrap', { tintsheet: paper }).root, bow = this.model('bow', { tintsheet: ribbon }).root;
      const group = new THREE.Group();
      group.add(wrap, bow);
      this.root.add(group);
      b = { items: [], paper, ribbon, wrap, bow, group, pw: 0, rw: 0, base: null, wide: 1 };
      this.bouquets.set(owner, b);
    }
    b.used = true;
    const old = b.items;
    let k = 0;
    b.items = stems.map((f) => {
      for (let j = k; j < old.length; j++) if (old[j].f === f) { k = j + 1; return old[j]; }
      return { f, fly: from ? 0 : 1, dir: null, spin: (old.length * 2.4 + f) % 6.28 };
    });
    return b;
  }

  drawBouquet(owner, src, base, scale, dt, now, opts = {}) {
    const b = this.sync(owner, src.stems, opts.fly);
    const n = b.items.length;
    b.base = base.clone(); b.scale = scale;
    const tilt = opts.tilt ?? 0.42;
    const q0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, opts.turn || 0, 0, 'YXZ'));
    const spread = Math.min(0.3, 0.82 / Math.sqrt(Math.max(1, n - 0.65)));
    const k = 1 - Math.exp(-dt * 10);
    const q = new THREE.Quaternion(), p = V(), s = V();
    b.items.forEach((it, i) => {
      const th = n < 2 ? 0 : spread * Math.sqrt(i + 0.35), a = i * 2.39996 + 0.6;
      const goal = V(Math.sin(th) * Math.sin(a), Math.cos(th), Math.sin(th) * Math.cos(a));
      if (it.dir) it.dir.lerp(goal, k).normalize(); else it.dir = goal;
      const d = it.dir.clone().applyQuaternion(q0);
      const wrong = opts.wrong && opts.wrong.includes(i) ? Math.sin(now / 60) * 0.12 : 0;
      p.copy(base).addScaledVector(d, (LONG + 2.6 * Math.cos(i * 5)) * scale);
      p.y += TIE * scale;
      const tip = p.clone();
      let sc = scale * (n > 9 ? 0.86 : 0.95), size = sc;
      if (it.fly < 1) {
        it.fly = Math.min(1, it.fly + dt / 0.42);
        const t = 1 - (1 - it.fly) * (1 - it.fly);
        const from = this.spots[it.f];
        if (from) {
          p.lerpVectors(V(from.x - this.scroll, from.y + 26, from.z), tip, t);
          p.y += Math.sin(t * Math.PI) * 18;
          p.z += Math.sin(t * Math.PI) * 16;
        }
        size = sc * (0.85 + 0.45 * Math.sin(t * Math.PI));
      }
      q.setFromUnitVectors(UP, d).multiply(new THREE.Quaternion().setFromAxisAngle(UP, it.spin + wrong * 4 + (1 - it.fly) * 5));
      this.put(this.heads[it.f], p, q, s.setScalar(size));
      if (it.fly >= 1) this.put(this.stems, tip, q, s.set(scale, scale * (LONG + 11) / 30, scale));
      if (opts.pick) this.targets.push({ act: ACT.remove + i, at: tip.clone(), w: 7.5 * scale, h: 7.5 * scale, first: true });
    });
    // paper and ribbon pop on with a little bounce
    b.group.position.copy(base).y += TIE * scale;
    b.group.quaternion.copy(q0);
    b.group.scale.setScalar(scale);
    if (src.paper >= 0) b.paper.color.set(PAPERS[src.paper].color);
    if (src.ribbon >= 0) b.ribbon.color.set(RIBBONS[src.ribbon].color);
    b.pw = opts.instant ? (src.paper >= 0 ? 1 : 0) : Math.max(0, Math.min(1, b.pw + (src.paper >= 0 ? dt / 0.4 : -dt / 0.15)));
    b.rw = opts.instant ? (src.ribbon >= 0 ? 1 : 0) : Math.max(0, Math.min(1, b.rw + (src.ribbon >= 0 ? dt / 0.35 : -dt / 0.15)));
    const wide = Math.max(0.72, Math.tan(Math.min(0.95, spread * Math.sqrt(Math.max(0, n - 0.65)) + 0.16)) * 1.18);
    b.wide += (wide - b.wide) * k;
    b.wrap.visible = b.pw > 0.02; b.bow.visible = b.rw > 0.02;
    const e = back(b.pw);
    b.wrap.scale.set(b.wide * e, Math.max(0.01, e), b.wide * e);
    b.wrap.rotation.y = (1 - b.pw) * 2.5;
    b.bow.scale.setScalar(Math.max(0.01, back(b.rw)) * 0.95);
    b.group.visible = b.wrap.visible || b.bow.visible;
    return b;
  }

  put(mesh, p, q, s) {
    if (!mesh || mesh.count >= mesh.instanceMatrix.count) return;
    mesh.setMatrixAt(mesh.count++, this.m4.compose(p, q, s));
  }

  // ---- customers ----
  person(c, world) {
    let p = this.people.get(c.id);
    if (!p) {
      const o = world.order(c.id), h = o.look;
      const mats = {
        skin: classMaterial(SKIN[h % SKIN.length], { roughness: 0.6 }), shirt: classMaterial(SHIRT[(h >> 2) % SHIRT.length], { roughness: 0.75 }),
        hair: classMaterial(o.hair === 2 ? HIJAB[h % HIJAB.length] : o.hair === 3 ? '#cfc8d4' : HAIR[(h >> 3) % HAIR.length], { roughness: 0.7 }),
      };
      const m = this.model('person', mats), hair = this.model(`hair${o.hair}`, mats).root;
      hair.position.copy(m.parts.head.position).negate();
      m.parts.head.add(hair);
      this.root.add(m.root);
      p = { root: m.root, parts: m.parts, x: null };
      this.people.set(c.id, p);
    }
    p.used = true;
    return p;
  }

  update(world, view, core, now) {
    const dt = Math.min(0.05, (now - (this.last || now)) / 1000);
    this.last = now;
    this.m4 = this.m4 || new THREE.Matrix4();
    const anchors = new Map(), P = V(), Q = new THREE.Quaternion(), E = new THREE.Euler(), s1 = V();
    for (const m of this.heads) m.count = 0;
    this.stems.count = 0;
    this.targets = [];
    for (const p of this.people.values()) p.used = false;
    for (const b of this.bouquets.values()) b.used = false;
    const { yT, zT } = this;

    // flowers waiting in their buckets
    this.scroll += (this.goal - this.scroll) * Math.min(1, dt * 9);
    this.shelf.position.x = -this.scroll;
    const seen = this.rect(core).w / this.unit / 2 + CELL;
    const lift = this.lift = this.lift || [];
    this.spots.forEach((sp, i) => {
      const sx = sp.x - this.scroll;
      if (Math.abs(sx) > Math.max(seen, this.width / 2)) return; // slid out of sight
      const hop = this.isPointed(i);
      lift[i] = (lift[i] || 0) + ((this.hover === i || hop ? 1 : 0) - (lift[i] || 0)) * Math.min(1, dt * 12);
      const up = lift[i] * 2.5 + (hop ? Math.abs(Math.sin(now / 220)) * 4 : 0);
      // One big bloom in front, two smaller ones behind it.
      for (let k = 0; k < 3; k++) {
        const x = [0, -7, 7][k], z = [5, -4, -4][k], y = [20, 25, 25.6][k] - (SINK[i] || 0) * (k ? 1 : 1.2);
        E.set(LEAN[i] + Math.sin(now / 1300 + i + k) * 0.03, 0, -x * 0.03 + Math.sin(now / 1700 + i * 2 + k) * 0.03);
        Q.setFromEuler(E);
        P.set(sx + x, sp.y + y + up, sp.z + z);
        this.put(this.stems, P, Q.clone().setFromEuler(new THREE.Euler(0.12, k * 2, -x * 0.02)), s1.set(1, 0.6, 1));
        Q.multiply(new THREE.Quaternion().setFromAxisAngle(UP, k * 2.1 + (k ? i : 0)));
        this.put(this.heads[i], P, Q, s1.setScalar(this.fit[i] * (k ? 0.68 : 1) * (1 + lift[i] * 0.1)));
      }
      this.targets.push({ act: i, at: V(sx, sp.y + 17, sp.z + 4), w: CELL / 2, h: 17 });
    });

    // customers
    const spacing = Math.min(50, (this.width - 14) / Math.max(1, world.slots));
    const size = Math.min(1, spacing / 30);
    const me = world.florists.get(view.myId);
    const at = new Map();
    for (const c of world.customers.values()) {
      const p = this.person(c, world), parts = p.parts;
      const stand = (c.slot - (world.slots - 1) / 2) * spacing;
      const come = Math.max(0, Math.min(1, 1 - (c.t0 - world.time)));
      const go = c.gone ? Math.max(0, 1 - (c.gone - world.time) / 1.1) : 0;
      p.sx = p.sx == null ? stand : p.sx + (stand - p.sx) * Math.min(1, dt * 6);
      const far = this.width / 2 + 60;
      const x = p.sx + (1 - come) * (far - p.sx) - go * go * (far + p.sx);
      const walking = come < 1 || go > 0;
      const st = Math.sin(now / 90 + c.id);
      const joy = c.gone && !go ? Math.abs(Math.sin(now / 150)) * 6 : 0;
      const shake = world.time - c.no < 0.9 && c.no ? Math.sin(now / 55) * 0.35 : 0;
      const mine = me && me.target === c.id && !c.gone;
      p.root.position.set(x, yT + 8 + (walking ? Math.abs(st) * 2 : joy) + (mine ? Math.abs(Math.sin(now / 420)) * 0.8 : 0), zT - 46);
      p.root.scale.setScalar(size);
      p.root.rotation.set(0, walking ? (come < 1 ? -0.9 : -0.9) : 0, walking ? st * 0.06 : 0);
      parts.head.rotation.set(c.gone && !go ? 0.15 : 0.05 + Math.sin(now / 1500 + c.id) * 0.03, shake + Math.sin(now / 2100 + c.id * 2) * 0.12, Math.sin(now / 1800 + c.id) * 0.04);
      const hold = c.got ? -1.35 : 0;
      parts.armL.rotation.set(hold + (walking && !c.got ? st * 0.5 : 0), 0, c.got ? 0.35 : 0);
      parts.armR.rotation.set(hold - (walking && !c.got ? st * 0.5 : 0), 0, c.got ? -0.35 : 0);
      at.set(c.id, V(x, yT + 6, zT - 46));
      if (!walking && !c.gone) this.targets.push({ act: ACT.customer + c.id, at: V(x, yT + 46 * size, zT - 40), w: Math.min(16, spacing / 2), h: 20 * size });
      if (c.got) {
        if (!p.from) {
          // The bouquet travels from the florist's table into their hands.
          const who = [...this.owners].find(([, o]) => o.target === c.id);
          const b = who && this.bouquets.get('p' + who[0]);
          p.from = b && b.base ? { at: b.base, scale: b.scale } : { at: V(0, yT + 2, zT + 4), scale: 1 };
          p.give = 0;
        }
        p.give = Math.min(1, p.give + dt / 0.5);
        const t = p.give * p.give * (3 - 2 * p.give);
        const hand = V(x, p.root.position.y + 5 * size, zT - 46 + 17 * size);
        const base = p.from.at.clone().lerp(hand, t);
        base.y += Math.sin(t * Math.PI) * 16;
        this.drawBouquet('c' + c.id, c.got, base, p.from.scale + (0.5 * size - p.from.scale) * t, dt, now, { instant: true, tilt: 0.3 });
      }
    }

    // bouquets in the making: yours in the middle, the others' in front of their customer
    const perCustomer = new Map();
    this.owners.clear();
    for (const p of world.florists.values()) {
      this.owners.set(p.pid, { target: p.target });
      if (p.pid === view.myId) {
        const r = world.check(p);
        this.drawBouquet('p' + p.pid, p, V(0, yT + 2, zT + 4), 1, dt, now, { fly: true, pick: true, wrong: r ? r.extra : [] });
        anchors.set(p.pid, V(0, yT - 58, zT + 16).add(this.root.position)); // the name sits at the foot of the bouquet
        continue;
      }
      const c = at.get(p.target), k = perCustomer.get(p.target) || 0;
      perCustomer.set(p.target, k + 1);
      const x = (c ? c.x : 0) + (k % 2 ? -1 : 1) * (c && c.x < 0 ? -1 : 1) * (11 + Math.floor(k / 2) * 9);
      const b = this.bouquets.get('p' + p.pid);
      const goal = V(Math.max(-this.width / 2 + 8, Math.min(this.width / 2 - 8, x)), yT + 23.5, zT - 30);
      const base = b && b.base ? b.base.clone().lerp(goal, Math.min(1, dt * 6)) : goal;
      this.drawBouquet('p' + p.pid, p, base, 0.46, dt, now, { fly: true });
      anchors.set(p.pid, base.clone().add(this.root.position).setY(base.y + this.root.position.y - 58));
    }

    for (const m of [...this.heads, this.stems]) { m.instanceMatrix.needsUpdate = true; m.visible = m.count > 0; }
    for (const [list, sel, from] of [[this.papers, me ? me.paper : -1, ACT.paper], [this.ribbons, me ? me.ribbon : -1, ACT.ribbon]]) {
      const w = list.length > 3 ? 10 : 17;
      list.forEach((it, i) => {
        const on = sel === i || this.hover === from + i || this.isPointed(from + i);
        it.k = (it.k || 0) + ((on ? 1 : 0) - (it.k || 0)) * Math.min(1, dt * 12);
        it.o.position.y = it.y0 + it.k * 1.6 + (this.isPointed(from + i) ? Math.abs(Math.sin(now / 220)) * 2.4 : 0);
        this.targets.push({ act: from + i, at: it.at, w, h: 7.4 });
      });
    }
    // tidy up what is gone
    for (const [id, p] of this.people) if (!p.used) { this.root.remove(p.root); this.people.delete(id); }
    for (const [id, b] of this.bouquets) if (!b.used) { this.root.remove(b.group); this.bouquets.delete(id); }

    // floating texts belong to the customer they are about, emotes to the player
    const place = (o, v) => { o.x = v.x + this.root.position.x + world.W / 2; o.y = v.z + this.root.position.z + world.H / 2; o.h = v.y + this.root.position.y; };
    for (const fx of view.fx) if (fx.h == null) place(fx, (at.get(fx.ti) || V(0, yT, zT - 40)).clone().add(V(0, 40, 0)));
    for (const em of view.emotes) if (em.h == null) { const a = anchors.get(em.pid); if (a) { place(em, a.clone().sub(this.root.position)); em.h += 10; } }
    if (!this.thumbs) this.makeThumbs(core);
    return anchors;
  }

  // Little pictures of every flower, paper and ribbon for the order card,
  // taken with the real models: drawn on the game canvas just before a frame.
  makeThumbs(core) {
    const names = this.world.kinds, all = [];
    for (let i = 0; i < names; i++) all.push([i, this.model(`f${i}`, {}, false).root, LEAN[i] > 0.6 ? 0.95 : 0.35]);
    const tint = (c) => ({ tint: classMaterial(c), tintsheet: classMaterial(c, { side: THREE.DoubleSide }) });
    for (let i = 0; i < this.world.papers; i++) {
      all.push([ACT.paper + i, this.model('wrap', tint(PAPERS[i].color), false).root, 0.3]);
      all.push([ACT.ribbon + i, this.model('bow', tint(RIBBONS[i].color), false).root, 0.1]);
    }
    const gl = core.gl, cv = gl.domElement, dpr = gl.getPixelRatio();
    const per = 6, rows = Math.ceil(all.length / per);
    const size = Math.floor(Math.min(cv.width / per, cv.height / rows, 144)); // device pixels
    if (size < 24) return;
    const scene = new THREE.Scene(), sun = new THREE.DirectionalLight('#fff6ec', 2.4);
    sun.position.set(-3, 9, 6);
    scene.add(new THREE.HemisphereLight('#fff4fb', '#ffdccb', 1.7), sun);
    const cam = new THREE.PerspectiveCamera(24, 1, 1, 2000), box = new THREE.Box3(), c = V(), d = V();
    gl.setRenderTarget(null);
    gl.setScissorTest(true);
    all.forEach(([, o, view], i) => {
      scene.add(o);
      box.setFromObject(o); box.getCenter(c);
      const r = box.getSize(d).length() / 2;
      cam.position.copy(c).add(V(0.2, view, 1).normalize().multiplyScalar(r * 4));
      cam.lookAt(c);
      const x = (i % per) * size / dpr, y = Math.floor(i / per) * size / dpr;
      gl.setViewport(x, y, size / dpr, size / dpr);
      gl.setScissor(x, y, size / dpr, size / dpr);
      gl.render(scene, cam);
      scene.remove(o);
    });
    this.thumbs = new Map();
    all.forEach(([act], i) => {
      const out = document.createElement('canvas');
      out.width = out.height = size;
      out.getContext('2d').drawImage(cv, (i % per) * size, cv.height - (Math.floor(i / per) + 1) * size, size, size, 0, 0, size, size);
      this.thumbs.set(act, out.toDataURL());
    });
    gl.setScissorTest(false);
    gl.setViewport(0, 0, core.cw, core.ch);
  }
}
