// 3D view for "Babat Rumput": a fenced back garden full of tall grass,
// trees, garden gnomes, flower beds and a pond. Each player rides a tiny
// lawn mower; the camera follows close behind your own.
import * as THREE from '../vendor/three.module.min.js';
import { toyMaterial } from '../render3d.js';
import { CELL, MOWER_R } from '../modes/mow.js';
import { mulberry32 } from '../levels.js';

const TALL = new THREE.Color('#4fae4a');
const THICK = new THREE.Color('#2f8a3a');
const CUT = new THREE.Color('#a8e08c');

// One tuft of grass: a few thin blades around the centre (double-sided).
function tuftGeometry() {
  const pos = [];
  const blades = 6;
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2 + i;
    const ox = Math.cos(a) * 4, oz = Math.sin(a) * 4;
    const nx = -Math.sin(a) * 1.6, nz = Math.cos(a) * 1.6;
    const tx = ox * 1.6, tz = oz * 1.6;
    pos.push(ox - nx, 0, oz - nz, ox + nx, 0, oz + nz, tx, 18, tz);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

function lawnTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#a3dc86'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#93d27a'; g.fillRect(0, 64, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class MowScene {
  build(world, core) {
    const g = core.levelGroup;
    const { W, H, cols, rows, pad } = world;
    this.world = world;
    const X = (x) => x - W / 2, Z = (y) => y - H / 2;
    this.X = X; this.Z = Z;

    // Garden ground (mown-stripe lawn) and the outside grass verge
    const tex = lawnTexture();
    tex.repeat.set(1, rows / 4);
    const lawn = new THREE.Mesh(new THREE.PlaneGeometry(cols * CELL, rows * CELL), new THREE.MeshStandardMaterial({ map: tex, roughness: 1 }));
    lawn.rotation.x = -Math.PI / 2;
    lawn.position.set(0, 0, 0);
    lawn.receiveShadow = true;
    const verge = new THREE.Mesh(new THREE.PlaneGeometry(W + 900, H + 900), new THREE.MeshStandardMaterial({ color: '#7cc46c', roughness: 1 }));
    verge.rotation.x = -Math.PI / 2;
    verge.position.y = -0.6;
    verge.receiveShadow = true;
    g.add(lawn, verge);

    // Wooden fence around the lawn
    const wood = toyMaterial('#e8b98a', { clearcoat: 0.1 });
    const postGeo = new THREE.BoxGeometry(6, 34, 6);
    const edges = [[pad, pad, W - pad, pad], [W - pad, pad, W - pad, H - pad], [W - pad, H - pad, pad, H - pad], [pad, H - pad, pad, pad]];
    for (const [ax, ay, bx, by] of edges) {
      const len = Math.hypot(bx - ax, by - ay);
      const n = Math.max(2, Math.round(len / 50));
      for (let i = 0; i <= n; i++) {
        const post = new THREE.Mesh(postGeo, wood);
        post.position.set(X(ax + (bx - ax) * i / n), 17, Z(ay + (by - ay) * i / n));
        post.castShadow = true;
        g.add(post);
      }
      for (const h of [12, 26]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 4, 3), wood);
        rail.position.set(X((ax + bx) / 2), h, Z((ay + by) / 2));
        rail.rotation.y = -Math.atan2(by - ay, bx - ax);
        rail.castShadow = true;
        g.add(rail);
      }
    }

    // The house behind the patio
    const house = new THREE.Group();
    const wall = new THREE.Mesh(new THREE.BoxGeometry(420, 150, 120), toyMaterial('#ffe3d1', { clearcoat: 0.1 }));
    wall.position.y = 75;
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 260, 90, 4, 1).rotateY(Math.PI / 4), toyMaterial('#ff8f8f'));
    roof.scale.set(1.15, 1, 0.55);
    roof.position.y = 195;
    const door = new THREE.Mesh(new THREE.BoxGeometry(46, 80, 4), toyMaterial('#b07a52'));
    door.position.set(0, 40, -61);
    house.add(wall, roof, door);
    for (const s of [-1, 1]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(56, 44, 4), toyMaterial('#9fd8ff', { roughness: 0.1 }));
      win.position.set(s * 120, 85, -61);
      house.add(win);
    }
    house.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    house.position.set(0, 0, Z(H) + 70);
    this.house = house;
    const patio = new THREE.Mesh(new THREE.BoxGeometry(world.patio.w, 3, world.patio.h), toyMaterial('#e6d3c0', { clearcoat: 0 }));
    patio.position.set(X(world.patio.x + world.patio.w / 2), 1.5, Z(world.patio.y + world.patio.h / 2));
    patio.receiveShadow = true;
    g.add(house, patio);

    // Garden things to steer around
    const leafMat = toyMaterial('#5fc46a', { clearcoat: 0.2 });
    const blossom = toyMaterial('#ffb3c8', { clearcoat: 0.2 });
    const trunkMat = toyMaterial('#a97c50', { clearcoat: 0 });
    const flowerCols = ['#ff6f91', '#ffd84d', '#c28bff', '#ff9a4d', '#ffffff'].map((c) => toyMaterial(c));
    world.obs.forEach((o, i) => {
      const grp = new THREE.Group();
      if (o.t === 'tree') {
        const t = new THREE.Mesh(new THREE.CylinderGeometry(o.r * 0.3, o.r * 0.38, 46, 10), trunkMat);
        t.position.y = 23;
        const crown = new THREE.Mesh(new THREE.SphereGeometry(o.r * 1.7, 16, 12), i % 3 === 0 ? blossom : leafMat);
        crown.position.y = 46 + o.r * 1.2;
        grp.add(t, crown);
        grp.position.set(X(o.x), 0, Z(o.y));
      } else if (o.t === 'gnome') {
        const body = new THREE.Mesh(new THREE.CylinderGeometry(7, 10, 16, 12), toyMaterial('#4f7cff'));
        body.position.y = 8;
        const face = new THREE.Mesh(new THREE.SphereGeometry(6, 12, 10), toyMaterial('#ffd9b8'));
        face.position.y = 20;
        const beard = new THREE.Mesh(new THREE.ConeGeometry(6, 10, 10), toyMaterial('#ffffff'));
        beard.position.set(0, 15, -3); beard.rotation.x = Math.PI;
        const hat = new THREE.Mesh(new THREE.ConeGeometry(7, 18, 12), toyMaterial('#ff4d6d'));
        hat.position.y = 32;
        grp.add(body, face, beard, hat);
        grp.position.set(X(o.x), 0, Z(o.y));
      } else if (o.t === 'bed') {
        const box = new THREE.Mesh(new THREE.BoxGeometry(o.w, 10, o.h), toyMaterial('#c98f5f', { clearcoat: 0 }));
        box.position.y = 5;
        const soil = new THREE.Mesh(new THREE.BoxGeometry(o.w - 8, 2, o.h - 8), toyMaterial('#7a5238', { clearcoat: 0 }));
        soil.position.y = 10;
        grp.add(box, soil);
        const rng = mulberry32(i * 97 + 5);
        for (let k = 0; k < Math.round(o.w * o.h / 300); k++) {
          const f = new THREE.Mesh(new THREE.SphereGeometry(4 + rng() * 2, 8, 6), flowerCols[Math.floor(rng() * flowerCols.length)]);
          f.position.set((rng() - 0.5) * (o.w - 14), 15 + rng() * 4, (rng() - 0.5) * (o.h - 14));
          grp.add(f);
        }
        grp.position.set(X(o.x + o.w / 2), 0, Z(o.y + o.h / 2));
      } else if (o.t === 'pond') {
        const water = new THREE.Mesh(new THREE.CylinderGeometry(o.r, o.r, 2, 32), new THREE.MeshStandardMaterial({ color: '#5ec8ff', roughness: 0.15, metalness: 0.1 }));
        water.position.y = 1;
        const rim = new THREE.Mesh(new THREE.TorusGeometry(o.r, 5, 8, 32).rotateX(Math.PI / 2), toyMaterial('#d8d2c8', { clearcoat: 0 }));
        rim.position.y = 3;
        grp.add(water, rim);
        for (let k = 0; k < 3; k++) {
          const pad2 = new THREE.Mesh(new THREE.CylinderGeometry(8, 8, 1, 12), toyMaterial('#4caf50'));
          pad2.position.set(Math.cos(k * 2.1) * o.r * 0.5, 2.6, Math.sin(k * 2.1) * o.r * 0.5);
          grp.add(pad2);
        }
        grp.position.set(X(o.x), 0, Z(o.y));
      }
      grp.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
      g.add(grp);
    });

    // Grass: one tuft per cell, tall / thick / cut shown by height and colour
    const count = cols * rows;
    const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', side: THREE.DoubleSide, roughness: 0.9 });
    this.grassMesh = new THREE.InstancedMesh(tuftGeometry(), mat, count);
    this.grassMesh.frustumCulled = false;
    this.grassMesh.receiveShadow = true;
    this.jit = new Float32Array(count * 3);
    const rng = mulberry32(world.def.seed);
    for (let i = 0; i < count; i++) { this.jit[i * 3] = (rng() - 0.5) * 8; this.jit[i * 3 + 1] = (rng() - 0.5) * 8; this.jit[i * 3 + 2] = rng() * 6.28; }
    this.shown = new Uint8Array(count).fill(255);
    this.m4 = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.sc = new THREE.Vector3();
    this.p = new THREE.Vector3();
    g.add(this.grassMesh);
    this.syncGrass(world, true);

    this.mowers = new Map();
    this.bits = [];
    this.bitPool = [];
    this.bitGeo = new THREE.BoxGeometry(2.5, 1, 4);
    this.bitMat = new THREE.MeshBasicMaterial({ color: '#7fd06a' });
    this.camP = null;
  }

  syncGrass(world, all) {
    const { cols, pad } = world;
    let dirty = false;
    for (let i = 0; i < world.grass.length; i++) {
      const g = world.grass[i];
      if (!all && this.shown[i] === g) continue;
      this.shown[i] = g;
      dirty = true;
      const c = i % cols, r = Math.floor(i / cols);
      const x = pad + (c + 0.5) * CELL + this.jit[i * 3], y = pad + (r + 0.5) * CELL + this.jit[i * 3 + 1];
      const h = g === 9 ? 0.001 : g === 0 ? 0.16 : g === 2 ? 1.55 : 1;
      this.p.set(this.X(x), 0, this.Z(y));
      this.q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.jit[i * 3 + 2]);
      this.sc.set(g === 2 ? 1.25 : 1, h, g === 2 ? 1.25 : 1);
      this.m4.compose(this.p, this.q, this.sc);
      this.grassMesh.setMatrixAt(i, this.m4);
      this.grassMesh.setColorAt(i, g === 0 ? CUT : g === 2 ? THICK : TALL);
    }
    if (dirty) {
      this.grassMesh.instanceMatrix.needsUpdate = true;
      if (this.grassMesh.instanceColor) this.grassMesh.instanceColor.needsUpdate = true;
    }
  }

  mower(pid, color, core) {
    let o = this.mowers.get(pid);
    if (o && o.color === color) return o;
    const grp = new THREE.Group();
    const paint = toyMaterial(color);
    const dark = toyMaterial('#3b3f55', { clearcoat: 0.2 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(26, 12, 36), paint);
    body.position.y = 12;
    const hood = new THREE.Mesh(new THREE.BoxGeometry(22, 8, 14), paint);
    hood.position.set(0, 20, 11);
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(19, 19, 5, 20), dark);
    deck.position.set(0, 5, 6);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(16, 4, 12), dark);
    seat.position.set(0, 21, -8);
    const wheelGeo = new THREE.CylinderGeometry(6, 6, 5, 12).rotateZ(Math.PI / 2);
    for (const [x, z] of [[-14, 12], [14, 12], [-15, -12], [15, -12]]) {
      const w = new THREE.Mesh(wheelGeo, dark);
      w.position.set(x, 6, z);
      grp.add(w);
    }
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(5, 1.2, 6, 14).rotateX(-0.9), dark);
    wheel.position.set(0, 30, 6);
    // Chibi driver
    const shirt = new THREE.Mesh(new THREE.CapsuleGeometry(6, 8, 4, 8), toyMaterial('#ffffff'));
    shirt.position.set(0, 31, -8);
    const head = new THREE.Mesh(new THREE.SphereGeometry(7, 12, 10), toyMaterial('#ffd9b8'));
    head.position.set(0, 46, -8);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 7.5, 4, 12), paint);
    cap.position.set(0, 51, -8);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(10, 1.4, 7), paint);
    brim.position.set(0, 49.5, -1);
    grp.add(body, hood, deck, seat, wheel, shirt, head, cap, brim);
    grp.traverse((m) => { if (m.isMesh) m.castShadow = true; });
    core.levelGroup.add(grp);
    o = { color, grp };
    this.mowers.set(pid, o);
    return o;
  }

  controlsCamera(world, view, core, now) {
    const me = world.mowers.get(view.myId);
    const dt = Math.min(0.1, (now - (this.lastCamT || now)) / 1000);
    this.lastCamT = now;
    if ((view.golf && view.golf.overview) || !me) { this.camP = null; return false; }
    core.setFov(55);
    const a = me.ra;
    const dx = Math.cos(a), dz = Math.sin(a);
    const bx = this.X(me.rx), bz = this.Z(me.ry);
    // Close third-person view from behind the mower.
    const wantP = new THREE.Vector3(bx - dx * 150, 115, bz - dz * 150);
    const wantL = new THREE.Vector3(bx + dx * 130, 0, bz + dz * 130);
    if (!this.camP) { this.camP = wantP.clone(); this.camL = wantL.clone(); }
    const k = 1 - Math.exp(-dt * 6);
    this.camP.lerp(wantP, k);
    this.camL.lerp(wantL, k);
    core.camera.position.copy(this.camP);
    core.camera.lookAt(this.camL);
    core.camera.updateMatrixWorld();
    return true;
  }

  update(world, view, core, now) {
    const dt = Math.min(0.05, (now - (this.lastT || now)) / 1000);
    this.lastT = now;
    this.syncGrass(world, false);
    // The house would hide the bottom of the lawn in the whole-garden view.
    this.house.visible = !(view.golf && view.golf.overview);
    const colors = new Map(view.tools.map((t) => [t.pid, t]));
    const anchors = new Map();
    const seen = new Set();
    for (const m of world.mowers.values()) {
      const t = colors.get(m.pid);
      if (!t) continue;
      const o = this.mower(m.pid, t.color, core);
      seen.add(m.pid);
      const rumble = Math.abs(m.v) > 8 ? Math.sin(now / 30 + m.pid) * 0.8 : 0;
      o.grp.position.set(this.X(m.rx), rumble * 0.5, this.Z(m.ry));
      // The mower model faces +z; turn it to its heading.
      o.grp.rotation.y = Math.PI / 2 - m.ra;
      anchors.set(m.pid, new THREE.Vector3(this.X(m.rx), 50, this.Z(m.ry)));
      // Grass clippings fly out the side while cutting.
      if (m.cutting && Math.random() < 0.7) {
        const b = this.bitPool.pop() || new THREE.Mesh(this.bitGeo, this.bitMat);
        const side = Math.random() < 0.5 ? -1 : 1;
        b.position.set(this.X(m.rx) - Math.sin(m.ra) * 18 * side, 6, this.Z(m.ry) + Math.cos(m.ra) * 18 * side);
        core.levelGroup.add(b);
        this.bits.push({ b, life: 0.5, v: new THREE.Vector3(-Math.sin(m.ra) * 60 * side + (Math.random() - 0.5) * 30, 70 + Math.random() * 40, Math.cos(m.ra) * 60 * side + (Math.random() - 0.5) * 30) });
      }
    }
    for (const [pid, o] of this.mowers) o.grp.visible = seen.has(pid);
    for (let i = this.bits.length - 1; i >= 0; i--) {
      const it = this.bits[i];
      it.life -= dt;
      it.v.y -= 300 * dt;
      it.b.position.addScaledVector(it.v, dt);
      it.b.rotation.x += dt * 10;
      if (it.life <= 0) { core.levelGroup.remove(it.b); this.bitPool.push(it.b); this.bits.splice(i, 1); }
    }
    return anchors;
  }
}

export { MOWER_R };
