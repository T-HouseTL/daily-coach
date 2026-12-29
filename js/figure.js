// The moving trainer: one rig solver for the man and the woman.
// Body frame at rest: faces +z, up +y, the body's own left is +x. Units: metres.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { MOVES } from './moves.js';

const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const BASE = new URL('../assets/figures/', import.meta.url).href;
const FILES = {
  man: { body: 'Superhero_Male_FullBody.gltf', hair: 'Hair_SimpleParted.gltf' },
  woman: { body: 'Superhero_Female_FullBody.gltf', hair: 'Hair_Buns.gltf' },
};
const FINGERS = ['index', 'middle', 'ring', 'pinky'];

// Rotation that carries the frame (a0,b0) to (a,b); b is made square to a.
function frame(a, b) {
  const x = a.clone().normalize();
  const z = b.clone().addScaledVector(x, -b.dot(x));
  if (z.lengthSq() < 1e-8) z.set(x.y, x.z, x.x).addScaledVector(x, -(x.y * x.x + x.z * x.y + x.x * x.z));
  z.normalize();
  return new THREE.Matrix4().makeBasis(x, new THREE.Vector3().crossVectors(z, x), z);
}
function turn(a0, b0, a, b) {
  const m = frame(a, b).multiply(frame(a0, b0).transpose());
  return new THREE.Quaternion().setFromRotationMatrix(m);
}
const mix = (a, b, t) => {
  if (a === undefined) return b;
  if (b === undefined) return a;
  if (typeof a === 'number') return a + (b - a) * t;
  if (Array.isArray(a)) return a.map((v, i) => mix(v, b[i], t));
  if (typeof a === 'object') {
    const o = {};
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) o[k] = mix(a[k], b[k], t);
    return o;
  }
  return t < 0.5 ? a : b;
};
const mx = (v) => [-v[0], v[1], v[2]];
export function mirror(p) {
  const hand = (h) => h && { ...h, p: mx(h.p), f: h.f && mx(h.f), n: h.n && mx(h.n), e: h.e && mx(h.e) };
  const foot = (h) => h && { ...h, p: mx(h.p), t: h.t && mx(h.t), s: h.s && mx(h.s), k: h.k && mx(h.k) };
  const tw = (e) => e && [e[0], -e[1], -e[2]];
  return { ...p, hip: mx(p.hip), up: mx(p.up), front: mx(p.front), chest: tw(p.chest), head: tw(p.head),
    LH: hand(p.RH), RH: hand(p.LH), LF: foot(p.RF), RF: foot(p.LF), glow: p.glow && { ...p.glow, p: mx(p.glow.p) } };
}

