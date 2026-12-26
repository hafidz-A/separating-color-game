// Blender-made models (models/*.glb, built by tools/blender/build_models.py).
// Each pack is one file. A model is a set of named parts, each with its own
// pivot, coloured by vertex colours. Material names are "classes": the game
// gives classes such as `tint` or `skin` its own colour; the rest share one
// material, so a whole crowd costs few draw calls.
import * as THREE from './vendor/three.module.min.js';
import { GLTFLoader } from './vendor/three-addons/GLTFLoader.js';

const VERSION = 20; // bump together with index.html when the .glb files change
const packs = new Map(); // name -> { models: Map } once loaded
const pending = new Map();

const shared = {};
function sharedMaterial(cls) {
  if (!shared[cls]) {
    shared[cls] = cls === 'glow' ? new THREE.MeshBasicMaterial({ vertexColors: true })
      : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: cls === 'glass' ? 0.12 : cls === 'sheet' ? 0.7 : 0.55, side: cls === 'sheet' ? THREE.DoubleSide : THREE.FrontSide });
    // Petals let some light through, so their shaded side stays colourful.
    if (cls === 'sheet') {
      shared[cls].onBeforeCompile = (sh) => {
        sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * 0.2;');
      };
    }
  }
  return shared[cls];
}

// A material for a recoloured class; its colour multiplies the baked shading.
export function classMaterial(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, vertexColors: true, roughness: 0.5, ...extra });
}

// Loads a pack once. Resolves false (never throws) when it can't be loaded,
// so the scenes keep using their simple built-in shapes.
export function loadPack(name) {
  if (!pending.has(name)) {
    pending.set(name, new GLTFLoader().loadAsync(new URL(`../models/${name}.glb?v=${VERSION}`, import.meta.url).href).then((gltf) => {
      gltf.scene.updateMatrixWorld(true);
      const models = new Map();
      for (const root of gltf.scene.children) {
        const parts = [];
        for (const node of root.children) {
          const prims = [];
          node.traverse((o) => { if (o.isMesh) prims.push({ geometry: o.geometry, cls: o.material.name }); });
          parts.push({ name: node.name.slice(root.name.length).replace(/^[._]/, ''), at: node.position.clone(), prims });
        }
        models.set(root.name, parts);
      }
      packs.set(name, models);
      return true;
    }).catch((e) => {
      console.warn(`models/${name}.glb could not be loaded, using simple shapes`, e);
      pending.delete(name); // try again next time
      return false;
    }));
  }
  return pending.get(name);
}

export const packReady = (name) => packs.has(name);

// Builds one copy: { root, parts: { name: Group } }. `mats` maps a class to
// the material to use for it. Geometry is shared between copies.
export function makeModel(pack, name, mats = {}, shadows = true) {
  const def = packs.get(pack).get(name);
  const root = new THREE.Group();
  const parts = {};
  for (const p of def) {
    const g = new THREE.Group();
    g.position.copy(p.at);
    for (const { geometry, cls } of p.prims) {
      const m = new THREE.Mesh(geometry, mats[cls] || sharedMaterial(cls));
      m.castShadow = shadows && cls !== 'glow';
      m.receiveShadow = shadows;
      g.add(m);
    }
    root.add(g);
    parts[p.name] = g;
  }
  return { root, parts };
}

// Instanced copies of a one-part model (flowers, fence posts…).
export function makeInstanced(pack, name, count, mats = {}) {
  const out = {};
  const group = new THREE.Group();
  for (const p of packs.get(pack).get(name)) {
    for (const { geometry, cls } of p.prims) {
      const m = new THREE.InstancedMesh(geometry, mats[cls] || sharedMaterial(cls), count);
      m.castShadow = m.receiveShadow = true;
      m.frustumCulled = false;
      group.add(m);
      out[cls] = m;
    }
  }
  return { group, meshes: out };
}

// Many animated copies of one model in a handful of draw calls. Pose `rig`,
// call add(colours), repeat; `colours` maps a class to that copy's colour.
export class Crowd {
  constructor(pack, name, capacity) {
    this.rig = { root: new THREE.Group(), parts: {} };
    this.rig.root.rotation.order = 'YXZ'; // lean forward, whichever way it faces
    this.group = new THREE.Group();
    this.meshes = [];
    this.capacity = capacity;
    this.n = 0;
    for (const p of packs.get(pack).get(name)) {
      const node = new THREE.Group();
      node.position.copy(p.at);
      this.rig.root.add(node);
      this.rig.parts[p.name] = node;
      for (const { geometry, cls } of p.prims) {
        const mesh = new THREE.InstancedMesh(geometry, sharedMaterial(cls), capacity);
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        mesh.count = 0;
        this.group.add(mesh);
        this.meshes.push({ node, cls, mesh });
      }
    }
  }

  begin() { this.n = 0; }

  add(colours) {
    if (this.n >= this.capacity) return;
    this.rig.root.updateMatrixWorld(true);
    for (const { node, cls, mesh } of this.meshes) {
      mesh.setMatrixAt(this.n, node.matrixWorld);
      if (colours[cls]) mesh.setColorAt(this.n, colours[cls]);
    }
    this.n++;
  }

  end() {
    for (const { mesh } of this.meshes) {
      mesh.count = this.n;
      mesh.visible = this.n > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }
}

// For scenes: true when the pack can be used now. Otherwise starts loading it
// and rebuilds the level with the real models as soon as they arrive.
export function usePack(name, world, core) {
  if (packReady(name)) return true;
  loadPack(name).then((ok) => { if (ok && core.curWorld === world) core.curWorld = null; });
  return false;
}
