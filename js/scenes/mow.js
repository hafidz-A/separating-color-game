// 3D view for "Babat Rumput": a fenced back garden full of tall grass,
// trees, garden gnomes, flower beds and a pond. Each player rides a tiny
// lawn mower; the camera follows close behind your own.
import * as THREE from '../vendor/three.module.min.js';
import { toyMaterial } from '../render3d.js';
import { CELL, MOWER_R } from '../modes/mow.js';
import { mulberry32 } from '../levels.js';
import { classMaterial, makeInstanced, makeModel, usePack } from '../models.js';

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
    this.hd = usePack('mow', world, core); // Blender models, or the simple shapes below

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
    const posts = [];
    const edges = [[pad, pad, W - pad, pad], [W - pad, pad, W - pad, H - pad], [W - pad, H - pad, pad, H - pad], [pad, H - pad, pad, pad]];
    for (const [ax, ay, bx, by] of edges) {
      const len = Math.hypot(bx - ax, by - ay);
      const n = Math.max(2, Math.round(len / 50));
      for (let i = 0; i <= n; i++) {
        if (this.hd) { if (i < n) posts.push([X(ax + (bx - ax) * i / n), Z(ay + (by - ay) * i / n)]); continue; }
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

    if (this.hd) {
      const inst = makeInstanced('mow', 'post', posts.length);
      const m4 = new THREE.Matrix4();
      posts.forEach(([x, z], i) => { m4.makeTranslation(x, 0, z); for (const m of Object.values(inst.meshes)) m.setMatrixAt(i, m4); });
      g.add(inst.group);
    }

    // The house behind the patio
    const house = new THREE.Group();
    if (this.hd) {
      const v = makeModel('mow', 'villa').root;
      v.rotation.y = Math.PI; // its door opens onto the patio
      house.add(v);
    } else this.simpleHouse(house);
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
    this.giftMeshes = new Map();
    this.gnomes = new Map();
    this.ducks = [];
    this.hdLeaf = [classMaterial('#5fc46a', { roughness: 0.8 }), classMaterial('#ffb3c8', { roughness: 0.8 })];
    const flowers = [];
    const giftBox = toyMaterial('#ff5d8f');
    const ribbon = toyMaterial('#ffd84d');
    world.obs.forEach((o, i) => {
      if (this.hd) { g.add(this.gardenThing(o, i, flowers)); return; }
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
        // A floating gift (a cow inside!) while the gnome still has one.
        const gift = new THREE.Group();
        const box = new THREE.Mesh(new THREE.BoxGeometry(14, 12, 14), giftBox);
        const r1 = new THREE.Mesh(new THREE.BoxGeometry(15, 12.5, 3), ribbon);
        const r2 = new THREE.Mesh(new THREE.BoxGeometry(3, 12.5, 15), ribbon);
        const bow = new THREE.Mesh(new THREE.TorusGeometry(3, 1.2, 6, 12), ribbon);
        bow.position.y = 8;
        gift.add(box, r1, r2, bow);
        gift.position.y = 56;
        grp.add(gift);
        this.giftMeshes.set(i, gift);
        this.gnomes.set(i, { grp });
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

    if (flowers.length) {
      const inst = makeInstanced('mow', 'flower', flowers.length, { petal: classMaterial('#ffffff', { roughness: 0.7 }) });
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
      const cols5 = ['#ff6f91', '#ffd84d', '#c28bff', '#ff9a4d', '#ffffff'].map((c) => new THREE.Color(c));
      flowers.forEach(([x, y, z, a, s, c], i) => {
        m4.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(up, a), new THREE.Vector3(s, s, s));
        for (const m of Object.values(inst.meshes)) m.setMatrixAt(i, m4);
        inst.meshes.petal.setColorAt(i, cols5[c]);
      });
      g.add(inst.group);
    }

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
    this.boostMeshes = new Map();
    const bolt = new THREE.Shape();
    bolt.moveTo(2, 14); bolt.lineTo(-7, 0); bolt.lineTo(-1, 0); bolt.lineTo(-4, -14); bolt.lineTo(7, 2); bolt.lineTo(1, 2); bolt.closePath();
    this.boltGeo = new THREE.ExtrudeGeometry(bolt, { depth: 3, bevelEnabled: true, bevelThickness: 1, bevelSize: 1, bevelSegments: 2 });
    this.boltGeo.center();
    this.boltMat = new THREE.MeshStandardMaterial({ color: '#ffd84d', emissive: '#ffb300', emissiveIntensity: 0.6 });
    this.glowMat = new THREE.MeshBasicMaterial({ color: '#fff1a8', transparent: true, opacity: 0.6 });
    this.sparkMat = new THREE.MeshBasicMaterial({ color: '#ffe066' });
    this.cows = new Map();
    this.cowMats = { white: toyMaterial('#ffffff'), black: toyMaterial('#2c2c3a', { clearcoat: 0.2 }), pink: toyMaterial('#ffb3c8'), horn: toyMaterial('#fff3d6') };
    this.bits = [];
    this.bitPool = [];
    this.bitGeo = new THREE.BoxGeometry(2.5, 1, 4);
    this.bitMat = new THREE.MeshBasicMaterial({ color: '#7fd06a' });
    this.camP = null;
  }

  // Fallback shape for when the Blender models can't be loaded.
  simpleHouse(house) {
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
  }

  // One garden thing from the Blender pack. Flowers are gathered in
  // `flowers` and drawn together afterwards.
  gardenThing(o, i, flowers) {
    const { X, Z } = this;
    const grp = new THREE.Group();
    grp.position.set(X(o.x), 0, Z(o.y));
    if (o.t === 'tree') {
      const t = makeModel('mow', 'tree', { leaf: i % 3 === 0 ? this.hdLeaf[1] : this.hdLeaf[0] }).root;
      t.scale.setScalar(o.r / 20);
      t.rotation.y = i * 1.9;
      grp.add(t);
    } else if (o.t === 'gnome') {
      const gnome = makeModel('mow', 'gnome');
      grp.add(gnome.root);
      this.gnomes.set(i, { grp, parts: gnome.parts });
      const gift = makeModel('mow', 'gift').root;
      grp.add(gift);
      this.giftMeshes.set(i, gift);
    } else if (o.t === 'bed') {
      grp.position.set(X(o.x + o.w / 2), 0, Z(o.y + o.h / 2));
      const wood = toyMaterial('#c98f5f', { clearcoat: 0 });
      const soil = new THREE.Mesh(new THREE.BoxGeometry(o.w - 8, 2, o.h - 8), toyMaterial('#7a5238', { clearcoat: 0 }));
      soil.position.y = 8;
      soil.receiveShadow = true;
      grp.add(soil);
      for (const [x, z, w, d] of [[0, -o.h / 2 + 3, o.w, 6], [0, o.h / 2 - 3, o.w, 6], [-o.w / 2 + 3, 0, 6, o.h], [o.w / 2 - 3, 0, 6, o.h]]) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, 12, d), wood);
        b.position.set(x, 6, z);
        b.castShadow = b.receiveShadow = true;
        grp.add(b);
      }
      const rng = mulberry32(i * 97 + 5);
      for (let k = 0; k < Math.min(60, Math.round(o.w * o.h / 190)); k++) {
        flowers.push([grp.position.x + (rng() - 0.5) * (o.w - 20), 8, grp.position.z + (rng() - 0.5) * (o.h - 20), rng() * 6.28, 0.95 + rng() * 0.5, Math.floor(rng() * 5)]);
      }
    } else if (o.t === 'pond') {
      const water = new THREE.Mesh(new THREE.CylinderGeometry(o.r, o.r, 2, 32), new THREE.MeshStandardMaterial({ color: '#5ec8ff', roughness: 0.15, metalness: 0.1 }));
      water.position.y = 1;
      water.receiveShadow = true;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(o.r, 5, 8, 32).rotateX(Math.PI / 2), toyMaterial('#d8d2c8', { clearcoat: 0 }));
      rim.position.y = 3;
      rim.castShadow = rim.receiveShadow = true;
      grp.add(water, rim);
      for (let k = 0; k < 3; k++) {
        const lily = makeModel('mow', 'lily').root;
        lily.position.set(Math.cos(k * 2.1) * o.r * 0.68, 2.2, Math.sin(k * 2.1) * o.r * 0.68);
        lily.rotation.y = k * 2;
        grp.add(lily);
      }
      const duck = makeModel('mow', 'duck').root;
      duck.scale.setScalar(Math.min(1, o.r / 45));
      grp.add(duck);
      this.ducks.push({ duck, r: o.r * 0.32 });
    }
    return grp;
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
    if (o) core.levelGroup.remove(o.grp);
    if (this.hd) {
      const m = makeModel('mow', 'mower', { tint: classMaterial(color, { roughness: 0.35 }) });
      for (const k of ['wheel0', 'wheel1']) m.parts[k].rotation.order = 'YXZ';
      core.levelGroup.add(m.root);
      o = { color, grp: m.root, parts: m.parts, roll: 0, turn: 0, a: null };
      this.mowers.set(pid, o);
      return o;
    }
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

  cow(c, color, core) {
    let o = this.cows.get(c.id);
    if (o) return o;
    if (this.hd) {
      const m = makeModel('mow', 'cow', { tint: classMaterial(color) });
      core.levelGroup.add(m.root);
      o = { grp: m.root, head: m.parts.head, legs: [0, 1, 2, 3].map((i) => m.parts[`leg${i}`]), tail: m.parts.tail };
      this.cows.set(c.id, o);
      return o;
    }
    const M = this.cowMats;
    const grp = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(26, 18, 40), M.white);
    body.position.y = 22;
    const spots = [[-13.2, 25, 4, 9], [13.2, 20, -8, 7], [-13.2, 18, -12, 6], [0, 31.2, -4, 8]];
    for (const [x, y, z, r] of spots) {
      const sp = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), M.black);
      sp.scale.set(x ? 0.25 : 1, x ? 1 : 0.25, 1);
      sp.position.set(x, y, z);
      grp.add(sp);
    }
    const head = new THREE.Group();
    const skull = new THREE.Mesh(new THREE.BoxGeometry(16, 15, 16), M.white);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(14, 8, 6), M.pink);
    snout.position.set(0, -3, 9);
    head.add(skull, snout);
    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(2, 7, 8), M.horn);
      horn.position.set(s * 5, 10, -2);
      const ear = new THREE.Mesh(new THREE.BoxGeometry(7, 3, 4), M.white);
      ear.position.set(s * 10, 4, -2);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(1.8, 8, 6), M.black);
      eye.position.set(s * 4, 3, 8.2);
      head.add(horn, ear, eye);
    }
    head.position.set(0, 30, 24);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(9, 2, 6, 16), toyMaterial(color));
    collar.position.set(0, 26, 17);
    const bell = new THREE.Mesh(new THREE.SphereGeometry(3, 8, 6), toyMaterial('#ffd84d'));
    bell.position.set(0, 18, 21);
    const legs = [];
    for (const [x, z] of [[-9, 13], [9, 13], [-9, -13], [9, -13]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 14, 8), M.white);
      leg.geometry.translate(0, -7, 0);
      leg.position.set(x, 14, z);
      const hoof = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 3, 8), M.black);
      hoof.position.y = -13;
      leg.add(hoof);
      grp.add(leg);
      legs.push(leg);
    }
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 14, 6), M.white);
    tail.position.set(0, 24, -22); tail.rotation.x = 0.5;
    grp.add(body, head, collar, bell, tail);
    grp.traverse((m) => { if (m.isMesh) m.castShadow = true; });
    core.levelGroup.add(grp);
    o = { grp, head, legs, collar };
    this.cows.set(c.id, o);
    return o;
  }

  // Wheels roll and steer, the driver leans into the turn.
  driveMower(o, m, dt, now) {
    const P = o.parts;
    let da = o.a == null ? 0 : m.ra - o.a;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    o.a = m.ra;
    const rate = dt > 0 ? Math.max(-1, Math.min(1, da / dt / 2.6)) : 0;
    o.turn += (rate - o.turn) * Math.min(1, dt * 10);
    o.roll = (o.roll + (m.v || 0) * dt) % 1e4;
    const steer = -o.turn * 0.5 * (m.v < 0 ? -1 : 1);
    P.wheel0.rotation.set(o.roll / 6, steer, 0);
    P.wheel1.rotation.set(o.roll / 6, steer, 0);
    P.wheel2.rotation.x = P.wheel3.rotation.x = o.roll / 8.4;
    P.driver.rotation.z = o.turn * 0.12;
    P.head.rotation.set(0, steer * 0.8, o.turn * 0.12);
    P.head.position.y = 35 + (Math.abs(m.v) > 8 ? Math.sin(now / 45 + m.pid) * 0.35 : Math.sin(now / 600) * 0.3);
  }

  // Gnomes waddle about, arms up under their gift; without one they swing
  // their arms, or wave while standing still.
  walkGnome(o, g, hasGift, dt, now) {
    o.k = (o.k || 0) + ((g.walk ? 1 : 0) - (o.k || 0)) * Math.min(1, dt * 9);
    o.t = (o.t || g.i * 2) + dt * (g.walk === 2 ? 20 : 10.5);
    const s = Math.sin(o.t) * o.k;
    o.grp.position.set(this.X(g.rx), Math.abs(Math.cos(o.t)) * o.k * 2.6, this.Z(g.ry));
    // The simple fallback gnome faces the other way.
    o.grp.rotation.set(0, Math.PI / 2 - g.ra + (o.parts ? 0 : Math.PI), s * 0.09);
    const P = o.parts;
    if (!P) return;
    P.legL.rotation.x = s * 0.75;
    P.legR.rotation.x = -s * 0.75;
    P.head.rotation.set(0, (1 - o.k) * Math.sin(now / 700 + g.i) * 0.55, -s * 0.08);
    const up = o.up = (o.up ?? 1) + ((hasGift ? 1 : 0) - (o.up ?? 1)) * Math.min(1, dt * 7);
    const wave = (1 - o.k) * (1 - up);
    P.armL.rotation.x = (1 - up) * 2.5 + s * 0.7 * (1 - up);
    P.armR.rotation.x = (1 - up) * 2.5 * (1 - wave) - s * 0.7 * (1 - up);
    P.armR.rotation.z = wave * Math.sin(now / 130) * 0.35;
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
    // Upright phones look down more, which lifts the mower above the arrow pad.
    const ahead = core.ch > core.cw ? 15 : 130;
    const wantL = new THREE.Vector3(bx + dx * ahead, 0, bz + dz * ahead);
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
    // Close behind a mower on the patio the camera sits inside the house, so
    // hide it then too (it is behind the camera's back anyway).
    this.house.visible = !(view.golf && view.golf.overview) && core.camera.position.z < this.house.position.z - 102;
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
      if (o.parts) this.driveMower(o, m, dt, now);
      anchors.set(m.pid, new THREE.Vector3(this.X(m.rx), 50, this.Z(m.ry)));
      // Grass clippings fly out the side while cutting.
      if (m.cutting && Math.random() < 0.7) {
        const b = this.bitPool.pop() || new THREE.Mesh(this.bitGeo, this.bitMat);
        b.material = this.bitMat;
        const side = Math.random() < 0.5 ? -1 : 1;
        b.position.set(this.X(m.rx) - Math.sin(m.ra) * 18 * side, 6, this.Z(m.ry) + Math.cos(m.ra) * 18 * side);
        core.levelGroup.add(b);
        this.bits.push({ b, life: 0.5, v: new THREE.Vector3(-Math.sin(m.ra) * 60 * side + (Math.random() - 0.5) * 30, 70 + Math.random() * 40, Math.cos(m.ra) * 60 * side + (Math.random() - 0.5) * 30) });
      }
    }
    for (const [pid, o] of this.mowers) o.grp.visible = seen.has(pid);

    // ⚡ pickups spin and glow.
    const seenB = new Set();
    for (const b of world.boosts.values()) {
      let o = this.boostMeshes.get(b.id);
      if (!o) {
        const grp = new THREE.Group();
        const boltM = new THREE.Mesh(this.boltGeo, this.boltMat);
        boltM.scale.setScalar(1.3);
        boltM.castShadow = true;
        const ring = new THREE.Mesh(new THREE.TorusGeometry(18, 2.5, 8, 24).rotateX(Math.PI / 2), this.glowMat);
        ring.position.y = -24;
        grp.add(boltM, ring);
        core.levelGroup.add(grp);
        o = { grp, bolt: boltM };
        this.boostMeshes.set(b.id, o);
      }
      seenB.add(b.id);
      o.grp.position.set(this.X(b.x), 30 + Math.sin(now / 250 + b.id) * 4, this.Z(b.y));
      o.bolt.rotation.y = now / 300;
    }
    for (const [id, o] of this.boostMeshes) if (!seenB.has(id)) { core.levelGroup.remove(o.grp); this.boostMeshes.delete(id); }
    // Boosted mowers leave a sparkly yellow trail.
    for (const m of world.mowers.values()) {
      const boosted = (m.boostLeft ?? (m.boost - world.time)) > 0;
      if (!boosted || Math.random() > 0.6) continue;
      const b = this.bitPool.pop() || new THREE.Mesh(this.bitGeo, this.bitMat);
      b.material = this.sparkMat;
      b.position.set(this.X(m.rx) - Math.cos(m.ra) * 20, 8, this.Z(m.ry) - Math.sin(m.ra) * 20);
      core.levelGroup.add(b);
      this.bits.push({ b, life: 0.4, v: new THREE.Vector3((Math.random() - 0.5) * 40, 50, (Math.random() - 0.5) * 40) });
    }

    for (const g of world.gnomes.values()) {
      const o = this.gnomes.get(g.i);
      if (o) this.walkGnome(o, g, world.gifts.has(g.i), dt, now);
    }
    // Gifts on gnomes bob and spin until someone collects them.
    for (const [i, gift] of this.giftMeshes) {
      gift.visible = world.gifts.has(i);
      gift.position.y = (this.hd ? 64 : 56) + Math.sin(now / 300 + i) * 3;
      gift.rotation.y = now / 600 + i;
    }
    for (const { duck, r } of this.ducks) {
      const t = now / 2600;
      duck.position.set(Math.cos(t) * r, 0.4 + Math.sin(now / 500) * 0.6, Math.sin(t) * r);
      duck.rotation.y = -t;
    }
    // Helper cows walk, swing their legs and nod while munching.
    const seenCow = new Set();
    for (const c of world.cows.values()) {
      const owner = colors.get(c.owner);
      const o = this.cow(c, owner ? owner.color : '#ffffff', core);
      seenCow.add(c.id);
      o.grp.position.set(this.X(c.rx), 0, this.Z(c.ry));
      o.grp.rotation.y = Math.PI / 2 - c.ra;
      const t = now / 1000 + c.id;
      const swing = Math.sin(t * 9) * 0.5;
      o.legs[0].rotation.x = swing; o.legs[3].rotation.x = swing;
      o.legs[1].rotation.x = -swing; o.legs[2].rotation.x = -swing;
      o.head.rotation.x = c.eating ? 0.5 + Math.sin(t * 10) * 0.25 : 0;
      o.head.position.y = c.eating ? 24 : 30;
      if (o.tail) {
        if (c.eating) o.head.rotation.x += 0.35;
        o.tail.rotation.z = Math.sin(t * 5) * 0.45;
      }
    }
    for (const [id, o] of this.cows) if (!seenCow.has(id)) { core.levelGroup.remove(o.grp); this.cows.delete(id); }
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