class Body {
  constructor(gltf, hair, sex) {
    this.sex = sex;
    this.root = gltf.scene;
    this.bones = {}; this.q0 = {}; this.p0 = {}; this.R = {}; this.P = {};
    this.root.updateMatrixWorld(true);
    this.root.traverse((o) => {
      if (o.isBone) {
        this.bones[o.name] = o;
        this.q0[o.name] = o.getWorldQuaternion(new THREE.Quaternion());
        this.p0[o.name] = o.getWorldPosition(new THREE.Vector3());
      }
      if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; if (/Hair/.test(o.material.name)) o.material.color.set(0x4a2e1c); }
    });
    this.scale = this.p0.thigh_l.y / 0.971;
    this.dress();
    // The hair hangs on the head bone, kept where it was modelled.
    const head = this.bones.Head;
    hair.scene.updateMatrixWorld(true);
    const inv = head.matrixWorld.clone().invert();
    hair.scene.traverse((o) => {
      if (!o.isMesh) return;
      const m = new THREE.Mesh(o.geometry, o.material);
      m.material.color.set(sex === 'man' ? 0x6b4a32 : 0x8a5a38);
      m.castShadow = true; m.matrixAutoUpdate = false; m.matrix.copy(inv);
      head.add(m);
    });
  }

  // Sports clothes, cut by the rest position of the skin so the hem stays sharp.
  dress() {
    const woman = this.sex === 'woman';
    this.root.traverse((o) => {
      if (!o.isMesh || !/Superhero/i.test(o.material.name)) return;
      o.material.onBeforeCompile = (s) => {
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
        const top = woman
          ? 'float t = step(1.03, y) * step(y, 1.365 + 11.0*ax*ax) * step(ax, 0.150);'
          : 'float t = step(0.93, y) * step(y, 1.475 + 6.0*ax*ax) * step(ax, 0.37);';
        const leg = woman
          ? 'float l = step(0.17, y) * step(y, 1.06) * step(ax, 0.40);'
          : 'float l = step(0.60, y) * step(y, 0.985) * step(ax, 0.40);';
        const cTop = 'vec3(0.0,0.42,0.13)';
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;')
          .replace('#include <map_fragment>', `#include <map_fragment>
            { float y = vRest.y; float ax = abs(vRest.x); ${top} ${leg}
              float lum = clamp(dot(diffuseColor.rgb, vec3(0.35,0.5,0.15))*1.2 + 0.55, 0.6, 1.0);
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.075,0.078,0.09)*lum, l);
              diffuseColor.rgb = mix(diffuseColor.rgb, ${cTop}*lum, t); }`);
      };
      o.material.normalScale?.set(0.55, 0.55);
      o.material.needsUpdate = true;
    });
  }

  put(name, parent, R) { // place a bone from its parent, turned by R (a turn away from rest)
    if (parent) this.P[name] = this.p0[name].clone().sub(this.p0[parent]).applyQuaternion(this.R[parent]).add(this.P[parent]);
    this.R[name] = R;
  }
  at(sp, p) { // point given in rest coordinates, carried by a body part
    if (!sp) return V(p).multiplyScalar(this.scale);
    const b = { hip: 'pelvis', chest: 'spine_03', head: 'Head' }[sp];
    return V(p).multiplyScalar(this.scale).sub(this.p0[b]).applyQuaternion(this.R[b]).add(this.P[b]);
  }
  dir(sp, d) {
    const v = V(d);
    if (sp) v.applyQuaternion(this.R[{ hip: 'pelvis', chest: 'spine_03', head: 'Head' }[sp]]);
    return v.normalize();
  }
  limb(a, b, c, T, pole, a0pole) { // two-bone reach
    const S = this.P[a], l1 = this.p0[a].distanceTo(this.p0[b]), l2 = this.p0[b].distanceTo(this.p0[c]);
    const d = T.clone().sub(S); const len = THREE.MathUtils.clamp(d.length(), Math.abs(l1 - l2) + 0.01, (l1 + l2) * 0.9985);
    d.normalize();
    const w = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
    const x = (l1 * l1 - l2 * l2 + len * len) / (2 * len), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    const E = S.clone().addScaledVector(d, x).addScaledVector(w, h), W = S.clone().addScaledVector(d, len);
    const r1 = turn(this.p0[b].clone().sub(this.p0[a]), a0pole, E.clone().sub(S), w);
    const r2 = turn(this.p0[c].clone().sub(this.p0[b]), a0pole, W.clone().sub(E), w);
    this.R[a] = r1; this.P[b] = E; this.R[b] = r2; this.P[c] = W;
    return r2;
  }

  pose(A, B, t) {
    const G = {}; for (const k of ['hip', 'up', 'front', 'chest', 'head', 'curl']) G[k] = mix(A[k], B[k], t);
    const Rp = turn(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), V(G.up), V(G.front));
    this.P.root = new THREE.Vector3(); this.R.root = new THREE.Quaternion();
    this.P.pelvis = V(G.hip).multiplyScalar(this.scale); this.R.pelvis = Rp;
    const eul = (e, f) => new THREE.Quaternion().setFromEuler(new THREE.Euler(...(e || [0, 0, 0]).map((v) => v * f * Math.PI / 180), 'YXZ'));
    let prev = 'pelvis';
    for (const b of ['spine_01', 'spine_02', 'spine_03']) { this.put(b, prev, this.R[prev].clone().multiply(eul(G.chest, 1 / 3))); prev = b; }
    this.put('neck_01', 'spine_03', this.R.spine_03.clone().multiply(eul(G.head, 0.45)));
    this.put('Head', 'neck_01', this.R.neck_01.clone().multiply(eul(G.head, 0.55)));

    for (const [s, K, sg] of [['l', 'LH', 1], ['r', 'RH', -1]]) {
      const a = A[K], b = B[K];
      const T = this.at(a.sp, a.p).lerp(this.at(b.sp, b.p), t);
      const e = this.dir(a.sp, a.e || [sg * 0.35, -0.3, -1]).lerp(this.dir(b.sp, b.e || [sg * 0.35, -0.3, -1]), t);
      // the shoulder blade follows an arm that reaches up or forward
      const Rc = this.R.spine_03, cl = 'clavicle_' + s, up = 'upperarm_' + s;
      this.put(cl, 'spine_03', Rc.clone()); this.put(up, cl, Rc.clone());
      const loc = T.clone().sub(this.P[up]).applyQuaternion(Rc.clone().invert()).normalize();
      const lift = Math.max(0, loc.y) * 26 * Math.PI / 180, fwd = loc.z * 9 * Math.PI / 180;
      this.put(cl, 'spine_03', Rc.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -sg * fwd, sg * lift))));
      this.put(up, cl, this.R[cl]);
      const Rf = this.limb(up, 'lowerarm_' + s, 'hand_' + s, T, e, new THREE.Vector3(0, 0, -1));
      let Rh = Rf.clone();
      if (a.f && b.f) {
        const f = this.dir(a.sp, a.f).lerp(this.dir(b.sp, b.f), t), n = this.dir(a.sp, a.n).lerp(this.dir(b.sp, b.n), t);
        Rh = turn(new THREE.Vector3(sg, 0, 0), new THREE.Vector3(0, -1, 0), f, n);
        // share half the wrist's twist with the forearm, as a real arm does
        const ax = this.p0['hand_' + s].clone().sub(this.p0['lowerarm_' + s]).normalize();
        const rel = Rf.clone().invert().multiply(Rh); if (rel.w < 0) rel.set(-rel.x, -rel.y, -rel.z, -rel.w);
        const ang = 2 * Math.atan2(rel.x * ax.x + rel.y * ax.y + rel.z * ax.z, rel.w);
        this.R['lowerarm_' + s] = Rf.clone().multiply(new THREE.Quaternion().setFromAxisAngle(ax, ang * 0.5));
      }
      this.R['hand_' + s] = Rh;
      const c = (mix(a.c, b.c, t) ?? 12) * Math.PI / 180;
      for (const f of FINGERS) {
        let par = 'hand_' + s; const q = Rh.clone(), st = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -sg * c);
        for (const n of ['01', '02', '03']) { q.multiply(st); this.put(`${f}_${n}_${s}`, par, q.clone()); par = `${f}_${n}_${s}`; }
      }
    }
    for (const [s, K] of [['l', 'LF'], ['r', 'RF']]) {
      const a = A[K], b = B[K], th = 'thigh_' + s;
      const T = this.at(a.sp, a.p).lerp(this.at(b.sp, b.p), t);
      const k = this.dir(a.sp, a.k || [0, 0, 1]).lerp(this.dir(b.sp, b.k || [0, 0, 1]), t);
      this.put(th, 'pelvis', this.R.pelvis);
      this.limb(th, 'calf_' + s, 'foot_' + s, T, k, new THREE.Vector3(0, 0, 1));
      const d = (v, z) => this.dir(v.sp, v[z[0]] || z[1]);
      const toe = d(a, ['t', [0, 0, 1]]).lerp(d(b, ['t', [0, 0, 1]]), t), sole = d(a, ['s', [0, -1, 0]]).lerp(d(b, ['s', [0, -1, 0]]), t);
      this.R['foot_' + s] = turn(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, -1, 0), toe, sole);
      const bend = (mix(a.b, b.b, t) || 0) * Math.PI / 180;
      this.put('ball_' + s, 'foot_' + s, this.R['foot_' + s].clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -bend)));
    }
    this.apply();
    const g = A.glow && B.glow ? mix(A.glow, B.glow, t) : null;
    return g && { at: this.at(A.glow.sp, g.p), r: g.r * this.scale, o: g.o };
  }
  apply() {
    const q = new THREE.Quaternion();
    for (const n in this.R) {
      const b = this.bones[n]; if (!b) continue;
      const par = b.parent, world = this.R[n].clone().multiply(this.q0[n]);
      if (par.isBone && this.R[par.name]) q.copy(this.R[par.name]).multiply(this.q0[par.name]);
      else if (par.isBone) q.copy(this.q0[par.name]); else par.getWorldQuaternion(q);
      b.quaternion.copy(q.clone().invert().multiply(world));
    }
    const b = this.bones.pelvis; b.parent.updateWorldMatrix(true, false);
    b.position.copy(b.parent.worldToLocal(this.P.pelvis.clone()));
  }
}

