// 3D view for "Kabur dari Zombi": a police car speeding down an endless
// dusk road, chibi police on its roof, cute zombies running after it.
import * as THREE from '../vendor/three.module.min.js';
import { toyMaterial } from '../render3d.js';
import { CAR_Y, ROAD_W, KINDS, WEAPONS } from '../modes/zombie.js';
import { Shots } from './shots.js';
import { Crowd, classMaterial, makeModel, usePack } from '../models.js';

const ROOF = 88;
const ZGREEN = ['#8fd46c', '#6fcfa6', '#a3b85c', '#b4e04a'];
const RAGS = ['#5c6f8c', '#77618c', '#5f8078', '#8c6a5c'];
const CITIZEN = ['#ff9ec7', '#ffd36b', '#8fc8ff', '#c7a6ff', '#ffb38a', '#9be7c4'];
const SPAN = 2600; // length of the road strip
const GROUND_SPEED = 230; // road scroll speed (sim units per second), matches cured zombies

function asphaltTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#545a72'; g.fillRect(0, 0, 128, 256);
  g.fillStyle = 'rgba(255,255,255,0.05)';
  for (let k = 0; k < 120; k++) g.fillRect((k * 37) % 128, (k * 71) % 256, 2, 2);
  g.fillStyle = '#fff3b0'; g.fillRect(60, 0, 8, 120);
  g.fillStyle = 'rgba(255,255,255,0.75)'; g.fillRect(4, 0, 5, 256); g.fillRect(119, 0, 5, 256);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export class ZombieScene {
  build(world, core) {
    const g = core.levelGroup;
    this.world = world;
    this.fog = null;
    this.hd = usePack('zombie', world, core); // Blender models, or the simple shapes below
    const carZ = CAR_Y - world.H / 2;
    this.carZ = carZ;
    const z0 = carZ - 500, len = SPAN;
    this.z0 = z0;

    // Road, sidewalks and grass
    this.roadTex = asphaltTexture();
    this.roadTex.repeat.set(1, len / 260);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_W, len), new THREE.MeshStandardMaterial({ map: this.roadTex, roughness: 0.95 }));
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0, z0 + len / 2);
    road.receiveShadow = true;
    g.add(road);
    const walkMat = new THREE.MeshStandardMaterial({ color: '#e9d9c8', roughness: 0.9 });
    const grassMat = new THREE.MeshStandardMaterial({ color: '#86c97a', roughness: 1 });
    for (const s of [-1, 1]) {
      const walk = new THREE.Mesh(new THREE.BoxGeometry(70, 6, len), walkMat);
      walk.position.set(s * (ROAD_W / 2 + 35), 1, z0 + len / 2);
      walk.receiveShadow = true;
      const grass = new THREE.Mesh(new THREE.PlaneGeometry(1600, len), grassMat);
      grass.rotation.x = -Math.PI / 2;
      grass.position.set(s * (ROAD_W / 2 + 70 + 800), -0.5, z0 + len / 2);
      grass.receiveShadow = true;
      g.add(walk, grass);
    }

    // Roadside props that loop past (trees, lamps, houses)
    this.props = [];
    const trunk = toyMaterial('#a97c50', { clearcoat: 0 });
    const leafMats = ['#6fcf7f', '#8fdc6f', '#ffb3c8'].map((c) => toyMaterial(c, { clearcoat: 0.2 }));
    const houseCols = ['#ffd6e0', '#d6ecff', '#fff1c2', '#e3d6ff', '#d4f5e2'];
    const lampGlow = new THREE.MeshBasicMaterial({ color: '#fff2b3' });
    const lampPole = toyMaterial('#5b5f7a');
    const roofMat = toyMaterial('#ff8f8f');
    const hdLeaf = ['#6fcf7f', '#8fdc6f', '#ffb3c8', '#4fb58a'].map((c) => ({ leaf: classMaterial(c, { roughness: 0.8 }) }));
    const hdWall = houseCols.map((c) => ({ wall: classMaterial(c, { roughness: 0.8 }) }));
    for (let i = 0; i < 26; i++) {
      const side = i % 2 ? 1 : -1;
      const kind = i % 3;
      const grp = new THREE.Group();
      if (this.hd) {
        if (kind === 0) {
          const pine = i % 4 === 0;
          const t = makeModel('zombie', pine ? 'pine' : 'tree', hdLeaf[pine ? 3 : (i / 3 | 0) % 3]).root;
          t.scale.setScalar(1 + (i * 7 % 5) * 0.07);
          t.rotation.y = i * 1.7;
          grp.add(t);
          grp.position.x = side * (ROAD_W / 2 + 120 + (i * 37) % 60);
        } else if (kind === 1) {
          grp.add(makeModel('zombie', 'lamp').root);
          grp.rotation.y = side > 0 ? Math.PI : 0;
          grp.position.x = side * (ROAD_W / 2 + 60);
        } else {
          grp.add(makeModel('zombie', 'house', hdWall[i % hdWall.length]).root);
          grp.rotation.y = -side * Math.PI / 2;
          grp.position.x = side * (ROAD_W / 2 + 240 + (i * 53) % 80);
        }
        grp.userData.base = (i / 26) * len;
        g.add(grp);
        this.props.push(grp);
        continue;
      }
      if (kind === 0) {
        const t = new THREE.Mesh(new THREE.CylinderGeometry(6, 8, 40, 8), trunk);
        t.position.y = 20;
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(30, 14, 10), leafMats[i % 3]);
        leaf.position.y = 62;
        grp.add(t, leaf);
        grp.position.x = side * (ROAD_W / 2 + 120 + (i * 37) % 60);
      } else if (kind === 1) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 110, 8), lampPole);
        pole.position.y = 55;
        const arm = new THREE.Mesh(new THREE.BoxGeometry(40, 4, 4), lampPole);
        arm.position.set(-side * 18, 108, 0);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(8, 10, 8), lampGlow);
        bulb.position.set(-side * 36, 102, 0);
        grp.add(pole, arm, bulb);
        grp.position.x = side * (ROAD_W / 2 + 60);
      } else {
        const body = new THREE.Mesh(new THREE.BoxGeometry(150, 90, 130), toyMaterial(houseCols[i % houseCols.length], { clearcoat: 0.1 }));
        body.position.y = 45;
        const roof = new THREE.Mesh(new THREE.ConeGeometry(110, 60, 4), roofMat);
        roof.position.y = 120; roof.rotation.y = Math.PI / 4;
        const win = new THREE.Mesh(new THREE.BoxGeometry(2, 30, 34), lampGlow);
        win.position.set(-side * 76, 50, 0);
        grp.add(body, roof, win);
        grp.position.x = side * (ROAD_W / 2 + 260 + (i * 53) % 80);
      }
      grp.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
      grp.userData.base = (i / 26) * len;
      g.add(grp);
      this.props.push(grp);
    }

    // Police car
    const car = new THREE.Group();
    this.sirenR = new THREE.MeshStandardMaterial({ color: '#ff3b5c', emissive: '#ff3b5c', emissiveIntensity: 1 });
    this.sirenB = new THREE.MeshStandardMaterial({ color: '#3b8bff', emissive: '#3b8bff', emissiveIntensity: 1 });
    this.carParts = null;
    if (this.hd) {
      const model = makeModel('zombie', 'car', { sirenR: this.sirenR, sirenB: this.sirenB });
      model.root.rotation.y = Math.PI; // drives towards the camera
      car.add(model.root);
      this.carParts = model.parts;
    } else this.simpleCar(car);
    car.position.set(0, 0, carZ);
    g.add(car);
    this.car = car;

    // Shared geometry for the cast
    this.geo = {
      body: new THREE.CapsuleGeometry(9, 14, 4, 10),
      head: new THREE.SphereGeometry(9, 14, 10),
      cap: new THREE.CylinderGeometry(9.5, 9.5, 5, 14),
      brim: new THREE.BoxGeometry(12, 1.5, 8),
      gun: new THREE.BoxGeometry(4, 4, 16),
      zbody: new THREE.CapsuleGeometry(1, 1.2, 4, 10),
      zhead: new THREE.SphereGeometry(1, 14, 10),
      arm: new THREE.CapsuleGeometry(0.28, 1.2, 3, 6).rotateX(Math.PI / 2),
      eye: new THREE.SphereGeometry(0.22, 8, 6),
      ring: new THREE.TorusGeometry(14, 2, 6, 24).rotateX(Math.PI / 2),
      copArm: new THREE.CapsuleGeometry(3, 10, 3, 8).rotateX(Math.PI / 2),
      badge: new THREE.CylinderGeometry(2.6, 2.6, 1.2, 6).rotateX(Math.PI / 2),
      hair: new THREE.ConeGeometry(0.28, 0.6, 6),
      sclera: new THREE.SphereGeometry(0.3, 10, 8),
      mouth: new THREE.BoxGeometry(0.5, 0.12, 0.12),
      leg: new THREE.CapsuleGeometry(0.26, 0.6, 3, 6),
      band: new THREE.TorusGeometry(0.98, 0.12, 6, 20).rotateX(Math.PI / 2),
      shoe: new THREE.CylinderGeometry(0.3, 0.34, 0.35, 8),
      bit: new THREE.BoxGeometry(1, 1, 0.3),
    };
    this.whiteMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    this.hairZ = toyMaterial('#3e5c2a', { clearcoat: 0 });
    this.hairC = toyMaterial('#6b4a33', { clearcoat: 0 });
    this.bandMat = toyMaterial('#ff4d6d');
    this.springMat = toyMaterial('#ffd84d');
    this.badgeMat = toyMaterial('#ffd84d');
    this.confetti = [];
    this.confettiPool = [];
    this.bitMats = ['#ff86c4', '#ffd84d', '#62f0bd', '#5fc4ff', '#c28bff', '#ff9a4d'].map((c) => new THREE.MeshBasicMaterial({ color: c }));
    this.skin = toyMaterial('#ffd9b8');
    this.capMat = toyMaterial('#2f3b7a');
    this.gunMat = toyMaterial('#4a4f66');
    this.eyeMat = new THREE.MeshBasicMaterial({ color: '#2a2433' });
    this.cops = new Map();
    this.zmeshes = new Map();
    this.shots = new Shots(g, world.W / 2, world.H / 2);
    this.lastShot = new Map();
    this.up = new THREE.Vector3(0, 1, 0);
    this.zprev = new Map();
    this.crowds = null;
    if (this.hd) {
      this.crowds = KINDS.map((_, k) => new Crowd('zombie', `zombie${k}`, 80));
      for (const c of this.crowds) g.add(c.group);
      const C = (l) => l.map((c) => new THREE.Color(c));
      this.pal = { skin: C(ZGREEN), rags: C(RAGS), citizen: C(CITIZEN), human: new THREE.Color('#ffd9b8'), ice: new THREE.Color('#bfeaff'), hairZ: new THREE.Color('#3e5c2a'), hairC: C(['#6b4a33', '#3a2c2a', '#c98a4b']), tmp: new THREE.Color() };
    }
  }

  // Swap the blaster in a police officer's hands when the weapon changes.
  setGun(c, w) {
    if (!c.arms || c.gunId === w) return;
    if (c.gun) c.arms.remove(c.gun);
    c.gunId = w;
    c.gun = makeModel('zombie', `gun${w}`).root;
    c.gun.position.set(3, 0, 13);
    c.gun.scale.setScalar(1.25);
    c.arms.add(c.gun);
  }

  // One zombie (or cured townsperson) into the instanced crowd.
  drawZombie(z, now, core) {
    const K = KINDS[z.kind] || KINDS[0], crowd = this.crowds[z.kind] || this.crowds[0];
    const { root, parts } = crowd.rig, P = this.pal, r = K.r;
    const cured = z.state === 2, run = z.state === 0 || z.state === 4, cling = z.state === 1, frozen = z.state === 3;
    const t = now / 1000 + z.id, pace = z.kind === 1 ? 16 : z.kind === 2 ? 8 : 10;
    const x = z.rx - this.world.W / 2, zz = z.ry - this.world.H / 2;
    let y = 0;
    if (run) y = Math.abs(Math.sin(t * pace)) * r * 0.25;
    if (z.state === 4) y += Math.sin(Math.min(1, z.t / 0.6) * Math.PI) * 90;
    if (cling) y = ROOF - 30 + Math.sin(t * 12) * 2;
    if (cured) y = Math.abs(Math.sin(t * 6)) * 6;
    if (cured && this.zprev.get(z.id) !== 2) this.burst(x, r * 2, zz, core);
    this.zprev.set(z.id, z.state);

    root.position.set(x, y, zz);
    root.scale.setScalar(r);
    root.rotation.set(run ? (z.kind === 1 ? 0.35 : 0.14) : 0, Math.PI, run ? Math.sin(t * pace) * (z.kind === 2 ? 0.1 : 0.05) : 0);
    const stride = run ? Math.sin(t * pace) * 0.8 : cured ? Math.sin(t * 8) * 0.4 : 0;
    parts.legL.rotation.x = stride;
    parts.legR.rotation.x = -stride;
    if (cured) { // arms up, waving goodbye
      const wave = 0.35 + Math.sin(t * 10) * 0.35;
      parts.armL.rotation.set(-1.4, -wave, 0);
      parts.armR.rotation.set(-1.4, wave, 0);
    } else {
      const sw = run ? Math.sin(t * pace) * 0.28 : cling ? Math.sin(t * 14) * 0.15 : 0;
      parts.armL.rotation.set(sw - 0.08, 0, 0);
      parts.armR.rotation.set(-sw - 0.08, 0, 0);
    }
    parts.head.rotation.set(0, frozen ? 0 : Math.sin(t * 2.3) * 0.15, frozen ? 0 : Math.sin(t * pace * 0.5) * 0.12);
    if (parts.prop) parts.prop.rotation.y = frozen ? 0 : t * (z.state === 4 ? 40 : 14);
    const skin = P.tmp.copy(cured ? P.human : P.skin[z.kind] || P.skin[0]);
    if (frozen) skin.lerp(P.ice, 0.7);
    crowd.add({ skin, shirt: cured ? P.citizen[z.id % P.citizen.length] : P.rags[z.id % P.rags.length], hair: cured ? P.hairC[z.id % 3] : P.hairZ });
  }

  // Fallback shapes for when the Blender models can't be loaded.
  simpleCar(car) {
    const white = toyMaterial('#ffffff');
    const navy = toyMaterial('#3b4a9c');
    const glass = toyMaterial('#9fd8ff', { roughness: 0.1 });
    const tyre = toyMaterial('#2c2c3a', { clearcoat: 0.2 });
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(120, 40, 190), white);
    chassis.position.y = 34;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(122, 12, 192), navy);
    stripe.position.y = 30;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(104, 34, 100), white);
    cabin.position.set(0, 71, 8);
    const windscreen = new THREE.Mesh(new THREE.BoxGeometry(96, 24, 4), glass);
    windscreen.position.set(0, 72, -43);
    car.add(chassis, stripe, cabin, windscreen);
    for (const [x, z] of [[-58, -60], [58, -60], [-58, 62], [58, 62]]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(17, 17, 14, 16).rotateZ(Math.PI / 2), tyre);
      w.position.set(x, 17, z);
      car.add(w);
    }
    const sR = new THREE.Mesh(new THREE.BoxGeometry(26, 10, 14), this.sirenR);
    sR.position.set(-15, ROOF + 5, -30);
    const sB = new THREE.Mesh(new THREE.BoxGeometry(26, 10, 14), this.sirenB);
    sB.position.set(15, ROOF + 5, -30);
    car.add(sR, sB);
    const dc = document.createElement('canvas');
    dc.width = 256; dc.height = 64;
    const dg = dc.getContext('2d');
    dg.fillStyle = '#3b4a9c'; dg.fillRect(0, 0, 256, 64);
    dg.fillStyle = '#ffffff'; dg.font = 'bold 44px Fredoka, sans-serif'; dg.textAlign = 'center'; dg.textBaseline = 'middle';
    dg.fillText('POLISI', 128, 34);
    const decalTex = new THREE.CanvasTexture(dc);
    decalTex.colorSpace = THREE.SRGBColorSpace;
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(96, 24), new THREE.MeshStandardMaterial({ map: decalTex, roughness: 0.5 }));
    decal.rotation.set(-Math.PI / 2, 0, Math.PI);
    decal.position.set(0, 54.6, -70);
    car.add(decal);
    for (const s of [-1, 1]) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(7, 10, 8), new THREE.MeshBasicMaterial({ color: '#fff6c9' }));
      lamp.position.set(s * 42, 38, -96);
      car.add(lamp);
    }
    car.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  }

  cop(pid, color, core) {
    let c = this.cops.get(pid);
    if (c && c.color === color) return c;
    if (c) core.levelGroup.remove(c.g, c.ring);
    if (this.hd) {
      const m = makeModel('zombie', 'cop', { tint: classMaterial(color) });
      const ring = new THREE.Mesh(this.geo.ring, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 }));
      core.levelGroup.add(m.root, ring);
      c = { color, g: m.root, ring, arms: m.parts.arms, head: m.parts.head, kick: 0, gunId: -1 };
      this.cops.set(pid, c);
      return c;
    }
    const g = new THREE.Group();
    const body = new THREE.Mesh(this.geo.body, toyMaterial(color));
    body.position.y = 17;
    const head = new THREE.Mesh(this.geo.head, this.skin);
    head.position.y = 39;
    const cap = new THREE.Mesh(this.geo.cap, this.capMat);
    cap.position.y = 46;
    const brim = new THREE.Mesh(this.geo.brim, this.capMat);
    brim.position.set(0, 44, 9);
    const gun = new THREE.Mesh(this.geo.gun, this.gunMat);
    gun.position.set(5, 24, 18);
    const armMat = toyMaterial(color);
    const armL = new THREE.Mesh(this.geo.copArm, armMat);
    armL.position.set(-5, 24, 9); armL.rotation.y = 0.35;
    const armR = new THREE.Mesh(this.geo.copArm, armMat);
    armR.position.set(8, 24, 9);
    const badge = new THREE.Mesh(this.geo.badge, this.badgeMat);
    badge.position.set(-4, 24, 8.6);
    g.add(body, head, cap, brim, gun, armL, armR, badge);
    g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
    const ring = new THREE.Mesh(this.geo.ring, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 }));
    core.levelGroup.add(g, ring);
    c = { color, g, ring };
    this.cops.set(pid, c);
    return c;
  }

  zombie(z, core) {
    let m = this.zmeshes.get(z.id);
    if (m) return m;
    const K = KINDS[z.kind];
    const g = new THREE.Group();
    const skinMat = toyMaterial(ZGREEN[z.kind]);
    const shirt = CITIZEN[z.id % CITIZEN.length];
    const shirtMat = toyMaterial(z.kind === 2 ? '#7d8a4c' : '#5c6f8c');
    const r = K.r;
    const body = new THREE.Mesh(this.geo.zbody, shirtMat);
    body.scale.set(r * 0.62 * (z.kind === 2 ? 1.35 : 1), r * 0.62, r * 0.62);
    body.position.y = r * 0.95;
    const head = new THREE.Mesh(this.geo.zhead, skinMat);
    head.scale.setScalar(r * 0.55);
    head.position.y = r * 1.95;
    const armL = new THREE.Mesh(this.geo.arm, skinMat);
    const armR = new THREE.Mesh(this.geo.arm, skinMat);
    armL.scale.setScalar(r * 0.7); armR.scale.setScalar(r * 0.7);
    armL.position.set(-r * 0.55, r * 1.3, -r * 0.6);
    armR.position.set(r * 0.55, r * 1.3, -r * 0.6);
    // Big round cartoon eyes (white with a dark pupil), a little mouth, messy hair.
    const parts = [body, head, armL, armR];
    for (const sx of [-1, 1]) {
      const white = new THREE.Mesh(this.geo.sclera, this.whiteMat);
      white.scale.setScalar(r * 0.55);
      white.position.set(sx * r * 0.22, r * 2.05, -r * 0.42);
      const pupil = new THREE.Mesh(this.geo.eye, this.eyeMat);
      pupil.scale.setScalar(r * 0.42);
      pupil.position.set(sx * r * 0.2 + (z.id % 2 ? 0.6 : -0.6), r * 2.02, -r * 0.55);
      parts.push(white, pupil);
    }
    const mouth = new THREE.Mesh(this.geo.mouth, this.eyeMat);
    mouth.scale.setScalar(r * 0.55);
    mouth.position.set(0, r * 1.78, -r * 0.5);
    parts.push(mouth);
    const hair = [];
    for (let k = 0; k < 4; k++) {
      const h = new THREE.Mesh(this.geo.hair, this.hairZ);
      h.scale.setScalar(r * 0.55);
      h.position.set((k - 1.5) * r * 0.18, r * 2.45, (k % 2 ? -0.1 : 0.1) * r);
      h.rotation.z = (k - 1.5) * 0.35;
      parts.push(h); hair.push(h);
    }
    const legs = [];
    for (const sx of [-1, 1]) {
      const leg = new THREE.Mesh(this.geo.leg, shirtMat);
      leg.scale.setScalar(r * 0.6);
      leg.position.set(sx * r * 0.28, r * 0.35, 0);
      parts.push(leg); legs.push(leg);
    }
    if (z.kind === 1) { // runner: sporty headband
      const band = new THREE.Mesh(this.geo.band, this.bandMat);
      band.scale.setScalar(r * 0.56);
      band.position.y = r * 2.2;
      parts.push(band);
    }
    if (z.kind === 3) { // jumper: springy shoes
      for (const leg of legs) {
        const shoe = new THREE.Mesh(this.geo.shoe, this.springMat);
        shoe.scale.setScalar(r * 0.6);
        shoe.position.set(leg.position.x, r * 0.05, 0);
        parts.push(shoe);
      }
    }
    g.add(...parts);
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    core.levelGroup.add(g);
    m = { g, body, head, armL, armR, legs, hair, skinMat, shirtMat, shirt, r, prev: z.state, zcol: new THREE.Color(ZGREEN[z.kind]), ccol: new THREE.Color('#ffd9b8') };
    this.zmeshes.set(z.id, m);
    return m;
  }

  bombModel() {
    if (this.hd) {
      const m = makeModel('zombie', 'gun3').root, g = new THREE.Group();
      m.position.y = -7; // spin around its middle
      g.add(m);
      g.scale.setScalar(1.9);
      return g;
    }
    const b = new THREE.Mesh(new THREE.SphereGeometry(10, 12, 8), this.gunMat);
    b.castShadow = true;
    return b;
  }

  // What this officer's blaster does right now. Visual only; the host decides hits.
  shoot(p, c, ax, ay, snap, mine, core, now, dt) {
    const sx = this.world.slotX(p.pid), W2 = this.world.W / 2, H2 = this.world.H / 2;
    const w = WEAPONS[p.w] ? p.w : 0, yaw = c.g.rotation.y;
    const a = new THREE.Vector3(3, 27, 27).applyAxisAngle(this.up, yaw).add(c.g.position);
    this.shots.beam(p.pid, p.fire && w === 4, a, yaw, now, dt);
    if (!p.fire || w === 3) return;
    if (w === 1) { c.kick = 0.25 + Math.random() * 0.2; this.shots.spray(a, yaw, dt, c); }
    if (w === 4) c.kick = 0.3 + Math.sin(now / 30) * 0.12;
    if (now - (this.lastShot.get(p.pid) || 0) < 1000 / WEAPONS[w].rate) return;
    this.lastShot.set(p.pid, now);
    c.n = (c.n || 0) + 1;
    if (core.shotSound) core.shotSound(w, mine);
    const chest = (z) => new THREE.Vector3(z.rx - W2, KINDS[z.kind].r * 1.3 + (z.state === 1 ? ROOF - 30 : 0), z.ry - H2);
    if (w === 1 || w === 4) { // these reach several zombies: show each one getting hit
      const hits = w === 4 ? this.world.rayHits(sx, CAR_Y, ax, ay, 8).slice(0, 6)
        : [-2, -1, 0, 1, 2].map((k) => { const b = Math.atan2(ay - CAR_Y, ax - sx) + k * 0.11; return this.world.rayHits(sx, CAR_Y, sx + Math.cos(b), CAR_Y + Math.sin(b), 6)[0]; }).filter(Boolean);
      for (const z of hits) {
        if (w === 1) this.shots.splash(chest(z), 6);
        else this.shots.burst('star', chest(z), 4, ['#ff86c4', '#ffe14d', '#5fdc7a', '#4fc3ff'].map((k) => new THREE.Color(k)), 140, 7, 0.4);
      }
      return;
    }
    // Land on the first zombie in the way, else near the crosshair.
    let hit = this.world.rayHits(sx, CAR_Y, ax, ay, 4)[0], bd = snap;
    if (snap) for (const z of this.world.zombies.values()) {
      const d = z.state === 2 ? Infinity : Math.hypot(z.x - ax, z.y - ay);
      if (d < bd) { bd = d; hit = z; }
    }
    const b = hit ? chest(hit) : new THREE.Vector3(ax - W2, 10, ay - H2);
    c.kick = w === 2 ? 0.5 : 1;
    if (w === 2) this.shots.rapid(a, b, c.n);
    else if (w === 5) this.shots.icy(a, b);
    else this.shots.pistol(a, b);
  }

  burst(x, y, z, core) {
    for (let k = 0; k < 14; k++) {
      const m = this.confettiPool.pop() || new THREE.Mesh(this.geo.bit, this.bitMats[0]);
      m.material = this.bitMats[k % this.bitMats.length];
      m.scale.setScalar(5 + Math.random() * 3);
      m.position.set(x, y, z);
      core.levelGroup.add(m);
      const a = Math.random() * Math.PI * 2;
      this.confetti.push({ m, life: 0.9, v: new THREE.Vector3(Math.cos(a) * 90, 160 + Math.random() * 120, Math.sin(a) * 90) });
    }
  }

  controlsCamera(world, view, core) {
    core.setFov(52);
    // Portrait screens see less sideways: back the camera off and up.
    const aspect = core.cw / Math.max(1, core.ch);
    const k = Math.min(1.9, Math.max(1, 1.25 / aspect));
    const carZ = this.carZ;
    core.camera.position.set(0, 300 * k + 30, carZ - 230 * k);
    const sh = this.shots ? this.shots.shake * 7 : 0; // a nearby blast rattles the view
    if (sh) { const t = performance.now(); core.camera.position.x += Math.sin(t / 17) * sh; core.camera.position.y += Math.cos(t / 13) * sh; }
    core.camera.lookAt(0, 0, carZ + 560);
    core.camera.updateMatrixWorld();
    return true;
  }

  update(world, view, core, now) {
    const dt = Math.min(0.05, (now - (this.lastT || now)) / 1000);
    this.lastT = now;
    const W2 = world.W / 2, H2 = world.H / 2;
    const night = Math.min(0.75, (world.n - 1) * 0.07);
    if (!this.fog) this.fog = new THREE.Fog('#ffd9c9', 1500, 3400);
    this.fog.color.set('#ffd9c9').lerp(new THREE.Color('#2b2350'), night);
    core.scene.fog = this.fog;
    core.sun.intensity = 2.4 * (1 - night * 0.7);

    // Road and props scroll with the distance driven.
    const scroll = world.dist * (GROUND_SPEED / world.carSpeed);
    this.roadTex.offset.y = (scroll / 260) % 1;
    for (const p of this.props) {
      const z = ((p.userData.base - scroll) % SPAN + SPAN) % SPAN;
      p.position.z = this.z0 + z;
    }
    // Siren lights flash; the car bounces a little.
    const blink = Math.floor(now / 220) % 2;
    this.sirenR.emissiveIntensity = blink ? 1.4 : 0.2;
    this.sirenB.emissiveIntensity = blink ? 0.2 : 1.4;
    this.car.position.y = Math.abs(Math.sin(now / 120)) * 1.5;
    this.car.rotation.z = world.clinging ? Math.sin(now / 60) * 0.02 : 0;
    if (this.carParts) {
      for (let i = 0; i < 4; i++) this.carParts[`wheel${i}`].rotation.x = (scroll / 17) % (Math.PI * 2);
      // Big teams get a wider platform to stand on.
      this.carParts.rack.scale.x = Math.max(1, (world.players.size * 26 + 6) / 96);
    }

    // Police on the roof, facing where they aim.
    const colors = new Map(view.tools.map((t) => [t.pid, t]));
    const anchors = new Map();
    const seenCop = new Set();
    for (const p of world.players.values()) {
      const t = colors.get(p.pid);
      if (!t) continue;
      const c = this.cop(p.pid, t.color, core);
      seenCop.add(p.pid);
      const sx = world.slotX(p.pid);
      const ax = t.me && view.aim ? view.aim.x : p.ax;
      const ay = t.me && view.aim ? view.aim.y : p.ay;
      c.g.position.set(sx - W2, ROOF + this.car.position.y, CAR_Y - H2 + 20);
      c.g.rotation.y = Math.atan2(ax - sx, ay - CAR_Y);
      if (c.arms) {
        this.setGun(c, WEAPONS[p.w] ? p.w : 0);
        c.kick = Math.max(0, c.kick - dt * 14);
        c.arms.position.z = -c.kick * 2.4;
        c.arms.rotation.x = -c.kick * 0.09;
        // Throwing: arms swing from overhead to the front, then a new bomb appears.
        const since = (now - (c.thrown ?? -1e9)) / 1000;
        if (c.gunId === 3) {
          if (since < 0.32) c.arms.rotation.x = since < 0.16 ? -2.3 + since / 0.16 * 2.6 : 0.3 * (1 - (since - 0.16) / 0.16);
          else c.arms.rotation.x = p.fire ? -Math.min(1, (since - 0.32) / 0.25) * 2.3 : -0.25;
          c.gun.visible = since > 0.3;
          c.gun.scale.setScalar(1.25 * Math.min(1, Math.max(0.01, (since - 0.3) / 0.15)));
        }
        c.head.rotation.z = Math.sin(now / 500 + p.pid * 2) * 0.04;
        c.g.position.y += 1.4;
      }
      c.ring.visible = !t.me;
      c.ring.position.set(ax - W2, 2, ay - H2);
      anchors.set(p.pid, new THREE.Vector3(sx - W2, ROOF + 6, CAR_Y - H2 + 20));
      this.shoot(p, c, ax, ay, t.me && view.aim ? (view.aim.as ? 70 : 0) : 45, t.me, core, now, dt);
    }
    for (const [pid, c] of this.cops) if (!seenCop.has(pid)) { c.g.visible = false; c.ring.visible = false; } else c.g.visible = true;

    for (const pid of this.shots.beams.keys()) if (!seenCop.has(pid)) this.shots.beams.get(pid).mesh.visible = false;

    // Bombs: thrown over the head, then the blast where the host says it landed.
    for (const ev of world.visual.splice(0)) {
      if (ev.k === 'boom') { this.shots.boom(ev.x, ev.y); continue; }
      const c = this.cops.get(ev.by);
      const from = c ? c.g.position.clone().add(new THREE.Vector3(0, 62, 0)) : new THREE.Vector3(0, ROOF + 60, this.carZ);
      if (c) c.thrown = now;
      this.shots.throwBomb(from, ev.x, ev.y, this.bombModel());
      if (core.shotSound) core.shotSound(3, ev.by === view.myId);
    }
    this.shots.update(world, dt, now);
    const iced = [];
    for (const z of world.zombies.values()) if (z.state === 3) iced.push([z.rx - W2, z.ry - H2, (KINDS[z.kind] || KINDS[0]).r, z.id]);
    this.shots.iceBlocks(iced);

    // Zombies (green, arms out) → townsfolk (pastel, arms up, waving).
    const seen = new Set();
    if (this.crowds) {
      for (const c of this.crowds) c.begin();
      for (const z of world.zombies.values()) { seen.add(z.id); this.drawZombie(z, now, core); }
      for (const c of this.crowds) c.end();
      for (const id of this.zprev.keys()) if (!seen.has(id)) this.zprev.delete(id);
    } else for (const z of world.zombies.values()) {
      const m = this.zombie(z, core);
      seen.add(z.id);
      const cured = z.state === 2;
      const frozen = z.state === 3;
      const run = z.state === 0 || z.state === 4;
      const t = now / 1000 + z.id;
      let y = 0;
      if (run) y = Math.abs(Math.sin(t * (z.kind === 1 ? 16 : 10))) * m.r * 0.25;
      if (z.state === 4) y += Math.sin(Math.min(1, z.t / 0.6) * Math.PI) * 90;
      if (z.state === 1) y = ROOF - 30 + Math.sin(t * 12) * 2;
      m.g.position.set(z.rx - W2, y, z.ry - H2);
      m.g.rotation.y = 0; // everyone faces the car; cured townsfolk wave at the police
      m.g.rotation.x = run ? (z.kind === 1 ? -0.35 : -0.12) : 0;
      if (cured && m.prev !== 2) this.burst(z.rx - W2, m.r * 2, z.ry - H2, core);
      m.prev = z.state;
      const stride = run ? Math.sin(t * (z.kind === 1 ? 16 : 10)) * 0.6 : cured ? Math.sin(t * 8) * 0.4 : 0;
      m.legs[0].rotation.x = stride;
      m.legs[1].rotation.x = -stride;
      for (const h of m.hair) h.material = cured ? this.hairC : this.hairZ;
      if (cured) {
        m.skinMat.color.copy(m.ccol);
        m.shirtMat.color.set(m.shirt);
        const wave = Math.sin(t * 10) * 0.5;
        m.armL.rotation.set(-1.4, 0, 0.4 + wave);
        m.armR.rotation.set(-1.4, 0, -0.4 - wave);
        m.g.position.y = Math.abs(Math.sin(t * 6)) * 6;
      } else {
        m.skinMat.color.copy(m.zcol);
        if (frozen) m.skinMat.color.lerp(new THREE.Color('#bfeaff'), 0.7);
        const sw = run ? Math.sin(t * 12) * 0.25 : 0;
        m.armL.rotation.set(sw, 0, 0);
        m.armR.rotation.set(-sw, 0, 0);
      }
    }
    // Confetti
    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const c = this.confetti[i];
      c.life -= dt;
      c.v.y -= 400 * dt;
      c.m.position.addScaledVector(c.v, dt);
      c.m.rotation.x += dt * 8; c.m.rotation.z += dt * 6;
      if (c.life <= 0) { core.levelGroup.remove(c.m); this.confettiPool.push(c.m); this.confetti.splice(i, 1); }
    }

    for (const [id, m] of this.zmeshes) {
      if (!seen.has(id)) { core.levelGroup.remove(m.g); m.skinMat.dispose(); m.shirtMat.dispose(); this.zmeshes.delete(id); }
    }
    return anchors;
  }
}
