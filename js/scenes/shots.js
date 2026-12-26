// Weapon effects for "Kabur dari Zombi". Purely visual: hits are decided by
// js/modes/zombie.js. Everything small is a particle in a few instanced
// pools, so even a full crew firing adds only a handful of draw calls.
import * as THREE from '../vendor/three.module.min.js';
import { bombFlight, BOMB_R } from '../modes/zombie.js';

const RAINBOW = ['#ff4d5e', '#ff9a3d', '#ffe14d', '#5fdc7a', '#4fc3ff', '#5f7bff', '#c06bff'];
const cache = new Map();
const col = (c) => { let k = cache.get(c); if (!k) cache.set(c, k = new THREE.Color(c)); return k; };
const pick = (l) => l[(Math.random() * l.length) | 0];
const rnd = (a) => (Math.random() - 0.5) * 2 * a;
const Z = new THREE.Vector3(0, 0, 1);

function mergeBoxes(list) {
  // [w, h, d, x, y, z, rotZ] boxes in one geometry
  const pos = [], nor = [], idx = [];
  for (const [w, h, d, x, y, z, r] of list) {
    const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z).rotateZ(r);
    const base = pos.length / 3;
    pos.push(...g.attributes.position.array);
    nor.push(...g.attributes.normal.array);
    for (const i of g.index.array) idx.push(base + i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

function flakeGeometry() {
  const l = [];
  for (let k = 0; k < 3; k++) l.push([0.22, 2, 0.2, 0, 0, 0, k * Math.PI / 3]);
  for (let k = 0; k < 6; k++) l.push([0.6, 0.18, 0.2, 0, 0.62, 0, k * Math.PI / 3]);
  return mergeBoxes(l);
}

function starGeometry() {
  const s = new THREE.Shape();
  for (let k = 0; k < 10; k++) {
    const r = k % 2 ? 0.45 : 1, a = (k / 10) * Math.PI * 2;
    s[k ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r);
  }
  return new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: false });
}

// A medicine capsule along z: one half white, one half tinted.
function pillGeometry() {
  const g = new THREE.CapsuleGeometry(1, 2, 4, 10).rotateX(Math.PI / 2);
  const p = g.attributes.position, c = [];
  for (let i = 0; i < p.count; i++) c.push(...(p.getZ(i) > 0.01 ? [1, 1, 1] : [0.12, 0.75, 0.42]));
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  return g;
}

class Pool {
  constructor(geo, mat, cap, group) {
    this.mesh = new THREE.InstancedMesh(geo, mat, cap);
    this.mesh.frustumCulled = false;
    this.mesh.setColorAt(0, col('#ffffff'));
    this.mesh.count = 0;
    this.cap = cap;
    this.list = [];
    group.add(this.mesh);
  }
}