const cache = {};
// GLTFLoader only warns when a picture is missing, which would leave a white body: check and try again.
async function whole(url, tries = 3) {
  for (let i = 1; ; i++) {
    try {
      const g = await new GLTFLoader().loadAsync(url);
      let gap = false;
      g.scene.traverse((o) => { if (o.isMesh && !o.material.map) gap = true; });
      if (!gap) return g;
      if (i >= tries) throw new Error('The figure could not be loaded completely.');
    } catch (e) { if (i >= tries) throw e; }
    await new Promise((r) => setTimeout(r, 400 * i));
  }
}
function loadBody(sex) {
  return cache[sex] ||= Promise.all([whole(BASE + FILES[sex].body), whole(BASE + FILES[sex].hair)])
    .then(([b, h]) => new Body(b, h, sex))
    .catch((e) => { delete cache[sex]; throw e; });
}

function props(list) {
  const g = new THREE.Group();
  const box = (w, h, d, x, y, z, c = 0x4a4a53) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }));
    m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m;
  };
  for (const p of list || []) {
    if (p === 'mat') box(0.86, 0.012, 2.2, 0, -0.006, 0, 0x3a3a42);
    if (p === 'chair') { box(0.46, 0.045, 0.46, 0, 0.405, -0.02); box(0.46, 0.5, 0.04, 0, 0.74, -0.27); for (const [x, z] of [[-.2, -.22], [.2, -.22], [-.2, .18], [.2, .18]]) box(0.035, 0.385, 0.035, x, 0.19, z); }
    if (p === 'stool') { box(0.42, 0.045, 0.36, 0, 0.4, 0.55); for (const [x, z] of [[-.18, .4], [.18, .4], [-.18, .7], [.18, .7]]) box(0.035, 0.38, 0.035, x, 0.19, z); }
    if (p === 'desk') { box(1.3, 0.04, 0.6, 0, 0.70, 0.62); for (const x of [-.6, .6]) box(0.05, 0.68, 0.5, x, 0.34, 0.62); }
    if (p === 'back') box(1.5, 1.7, 0.05, 0, 0.85, -0.235, 0x3e3e45);
    if (p === 'corner') for (const x of [-1, 1]) box(1.1, 1.9, 0.04, x * 0.389, 0.95, 0.40, 0x3e3e45).rotation.y = x * Math.PI / 4;
    if (p === 'wall') box(1.8, 1.5, 0.05, 0, 0.75, 0.30, 0x3e3e45);
  }
  return g;
}

export class Trainer {
  constructor(canvas) {
    this.canvas = canvas;
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: false });
    this.r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.BasicShadowMap; // PCF compares inside the texture unit and drew the whole floor dark in WebKit;
    this.r.toneMapping = THREE.NeutralToneMapping; this.r.toneMappingExposure = 1.05;
    this.scene = new THREE.Scene();
    this.scene.add(new THREE.HemisphereLight(0xf2f4ff, 0x55555f, 1.5));
    const key = new THREE.DirectionalLight(0xfff3e4, 2.6); key.position.set(2.2, 3.6, 2.4); key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -1.6, right: 1.6, top: 1.9, bottom: -1.6, near: 0.5, far: 8 }); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.02;
    const rim = new THREE.DirectionalLight(0xbfd0ff, 1.5); rim.position.set(-2.5, 2.2, -2.5);
    this.scene.add(key, rim);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(2.6, 48), new THREE.ShadowMaterial({ opacity: 0.38 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -0.013; floor.receiveShadow = true; this.scene.add(floor);
    this.glow = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: 0x2ee06f, transparent: true, opacity: 0, depthTest: false }));
    this.glow.renderOrder = 5; this.scene.add(this.glow);
    this.cam = new THREE.PerspectiveCamera(30, 1, 0.1, 30);
    this.ctl = new OrbitControls(this.cam, canvas);
    Object.assign(this.ctl, { enablePan: false, enableZoom: false, minPolarAngle: 0.35, maxPolarAngle: 1.62, enableDamping: true });
    canvas.style.touchAction = 'pan-y';
    this.time = 0; this.speed = 1; this.playing = true; this.flip = false; // flip = work the other side
    this.last = 0;
    this.ro = new ResizeObserver(() => this.size()); this.ro.observe(canvas);
    this.tick = this.tick.bind(this);
    this.raf = requestAnimationFrame(this.tick);
  }
  async show(moveId, sex = 'man') {
    const token = this.token = {};
    const body = await loadBody(sex);
    if (this.token !== token || this.dead) return;
    if (this.body) this.scene.remove(this.body.root);
    this.body = body; this.scene.add(body.root);
    const same = this.move === MOVES[moveId]; this.move = MOVES[moveId];
    if (!same) {
      if (this.prop) this.scene.remove(this.prop);
      this.prop = props(this.move.props); this.scene.add(this.prop); this.time = 0; this.view();
    }
    this.draw();
  }
  view() {
    const c = this.move.cam || {}, a = (c.az ?? 50) * Math.PI / 180, e = (c.el ?? 14) * Math.PI / 180;
    this.ctl.target.set(...(c.at || [0, 0.85, 0]));
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1, asp = w / h;
    const half = Math.tan(15 * Math.PI / 180), H = c.h ?? 2.05, W = c.w ?? 1.1;
    const d = Math.max(H / 2 / half, W / 2 / (half * asp)) + 0.4;
    this.cam.position.set(Math.sin(a) * Math.cos(e) * d, Math.sin(e) * d, Math.cos(a) * Math.cos(e) * d).add(this.ctl.target);
    this.ctl.update();
  }
  size() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight; if (!w || !h) return;
    this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); if (this.move) this.view();
  }
  get reps() { return this.move ? Math.floor(this.time / this.move.dur) : 0; }
  draw() {
    const m = this.move; if (!m || !this.body) return;
    const n = Math.floor(this.time / m.dur), u = this.time / m.dur - n;
    let k = m.keys; if (m.alt ? n % 2 : this.flip) k = m.keysR ||= m.keys.map(([t, p, go]) => [t, mirror(p), go]);
    let i = 0; while (i < k.length - 2 && u >= k[i + 1][0]) i++;
    let t = (u - k[i][0]) / (k[i + 1][0] - k[i][0]); const go = [k[i][2], k[i + 1][2]]; // swing through a key, or stop softly on it
    t = go[0] ? (go[1] ? t : 1 - (1 - t) ** 2) : go[1] ? t * t : t * t * (3 - 2 * t);
    const g = this.body.pose(k[i][1], k[i + 1][1], t);
    if (g) { this.glow.position.copy(g.at); this.glow.scale.setScalar(g.r); this.glow.material.opacity = g.o; } else this.glow.material.opacity = 0;
    this.r.render(this.scene, this.cam);
  }
  tick(now) {
    if (this.dead) return;
    this.raf = requestAnimationFrame(this.tick);
    const dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
    if (this.playing) this.time += dt * this.speed;
    this.ctl.update(); this.draw();
  }
  dispose() {
    this.dead = true; cancelAnimationFrame(this.raf); this.ro.disconnect(); this.ctl.dispose();
    if (this.body) this.scene.remove(this.body.root);
    this.r.dispose(); // the canvas and its context go with the page element
  }
}