export class Shots {
  constructor(group, halfW, halfH) {
    this.group = group;
    this.hw = halfW; this.hh = halfH;
    const basic = (o = {}) => new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false, ...o });
    this.pools = {
      ball: new Pool(new THREE.IcosahedronGeometry(1, 1), basic(), 420, group),
      bubble: new Pool(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.45, roughness: 0.05, depthWrite: false }), 90, group),
      star: new Pool(starGeometry(), basic({ side: THREE.DoubleSide }), 140, group),
      flake: new Pool(flakeGeometry(), basic(), 180, group),
      pill: new Pool(pillGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3 }), 60, group),
    };
    // Frozen zombies stand in a block of ice.
    this.ice = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.92, 1.15, 1, 7), new THREE.MeshStandardMaterial({ color: '#a9e4ff', transparent: true, opacity: 0.42, roughness: 0.08, flatShading: true, depthWrite: false }), 60);
    this.ice.frustumCulled = false;
    this.ice.count = 0;
    group.add(this.ice);
    this.beams = new Map();
    this.bombs = [];
    this.blasts = [];
    this.shake = 0;
    this.ringGeo = new THREE.TorusGeometry(1, 0.05, 6, 40).rotateX(Math.PI / 2);
    this.blobGeo = new THREE.IcosahedronGeometry(1, 2);
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler();
    this.s = new THREE.Vector3(); this.d = new THREE.Vector3();
  }

  // One particle. s0→s1 size, g gravity, stretch along the flight direction,
  // trail(p) every frame, end(p) when it lands.
  add(pool, o) {
    const P = this.pools[pool];
    if (P.list.length >= P.cap) return;
    P.list.push({ g: 0, s0: 3, s1: 0, stretch: 0, spin: 0, a: rnd(3), ...o, max: o.life });
  }

  burst(pool, at, n, colors, speed, size, life, o = {}) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, u = 0.35 + Math.random() * 0.65;
      this.add(pool, {
        p: at.clone(), v: new THREE.Vector3(Math.cos(a) * speed * u, (o.up ?? speed) * (0.4 + Math.random() * 0.8), Math.sin(a) * speed * u),
        g: o.g ?? 500, s0: size * (0.6 + Math.random() * 0.6), s1: o.s1 ?? 0, life: life * (0.7 + Math.random() * 0.5), color: pick(colors), spin: 6,
      });
    }
  }

  // Straight flight from a to b, with a trail and a landing effect.
  projectile(pool, a, b, speed, o) {
    const v = b.clone().sub(a), T = Math.min(0.3, Math.max(0.05, v.length() / speed));
    this.add(pool, { p: a.clone(), v: v.divideScalar(T), life: T, s1: o.s0, ...o });
  }

  // ---- one trigger pull ----
  pistol(a, b) {
    this.flash(a, '#b8ffd9', 7);
    this.projectile('pill', a, b, 2600, {
      s0: 5.6, stretch: 1, color: col('#ffffff'),
      trail: (p) => this.add('ball', { p: p.p.clone(), v: new THREE.Vector3(rnd(20), rnd(20), rnd(20)), s0: 3.6, life: 0.26, color: col('#7ee6b8') }),
      end: (p) => {
        this.burst('ball', p.p, 7, [col('#7ee6b8'), col('#c9ffe4'), col('#4fd08f')], 110, 3.6, 0.35);
        this.add('star', { p: p.p.clone(), v: new THREE.Vector3(0, 30, 0), s0: 13, life: 0.18, color: col('#eafff4') });
      },
    });
  }

  rapid(a, b, n) {
    this.flash(a, n % 2 ? '#fff3b0' : '#ffb84d', 13);
    const to = b.clone().add(new THREE.Vector3(rnd(7), rnd(7), rnd(7)));
    this.projectile('ball', a, to, 2800, {
      s0: 3, stretch: 8, color: col('#ffe45c'),
      end: (p) => {
        this.burst('ball', p.p, 4, [col('#fff3b0'), col('#ffb84d')], 150, 3, 0.22);
        this.add('star', { p: p.p.clone(), v: new THREE.Vector3(), s0: 10, life: 0.09, color: col('#fff3b0') });
      },
    });
    this.projectile('ball', a.clone().add(new THREE.Vector3(n % 2 ? 7 : -7, 0, 0)), to, 2300, { s0: 2.2, stretch: 9, color: col('#ffb84d') });
    // a brass shell hops out of the side
    this.add('ball', { p: a.clone().add(new THREE.Vector3(-8, 0, -16)), v: new THREE.Vector3(-70 - Math.random() * 50, 110 + Math.random() * 50, -30), g: 520, s0: 1.7, s1: 1.7, stretch: 2, life: 0.55, color: col('#e0a83a') });
  }

  // Water fans out in a constant stream while the trigger is held.
  spray(a, yaw, dt, st) {
    st.water = Math.min(8, (st.water || 0) + dt * 130);
    while (st.water >= 1) {
      st.water--;
      const ang = yaw + rnd(0.24), sp = 1150 + Math.random() * 450;
      this.add('ball', {
        p: a.clone(), v: new THREE.Vector3(Math.sin(ang) * sp, 20 + rnd(70), Math.cos(ang) * sp), g: 900,
        s0: 2.4 + Math.random() * 2, s1: 5, stretch: 2.4, life: 0.42 + Math.random() * 0.2,
        color: pick([col('#4fb9ff'), col('#8fd8ff'), col('#d9f4ff')]),
        end: (p) => { if (Math.random() < 0.35) this.splash(p.p, 2); },
      });
    }
  }

  splash(at, n) {
    this.burst('ball', at, n, [col('#8fd8ff'), col('#d9f4ff'), col('#4fb9ff')], 90, 3, 0.32, { up: 130, g: 600 });
  }

  icy(a, b) {
    this.flash(a, '#dff6ff', 7);
    this.projectile('flake', a, b, 1900, {
      s0: 9, color: col('#e8faff'), spin: 22,
      trail: (p) => this.add('flake', { p: p.p.clone(), v: new THREE.Vector3(rnd(30), rnd(25), rnd(30)), g: 60, s0: 3.6, life: 0.4, color: pick([col('#a8e6ff'), col('#ffffff')]), spin: 5 }),
      end: (p) => this.burst('flake', p.p, 10, [col('#ffffff'), col('#a8e6ff'), col('#6fcaff')], 120, 5, 0.5, { g: 260 }),
    });
  }

  flash(a, c, size) {
    this.add('star', { p: a.clone(), v: new THREE.Vector3(), s0: size * 1.5, s1: size * 0.4, life: 0.06, color: col(c) });
  }

  // ---- the rainbow: seven stripes that wave from the blaster down the road ----
  beam(pid, on, a, yaw, now, dt) {
    let b = this.beams.get(pid);
    if (!b) {
      if (!on) return;
      const N = 36, stripes = RAINBOW.length, c = [], idx = [];
      for (let s = 0; s < stripes; s++) {
        const k = col(RAINBOW[s]);
        for (let i = 0; i <= N; i++) c.push(k.r, k.g, k.b, k.r, k.g, k.b);
        for (let i = 0; i < N; i++) { const q = (s * (N + 1) + i) * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(stripes * (N + 1) * 6), 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
      g.setIndex(idx);
      const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.93, depthWrite: false, fog: false }));
      mesh.frustumCulled = false;
      this.group.add(mesh);
      b = { mesh, N, k: 0 };
      this.beams.set(pid, b);
    }
    b.k += ((on ? 1 : 0) - b.k) * Math.min(1, dt * (on ? 16 : 11));
    b.mesh.visible = b.k > 0.03;
    if (!b.mesh.visible) return;
    if (on) { b.a = a.clone(); b.yaw = yaw; }
    const L = 1500, dx = Math.sin(b.yaw), dz = Math.cos(b.yaw), t = now / 1000;
    const pos = b.mesh.geometry.attributes.position, S = RAINBOW.length;
    for (let i = 0; i <= b.N; i++) {
      // more points near the blaster, where the wave is easiest to see
      const u = Math.pow(i / b.N, 1.5), d = u * L * (on ? b.k : 1);
      const half = (4 + 17 * Math.min(1, d / 170)) * b.k * (1 + 0.1 * Math.sin(d / 38 - t * 22));
      const wave = Math.sin(d / 85 - t * 13) * 9 * Math.min(1, d / 200);
      const y = Math.max(26, b.a.y - d * 0.22) + Math.sin(d / 60 - t * 17) * 3;
      const cx = b.a.x + dx * d + dz * wave, cz = b.a.z + dz * d - dx * wave;
      for (let s = 0; s < S; s++) {
        const q = (s * (b.N + 1) + i) * 2;
        for (let e = 0; e < 2; e++) {
          const w = ((s + e) / S * 2 - 1) * half;
          pos.setXYZ(q + e, cx - dz * w, y, cz + dx * w);
        }
      }
    }
    pos.needsUpdate = true;
    if (on && Math.random() < dt * 40) {
      const d = 60 + Math.random() * 800;
      this.add('star', { p: new THREE.Vector3(b.a.x + dx * d + rnd(16), Math.max(26, b.a.y - d * 0.22) + 8, b.a.z + dz * d), v: new THREE.Vector3(rnd(40), 70, 200), s0: 7, life: 0.45, color: Math.random() < 0.4 ? col('#ffffff') : col(pick(RAINBOW)), spin: 8 });
    }
  }

  // ---- the bomb: thrown in an arc, fuse fizzing, then BOOM ----
  throwBomb(from, x, y, model) {
    const to = new THREE.Vector3(x - this.hw, 8, y - this.hh);
    const mark = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color: '#ff5fa2', transparent: true, opacity: 0.8, fog: false }));
    mark.position.set(to.x, 3, to.z);
    this.group.add(model, mark);
    const D = Math.hypot(to.x - from.x, to.z - from.z);
    this.bombs.push({ model, mark, from: from.clone(), to, t: 0, T: bombFlight(D), h: 90 + D * 0.1, spin: 7 + Math.random() * 3 });
  }

  boom(x, y) {
    const at = new THREE.Vector3(x - this.hw, 16, y - this.hh);
    const mk = (geo, c, o) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, fog: false })); m.position.copy(at); this.group.add(m); return m; };
    this.blasts.push({ t: 0, white: mk(this.blobGeo, '#fffbe0', 1), fire: mk(this.blobGeo, '#ff9a3d', 0.9), ring: mk(this.ringGeo, '#ff86c4', 0.95) });
    // a cartoon fireball: fat puffs that swell out and shrink away
    for (let k = 0; k < 22; k++) {
      const a = k * 2.4, d = Math.sqrt(k / 22), hot = d < 0.45;
      this.add('ball', {
        p: at.clone(), v: new THREE.Vector3(Math.cos(a) * 210 * d, (hot ? 190 : 90) + rnd(40), Math.sin(a) * 210 * d), g: 120,
        s0: (hot ? 34 : 25) + rnd(5), s1: 0, life: (hot ? 0.34 : 0.46) + rnd(0.05), color: hot ? pick([col('#fffbe0'), col('#ffe14d')]) : pick([col('#ffb02e'), col('#ff7a2e'), col('#ff5470')]),
      });
    }
    this.burst('ball', at, 14, [col('#ffd84d'), col('#ff9a3d'), col('#ff5f7a')], 330, 7, 0.6, { up: 330, g: 620 });
    this.burst('ball', at, 9, [col('#8d86a3'), col('#b7b0c8')], 90, 15, 0.8, { up: 120, g: -30 });
    this.burst('star', at, 8, [col('#fff3b0'), col('#ffffff')], 300, 10, 0.45, { up: 300 });
    // it is a bubble bomb, after all
    this.burst('bubble', at, 14, [col('#ffc1e6'), col('#c9e8ff'), col('#e6d3ff')], 110, 12, 1.3, { up: 110, g: -40, s1: 9 });
    this.shake = 1;
  }

  update(world, dt, now, night) {
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i];
      b.t += dt;
      const k = Math.min(1, b.t / b.T);
      b.model.position.lerpVectors(b.from, b.to, k);
      b.model.position.y += Math.sin(k * Math.PI) * b.h;
      b.model.rotation.set(b.t * b.spin, b.t * 2, 0);
      const r = BOMB_R * (1.25 - 0.25 * k);
      b.mark.scale.set(r, 14, r);
      b.mark.material.opacity = 0.35 + 0.45 * Math.abs(Math.sin(b.t * (8 + k * 18)));
      if (Math.random() < 0.8) this.add('ball', { p: b.model.position.clone().add(new THREE.Vector3(0, 10, 0)), v: new THREE.Vector3(rnd(45), 50, rnd(45)), g: 200, s0: 3.4, life: 0.28, color: pick([col('#ffe14d'), col('#ff9a3d'), col('#ffffff')]) });
      if (k >= 1) { this.group.remove(b.model, b.mark); b.mark.material.dispose(); this.bombs.splice(i, 1); }
    }
    for (let i = this.blasts.length - 1; i >= 0; i--) {
      const b = this.blasts[i];
      b.t += dt;
      const f = Math.min(1, b.t / 0.16), g = Math.min(1, b.t / 0.2), r = Math.min(1, b.t / 0.42);
      b.white.scale.setScalar(12 + 50 * f); b.white.material.opacity = 1 - f;
      b.fire.scale.setScalar(10 + 62 * Math.sqrt(g)); b.fire.material.opacity = 0.9 * (1 - g);
      b.ring.scale.set(15 + (BOMB_R - 10) * Math.sqrt(r), 110, 15 + (BOMB_R - 10) * Math.sqrt(r)); b.ring.material.opacity = 1 - r;
      if (r >= 1) { for (const m of [b.white, b.fire, b.ring]) { this.group.remove(m); m.material.dispose(); } this.blasts.splice(i, 1); }
    }
    this.shake = Math.max(0, this.shake - dt * 3.6);

    for (const P of Object.values(this.pools)) {
      let n = 0;
      for (let i = P.list.length - 1; i >= 0; i--) {
        const p = P.list[i];
        const step = Math.min(dt, p.life);
        p.life -= dt;
        p.v.y -= p.g * step;
        p.p.addScaledVector(p.v, step);
        if (p.p.y < 2 && p.v.y < 0) { p.p.y = 2; p.v.multiplyScalar(0.3); p.v.y = 0; }
        if (p.trail) p.trail(p);
        if (p.life <= 0) { P.list.splice(i, 1); if (p.end) p.end(p); }
      }
      for (const p of P.list) {
        if (n >= P.cap) break;
        const s = p.s1 + (p.s0 - p.s1) * (p.life / p.max);
        if (p.stretch) {
          this.q.setFromUnitVectors(Z, this.d.copy(p.v).normalize());
          this.s.set(s, s, s * p.stretch);
        } else {
          p.a += p.spin * dt;
          this.q.setFromEuler(this.e.set(0.55, 0, p.a)); // tilted towards the camera
          this.s.setScalar(s);
        }
        P.mesh.setMatrixAt(n, this.m.compose(p.p, this.q, this.s));
        P.mesh.setColorAt(n, p.color);
        n++;
      }
      P.mesh.count = n;
      P.mesh.visible = n > 0;
      P.mesh.instanceMatrix.needsUpdate = true;
      P.mesh.instanceColor.needsUpdate = true;
    }
  }

  iceBlocks(list) {
    let n = 0;
    for (const [x, z, r, id] of list) {
      if (n >= 60) break;
      this.q.setFromEuler(this.e.set(0, id * 1.3, 0));
      this.ice.setMatrixAt(n++, this.m.compose(this.d.set(x, r * 1.4, z), this.q, this.s.set(r * 1.15, r * 2.8, r * 1.15)));
    }
    this.ice.count = n;
    this.ice.visible = n > 0;
    this.ice.instanceMatrix.needsUpdate = true;
  }
}
