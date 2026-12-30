// The movements: key poses in metres on a 1.78 m man, scaled for the woman.
// p is the wrist or the ankle. sp:'hip'|'chest'|'head' = the point is carried by that body part.
const rad = (d) => d * Math.PI / 180;
const mx = (v) => v && [-v[0], v[1], v[2]];
const flipH = (h) => ({ ...h, p: mx(h.p), f: mx(h.f), n: mx(h.n), e: mx(h.e) });
const flipF = (h) => ({ ...h, p: mx(h.p), t: mx(h.t), s: mx(h.s), k: mx(h.k) });
const hands = (h) => ({ LH: h, RH: flipH(h) });
const feet = (f) => ({ LF: f, RF: flipF(f) });
const Y = [0, 1, 0], Z = [0, 0, 1], DOWN = [0, -1, 0];
const lean = (d) => ({ up: [0, Math.cos(rad(d)), Math.sin(rad(d))], front: [0, -Math.sin(rad(d)), Math.cos(rad(d))] });

// Straight body tipped forward by d degrees around a fixed rest point (y0,z0) that sits at (yw,zw).
function rigid(d, yw, zw, y0, z0) {
  const { up, front } = lean(d);
  const w = (x, y, z) => [x, yw + (y - y0) * up[1] + (z - z0) * front[1], zw + (y - y0) * up[2] + (z - z0) * front[2]];
  return { up, front, w, hip: w(0, 0.949, -0.043) };
}
const onToes = (d, zb) => rigid(d, 0.03, zb, 0.015, 0.055);
const toeFeet = (r, d) => feet({ p: r.w(0.09, 0.086, -0.088), t: r.front, s: r.up.map((v) => -v), b: d, k: r.front });

const hang = { p: [0.29, 0.98, -0.03], f: [0.08, -1, 0.1], n: [-1, 0, 0], e: [0.2, 0, -1], c: 16 };
const onHip = { sp: 'hip', p: [0.215, 1.05, 0.02], f: [-0.45, -0.45, 0.8], n: [-0.9, -0.1, -0.5], e: [1, 0, -0.55], c: 18 };
const flat = { p: [0.114, 0.086, -0.088], t: Z, s: DOWN, k: Z };
const STAND = { hip: [0, 0.944, -0.043], up: Y, front: Z, chest: [0, 0, 0], head: [0, 0, 0], ...hands(hang), ...feet(flat) };
const LIE = { up: [0, 0, -1], front: Y };
const bentFoot = { p: [0.125, 0.086, 0.42], t: Z, s: DOWN, k: Y };
const floorHand = { p: [0.36, 0.045, -0.06], f: [0.05, 0, 1], n: DOWN, e: [1, 0.1, 0], c: 6 };
const SUPINE = { hip: [0, 0.125, 0], ...LIE, chest: [0, 0, 0], head: [4, 0, 0], ...hands(floorHand), ...feet(bentFoot) };
const seatFoot = { p: [0.12, 0.086, 0.42], t: Z, s: DOWN, k: [0, 0.5, 1] };
const SEAT = { hip: [0, 0.525, -0.06], up: Y, front: Z, chest: [0, 0, 0], head: [0, 0, 0], ...hands({ p: [0.15, 0.635, 0.19], f: [-0.1, -0.1, 1], n: DOWN, e: [0.6, -0.2, -1], c: 10 }), ...feet(seatFoot) };
const hold = (dur, a, b) => ({ dur, keys: [[0, a], [0.5, b], [1, a]] });
const rep = (dur, a, b) => ({ dur, keys: [[0, a], [0.45, b], [0.58, b], [1, a]] });

const M = {};
{ // push-up family
  const hand = { p: [0.30, 0.045, 0.62], f: [0, 0, 1], n: DOWN, e: [0.75, 0.25, -1], c: 2 };
  const P = (d, o = {}) => { const r = onToes(d, -0.76); return { hip: r.hip, up: r.up, front: r.front, chest: [0, 0, 0], head: [-8, 0, 0], ...hands(hand), ...toeFeet(r, d), ...o }; };
  M.pushup = { ...rep(3, P(74.6), P(86.6)), props: ['mat'], cam: { az: 62, el: 13, at: [0, 0.27, 0.0], h: 1.0, w: 2.25 } };
  const wide = hands({ ...hand, p: [0.40, 0.045, 0.60], f: [0.1, 0, 1], e: [1, 0.25, -0.75] });
  M.widePushup = { ...M.pushup, ...rep(3, P(75.4, wide), P(86.6, wide)) };
  const near = hands({ ...hand, p: [0.115, 0.045, 0.56], f: [-0.3, 0, 1], e: [0.25, 0.3, -1] });
  M.closePushup = { ...M.pushup, ...rep(3, P(74.6, near), P(85.6, near)) };
  const I = (d, x = 0.28, e = [0.75, 0.1, -1]) => { const r = onToes(d, -0.70); return { hip: r.hip, up: r.up, front: r.front, chest: [0, 0, 0], head: [-6, 0, 0], ...hands({ p: [x, 0.765, 0.36], f: [0, 0, 1], n: DOWN, e, c: 4 }), ...toeFeet(r, d) }; };
  M.inclinePushup = { ...rep(3, I(40), I(51)), props: ['desk'], cam: { az: 68, el: 10, at: [0, 0.75, 0], h: 1.75, w: 1.6 } };
  M.inclineClosePushup = { ...M.inclinePushup, ...rep(3, I(40, 0.115, [0.25, 0.2, -1]), I(50, 0.115, [0.25, 0.2, -1])) };
  const K = (d) => { const r = rigid(d, 0.065, -0.36, 0.542, -0.02); return { hip: r.hip, up: r.up, front: r.front, chest: [0, 0, 0], head: [-8, 0, 0], ...hands(hand), ...feet({ p: [0.09, 0.10, -0.80], t: [0, -0.25, -1], s: [0, 1, -0.25], k: [0, -1, 0.35] }) }; };
  M.kneePushup = { ...rep(3, K(61), K(83)), props: ['mat'], cam: { az: 62, el: 13, at: [0, 0.27, 0.05], h: 1.05, w: 2.1 } };
  const F = (d) => { const r = onToes(d, -0.80), s = r.w(0.2, 1.455, -0.065); return { hip: r.hip, up: r.up, front: r.front, chest: [2, 0, 0], head: [-6, 0, 0], ...hands({ p: [0.17, 0.055, s[2] + 0.245], f: Z, n: [-1, 0, 0], e: [0.2, -1, -0.3], c: 62 }), ...toeFeet(r, d) }; };
  M.plank = { ...hold(4, F(83.8), F(83.4)), props: ['mat'], cam: { az: 62, el: 13, at: [0, 0.2, 0.0], h: 0.95, w: 2.25 } };
  const top = P(75), drive = P(76, { RF: { p: [-0.10, 0.20, 0.16], t: [0, -1, -0.15], s: [0, 0.15, -1], k: [0, -0.2, 1], b: 10 } });
  M.climber = { dur: 0.55, alt: true, keys: [[0, top], [0.5, drive], [1, top]], props: ['mat'], cam: { az: 62, el: 12, at: [0, 0.27, 0.0], h: 1.0, w: 2.25 } };
  const pk = (hip, d, h) => ({ hip, up: [0, -Math.sin(rad(d)), Math.cos(rad(d))], front: [0, -Math.cos(rad(d)), -Math.sin(rad(d))], chest: [28, 0, 0], head: [h, 0, 0], ...hands({ p: [0.29, 0.045, 0.38], f: Z, n: DOWN, e: [0.7, 0.2, -1], c: 2 }), ...feet({ p: [0.11, 0.135, -0.65], t: [0, -0.42, 0.9], s: [0, -0.9, -0.42], k: Z, b: 25 }) });
  M.pike = { ...rep(3.4, pk([0, 0.82, -0.27], 36, 0), pk([0, 0.79, -0.19], 43, -14)), props: ['mat'], cam: { az: 70, el: 10, at: [0, 0.45, -0.1], h: 1.15, w: 1.5 } };
}
{ // side plank, right forearm down, chest towards +x
  const a = rad(13.7), up = [0, Math.sin(a), Math.cos(a)], front = [1, 0, 0];
  const S = (dy) => {
    const w = (x, y, z) => [z, 0.165 + dy + x * Math.cos(a) + y * Math.sin(a), -0.78 - x * Math.sin(a) + y * Math.cos(a)];
    const sh = w(-0.212, 1.455, -0.065), hip = w(0, 0.949, -0.043);
    return { hip, up, front, chest: [0, 0, 0], head: [0, 0, 0], LH: onHip, RH: { p: [sh[0] + 0.24, 0.05, sh[2]], f: [1, 0, 0], n: DOWN, e: [-0.3, -1, 0], c: 8 },
      RF: { p: [-0.05, 0.062, -0.70], t: front, s: up.map((v) => -v), k: front }, LF: { p: [-0.05, 0.155, -0.70], t: front, s: up.map((v) => -v), k: front } };
  };
  M.sidePlank = { ...hold(4, S(0), S(0.006)), props: ['mat'], cam: { az: 72, el: 12, at: [0, 0.27, 0.05], h: 1.0, w: 2.3 } };
}
{ // legs, standing
  const wide = feet({ p: [0.19, 0.086, -0.088], t: [0.28, 0, 1], s: DOWN, k: [0.35, 0, 1] });
  const fwd = (y, z) => hands({ p: [0.17, y, z], f: Z, n: DOWN, e: [0.7, -0.6, -0.4], c: 6 });
  M.squat = { ...rep(3.4, { ...STAND, hip: [0, 0.935, -0.043], ...wide, ...fwd(1.36, 0.40) }, { ...STAND, hip: [0, 0.49, -0.29], ...lean(34), chest: [-6, 0, 0], head: [-18, 0, 0], ...wide, ...fwd(0.98, 0.47) }), cam: { az: 52, el: 10, at: [0, 0.86, 0.05], h: 2.0, w: 1.2 } };
  const narrow = { ...flat, p: [0.10, 0.086, -0.088] }, hh = hands(onHip);
  const L0 = { ...STAND, ...hh, ...feet(narrow) };
  const air = { p: [-0.10, 0.24, -0.46], t: [0, -0.7, 0.7], s: [0, -0.7, -0.7], k: Z, b: 20 };
  const back = { p: [-0.10, 0.185, -0.80], t: [0, -0.8, 0.6], s: [0, -0.6, -0.8], k: [0, -0.6, 1], b: 53 };
  M.lunge = { dur: 3.4, alt: true, keys: [[0, L0], [0.2, { ...L0, hip: [0, 0.90, -0.10], RF: air }], [0.33, { ...L0, hip: [0, 0.80, -0.26], RF: back }], [0.5, { ...L0, hip: [0, 0.575, -0.31], RF: back }], [0.58, { ...L0, hip: [0, 0.575, -0.31], RF: back }], [0.75, { ...L0, hip: [0, 0.82, -0.24], RF: back }], [0.87, { ...L0, hip: [0, 0.91, -0.10], RF: air }], [1, L0]], cam: { az: 66, el: 9, at: [0, 0.86, -0.18], h: 2.0, w: 1.3 } };
  const far = feet({ p: [0.50, 0.086, -0.088], t: [0.22, 0, 1], s: DOWN, k: [0.3, 0, 1] });
  const clasp = hands({ sp: 'chest', p: [0.07, 1.27, 0.25], f: [-0.55, 0.75, 0.1], n: [-0.8, -0.5, -0.2], e: [0.8, -0.8, -0.1], c: 30 });
  M.sideLunge = { dur: 3.6, alt: true, keys: [[0, { ...STAND, hip: [0, 0.855, -0.043], ...far, ...clasp }], [0.45, { ...STAND, hip: [0.34, 0.51, -0.24], ...lean(32), chest: [-4, 0, 0], head: [-16, 0, 0], ...far, ...clasp }], [0.57, { ...STAND, hip: [0.34, 0.51, -0.24], ...lean(32), chest: [-4, 0, 0], head: [-16, 0, 0], ...far, ...clasp }], [1, { ...STAND, hip: [0, 0.855, -0.043], ...far, ...clasp }]], cam: { az: 20, el: 9, at: [0, 0.84, 0], h: 1.95, w: 1.6 } };
  const up = feet({ p: [0.114, 0.160, -0.0125], t: [0, -0.62, 0.785], s: [0, -0.785, -0.62], k: Z, b: 38 });
  M.calfRaise = { dur: 2.6, keys: [[0, { ...STAND, ...hh }], [0.3, { ...STAND, hip: [0, 1.018, 0.015], ...hh, ...up }], [0.55, { ...STAND, hip: [0, 1.018, 0.015], ...hh, ...up }], [1, { ...STAND, ...hh }]], cam: { az: 62, el: 8, at: [0, 0.90, 0], h: 2.05, w: 1.0 } };
  const lift = { p: [-0.11, 0.50, 0.20], t: [0, -0.35, 1], s: [0, -1, -0.35], k: [0, 0.4, 1] };
  M.march = { dur: 0.65, alt: true, keys: [[0, STAND], [0.5, { ...STAND, hip: [0, 0.946, -0.03], chest: [0, -6, 0], RF: lift, LH: { p: [0.25, 1.17, 0.24], f: [-0.05, 0.6, 0.8], n: [-1, 0, 0], e: [0.3, -0.5, -1], c: 45 }, RH: { p: [-0.29, 1.06, -0.20], f: [0, -0.6, 0.8], n: [1, 0, 0], e: [-0.2, 0.3, -1], c: 45 } }], [1, STAND]], cam: { az: 45, el: 8, at: [0, 0.88, 0], h: 2.05, w: 1.0 } };
  M.chestOpener = { dur: 4, keys: [[0, { ...STAND, chest: [8, 0, 0], ...hands({ p: [0.15, 1.40, 0.42], f: Z, n: [-1, 0, 0], e: [0.8, -0.5, 0], c: 8 }) }], [0.4, { ...STAND, chest: [-9, 0, 0], head: [-3, 0, 0], ...hands({ p: [0.655, 1.42, -0.20], f: [1, 0, -0.3], n: [0.25, 0.25, 1], e: [0.2, -1, -0.3], c: 6 }) }], [0.62, { ...STAND, chest: [-9, 0, 0], head: [-3, 0, 0], ...hands({ p: [0.655, 1.42, -0.20], f: [1, 0, -0.3], n: [0.25, 0.25, 1], e: [0.2, -1, -0.3], c: 6 }) }], [1, { ...STAND, chest: [8, 0, 0], ...hands({ p: [0.15, 1.40, 0.42], f: Z, n: [-1, 0, 0], e: [0.8, -0.5, 0], c: 8 }) }]], cam: { az: 32, el: 8, at: [0, 1.22, 0], h: 1.35, w: 1.45 } };
  const h = (y) => ({ ...STAND, head: [0, y, 0] });
  M.neck = { dur: 8, keys: [[0, h(0)], [0.17, h(58)], [0.4, h(58)], [0.5, h(0)], [0.67, h(-58)], [0.9, h(-58)], [1, h(0)]], cam: { az: 14, el: 6, at: [0, 1.38, 0], h: 1.0, w: 0.9 } };
  const HF = (y, z, c) => ({ ...STAND, hip: [0, y, z], chest: [c, 0, 0], ...hh, LF: { p: [0.12, 0.086, 0.38], t: Z, s: DOWN, k: [0, 0.6, 1] }, RF: { p: [-0.11, 0.10, -0.50], t: [0, -0.2, -1], s: [0, 1, -0.2], k: [0, -1, 0.6] } });
  M.hipFlexor = { dur: 5, keys: [[0, HF(0.472, -0.03, 0)], [0.35, HF(0.435, 0.10, -4)], [0.7, HF(0.435, 0.10, -4)], [1, HF(0.472, -0.03, 0)]], props: ['mat'], cam: { az: 66, el: 9, at: [0, 0.62, 0], h: 1.5, w: 1.2 } };
}
{ // on the back
  const cam = { az: 62, el: 16, at: [0, 0.24, 0.0], h: 1.0, w: 2.0 };
  M.bridge = { dur: 3.4, keys: [[0, SUPINE], [0.35, { ...SUPINE, hip: [0, 0.355, -0.067], up: [0, -0.48, -0.877], front: [0, 0.877, -0.48], head: [28, 0, 0] }], [0.62, { ...SUPINE, hip: [0, 0.355, -0.067], up: [0, -0.48, -0.877], front: [0, 0.877, -0.48], head: [28, 0, 0] }], [1, SUPINE]], props: ['mat'], cam };
  const armUp = { p: [0.2, 0.585, -0.50], f: [0, 1, 0], n: [-1, 0, 0], e: [1, 0, 0.3], c: 8 };
  const table = { p: [0.115, 0.55, 0.42], t: [0, 1, 0.12], s: [0, -0.12, 1], k: [0, 1, -0.3] };
  const DB = { ...SUPINE, ...hands(armUp), ...feet(table) };
  const DBx = { ...DB, LH: { p: [0.22, 0.20, -0.985], f: [0, 0.15, -1], n: [-1, 0, 0], e: [1, 0.4, 0], c: 8 }, RF: { p: [-0.115, 0.16, 0.84], t: [0, 1, 0.3], s: [0, -0.3, 1], k: Y } };
  M.deadBug = { dur: 3.6, alt: true, keys: [[0, DB], [0.5, DBx], [0.6, DBx], [1, DB]], props: ['mat'], cam: { az: 62, el: 16, at: [0, 0.30, -0.05], h: 1.0, w: 2.2 } };
  const ear = hands({ sp: 'head', p: [0.13, 1.65, -0.07], f: [-0.75, 0.5, -0.25], n: [-0.7, 0, 0.9], e: [1, 0.05, 0.12], c: 14 });
  const BC = { ...SUPINE, chest: [34, 0, 0], head: [14, 0, 0], ...ear, ...feet({ p: [0.115, 0.38, 0.55], t: [0, 0.8, 0.6], s: [0, -0.6, 0.8], k: Y }) };
  const BCx = { ...BC, chest: [40, -40, 0], LH: { ...ear.LH, e: [1, 0, 0.75] }, RF: { p: [-0.10, 0.42, 0.24], t: [0, 0.6, 0.8], s: [0, -0.8, 0.6], k: [0.1, 1, -0.6] }, LF: { p: [0.115, 0.27, 0.83], t: [0, 0.5, 0.85], s: [0, -0.85, 0.5], k: Y } };
  M.bicycle = { dur: 1.2, alt: true, keys: [[0, BC], [0.5, BCx], [1, BC]], props: ['mat'], cam: { az: 58, el: 16, at: [0, 0.28, 0.08], h: 1.0, w: 2.0 } };
  const HO = (y) => ({ ...SUPINE, hip: [0, 0.12, 0], chest: [26, 0, 0], head: [10, 0, 0], ...hands({ sp: 'chest', p: [0.19, 1.93, 0.04], f: [0, 1, 0.05], n: [-0.8, 0, 0.6], e: [1, 0, 0], c: 6 }), ...feet({ p: [0.07, y, 0.87], t: [0, 0.35, 1], s: [0, -1, 0.35], k: Y }) });
  M.hollow = { ...hold(4, HO(0.30), HO(0.315)), props: ['mat'], cam: { az: 66, el: 14, at: [0, 0.27, 0.05], h: 1.0, w: 2.4 } };
  const g = (r, o) => ({ sp: 'hip', p: [0, 0.90, 0.0], r, o });
  M.kegel = { dur: 6, keys: [[0, { ...SUPINE, glow: g(0.10, 0.12) }], [0.12, { ...SUPINE, glow: g(0.065, 0.8) }], [0.5, { ...SUPINE, glow: g(0.065, 0.8) }], [0.62, { ...SUPINE, glow: g(0.10, 0.12) }], [1, { ...SUPINE, glow: g(0.10, 0.12) }]], props: ['mat'], cam };
  const B = (z, r, o) => ({ ...SUPINE, ...hands({ sp: 'hip', p: [0.17, 1.13, 0.135 + z], f: [-1, -0.05, 0], n: [0, 0, -1], e: [1, 0.1, -0.25], c: 8 }), glow: { sp: 'hip', p: [0, 1.10, 0.03], r, o } });
  M.bellyBreath = { dur: 10, keys: [[0, B(0, 0.07, 0.12)], [0.4, B(0.028, 0.125, 0.5)], [1, B(0, 0.07, 0.12)]], props: ['mat'], cam };
  const W = (t, s) => ({ ...SUPINE, hip: [0, 0.125, 0.10], ...hands({ ...floorHand, p: [0.36, 0.045, 0.02] }), ...feet({ p: [0.10, 0.985, 0.17], t, s, k: [0, 0, -1] }) });
  M.legsUp = { dur: 4.8, keys: [[0, W([0, 0.1, -1], [0, 1, 0.1])], [0.4, W([0, 0.85, -0.5], [0, 0.5, 0.85])], [0.5, W([0, 0.85, -0.5], [0, 0.5, 0.85])], [0.9, W([0, 0.1, -1], [0, 1, 0.1])], [1, W([0, 0.1, -1], [0, 1, 0.1])]], props: ['mat', 'wall'], cam: { az: 104, el: 10, at: [0, 0.52, -0.2], h: 1.3, w: 1.35 } };
}
{ // on the front and on the side
  const WP = (h) => ({ hip: [0, 0.150, -0.05], up: Z, front: DOWN, chest: [-16, 0, 0], head: [-4, 0, 0], ...hands(h), ...feet({ p: [0.11, 0.10, -0.92], t: [0, -0.3, -1], s: [0, 1, -0.3], k: DOWN }) });
  const far = { p: [0.21, 0.28, 0.93], f: [0, 0.1, 1], n: [-0.5, -0.8, 0], e: [1, 0, 0], c: 6 }, w = { p: [0.47, 0.25, 0.46], f: [0.25, 0.1, 1], n: [-0.4, -0.9, 0], e: [0.3, 0.1, -1], c: 12 };
  M.wPull = { dur: 3.4, keys: [[0, WP(far)], [0.4, WP(w)], [0.6, WP(w)], [1, WP(far)]], props: ['mat'], cam: { az: 48, el: 24, at: [0, 0.18, 0], h: 1.0, w: 2.2 } };
  const IT = (y) => ({ hip: [0, 0.165, 0], up: [0, 0.17, 0.985], front: [1, 0, 0], chest: [0, 0, -32], head: [0, 0, -4], LH: { p: [0.27, 0.05, 0.20], f: [0.3, 0, 1], n: DOWN, e: [0.3, 0.6, -0.8], c: 4 }, RH: { p: [0.17, 0.05, 0.50], f: [1, 0, 0.1], n: DOWN, e: [-0.3, -1, 0.1], c: 6 },
    RF: { p: [0.03, y, -0.85], t: [1, 0, 0], s: [0, 0.05, -1], k: [1, 0, 0] }, LF: { p: [0.34, 0.086, -0.36], t: [1, 0, -0.25], s: DOWN, k: [0.45, 1, 0.1] } });
  M.innerThigh = { ...rep(2.6, IT(0.07), IT(0.30)), props: ['mat'], cam: { az: 72, el: 16, at: [0, 0.32, -0.12], h: 1.15, w: 2.0 } };
}
{ // seated and lymph
  const up = feet({ p: [0.12, 0.160, 0.4955], t: [0, -0.62, 0.785], s: [0, -0.785, -0.62], k: [0, 0.5, 1], b: 38 });
  const cam = { az: 58, el: 9, at: [0, 0.70, 0.1], h: 1.6, w: 1.1 };
  M.soleus = { dur: 1.8, keys: [[0, SEAT], [0.4, { ...SEAT, ...up }], [0.55, { ...SEAT, ...up }], [0.85, SEAT], [1, SEAT]], props: ['chair'], cam };
  const upper = { az: 22, el: 6, at: [0, 1.28, 0.05], h: 1.15, w: 1.0 };
  const N = (p) => ({ ...STAND, head: [-3, 6, 0], LH: { sp: 'chest', p, f: [-0.85, 0.45, -0.15], n: [-0.15, -0.35, -1], e: [0.5, -1, 0.1], c: 10 } });
  M.lymphNeck = { dur: 2.6, alt: true, keys: [[0, N([0.045, 1.405, 0.165])], [0.55, N([0.075, 1.365, 0.17])], [0.8, N([0.06, 1.39, 0.195])], [1, N([0.045, 1.405, 0.165])]], cam: upper };
  const A = (p) => ({ ...STAND, head: [14, 14, 0], LH: { p: [0.30, 1.19, 0.38], f: [0, 0.1, 1], n: [-0.3, 1, 0], e: [0.5, -1, -0.2], c: 14 }, RH: { p, f: [1, 0, 0.35], n: [0.1, -1, -0.1], e: [-0.9, -0.5, 0.1], c: 14 } });
  M.lymphArm = { dur: 3, keys: [[0, A([0.17, 1.265, 0.32])], [0.6, A([0.10, 1.36, 0.17])], [0.8, A([0.13, 1.40, 0.28])], [1, A([0.17, 1.265, 0.32])]], cam: upper };
  const C = (x, y) => ({ ...STAND, head: [16, 0, 0], RH: { sp: 'hip', p: [-0.12 + x, 1.10 + y, 0.155], f: [1, 0, 0.05], n: [0, 0, -1], e: [-1, -0.3, -0.3], c: 10 }, LH: { sp: 'hip', p: [0.12 + x, 1.115 + y, 0.18], f: [-1, 0, 0.05], n: [0, 0, -1], e: [1, -0.3, -0.3], c: 10 } });
  M.lymphBelly = { dur: 3.6, keys: [[0, C(0, -0.05)], [0.25, C(-0.055, 0)], [0.5, C(0, 0.05)], [0.75, C(0.055, 0)], [1, C(0, -0.05)]], cam: { ...upper, at: [0, 1.2, 0.05] } };
  const G = (z, y = 0) => ({ ...SEAT, ...lean(24), head: [14, 0, 0], LH: { p: [0.235, 0.60 + y, z], f: [-0.5, -0.1, 0.9], n: [-0.8, -0.6, 0], e: [0.9, 0.1, -0.7], c: 22 }, RH: { p: [-0.0, 0.625 + y, z], f: [0.55, -0.1, 0.8], n: [0.6, -0.8, 0], e: [-0.9, 0.1, -0.7], c: 22 } });
  M.lymphLeg = { dur: 3, keys: [[0, G(0.27)], [0.6, G(0.09)], [0.8, G(0.18, 0.06)], [1, G(0.27)]], props: ['chair'], cam };
}
{ // lymph claps: one cupped hand taps a spot, lifts off, taps again
  const CUP = 24, upper = { az: 24, el: 6, at: [0, 1.28, 0.05], h: 1.15, w: 1.0 };
  const tap = (off, on, more) => ({ dur: 0.9, keys: [[0, off], [0.45, on], [0.6, on], [1, off]], ...more });
  const HA = (x) => ({ ...STAND, head: [10, 0, 0], ...hands({ p: [x, 1.18, 0.30], f: [-0.12, 0.35, 0.93], n: [-1, 0, 0], e: [0.7, -0.7, -0.4], c: CUP }) });
  M.clapHands = tap(HA(0.13), HA(0.035), { cam: upper });
  const CO = (z) => ({ ...STAND, head: [4, 8, 0], RH: { sp: 'chest', p: [-0.035, 1.345, z], f: [0.9, 0.35, -0.2], n: [0.15, -0.1, -1], e: [-0.6, -1, 0.1], c: CUP } });
  M.clapCollar = tap(CO(0.27), CO(0.175), { cam: upper });
  const AP = (x, z) => ({ ...STAND, head: [2, 8, 0], LH: { p: [0.21, 1.66, -0.10], f: [-0.8, 0.1, -0.4], n: [-0.3, 0, 1], e: [1, 0.35, 0.1], c: 14 }, RH: { sp: 'chest', p: [x, 1.27, z], f: [0.9, 0.15, -0.45], n: [0.45, 0.2, -0.9], e: [-0.6, -1, 0.2], c: CUP } });
  M.clapArmpit = tap(AP(0.01, 0.30), AP(0.055, 0.20), { cam: { ...upper, at: [0, 1.36, 0.05], h: 1.25 } });
  const EL = (y) => ({ ...STAND, head: [14, 14, 0], LH: { p: [0.30, 1.19, 0.38], f: [0, 0.1, 1], n: [-0.3, 1, 0], e: [0.5, -1, -0.2], c: 14 }, RH: { p: [0.13, y, 0.20], f: [1, -0.15, 0.1], n: [0, -1, 0], e: [-0.9, -0.5, 0.1], c: CUP } });
  M.clapElbow = tap(EL(1.36), EL(1.255), { cam: upper });
  const BE = (y, z, f) => ({ ...STAND, head: [14, 0, 0], ...hands({ sp: 'hip', p: [0.13, y, z], f, n: [0, 0, -1], e: [1, -0.3, -0.3], c: CUP }) });
  M.clapBelly = tap(BE(1.06, 0.26, [-1, 0, 0.05]), BE(1.06, 0.165, [-1, 0, 0.05]), { cam: { ...upper, at: [0, 1.2, 0.05] } });
  M.clapGroin = tap(BE(0.99, 0.26, [-0.35, -0.9, 0]), BE(0.99, 0.155, [-0.35, -0.9, 0]), { cam: { ...upper, at: [0, 1.1, 0.05], h: 1.3 } });
  const KN = (y) => ({ ...SEAT, ...lean(34), head: [10, 0, 0], ...hands({ p: [0.24, y, 0.33], f: [-0.9, 0.1, 0.3], n: [0, 1, 0], e: [0.9, 0.2, -0.6], c: CUP }) });
  M.clapKnee = tap(KN(0.31), KN(0.38), { props: ['chair'], cam: { az: 58, el: 4, at: [0, 0.70, 0.1], h: 1.6, w: 1.1 } });
}
{ // moves added 29 Dec 2026. A third value of 1 in a key means: swing through, do not stop there.
  const HH = (y, z) => ({ ...STAND, hip: [0, y, z] });
  const tip = feet({ p: [0.114, 0.140, -0.035], t: [0, -0.45, 0.89], s: [0, -0.89, -0.45], k: Z, b: 27 });
  M.hops = { dur: 0.6, keys: [[0, HH(0.922, -0.045)], [0.5, { ...HH(0.995, 0), ...tip }], [1, HH(0.922, -0.045)]], cam: { az: 62, el: 8, at: [0, 0.90, 0], h: 2.05, w: 1.0 } };
  const loose = hands({ p: [0.46, 1.10, 0.06], f: [0.6, -0.75, 0.1], n: [-0.5, -0.4, 0.6], e: [0.3, -0.2, -1], c: 18 });
  const round = { ...STAND, chest: [0, 48, 0], head: [0, 22, 0], LH: { p: [0.02, 1.02, -0.27], f: [-1, -0.2, -0.1], n: [0, 0, -1], e: [1, 0, -0.6], c: 18 }, RH: { p: [0.17, 1.10, 0.27], f: [0.9, -0.3, -0.1], n: [0, 0, -1], e: [-0.7, -0.4, 0.8], c: 18 },
    RF: { p: [-0.114, 0.125, -0.05], t: [0.25, -0.35, 0.9], s: [0, -0.93, -0.35], k: [0.25, 0, 1], b: 20 } };
  M.twist = { dur: 1.3, alt: true, keys: [[0, { ...STAND, ...loose }, 1], [0.5, round], [1, { ...STAND, ...loose }, 1]], cam: { az: 24, el: 8, at: [0, 0.90, 0], h: 2.05, w: 1.15 } };
  const armsUp = hands({ p: [0.20, 1.50, 0.50], f: [0, 0.35, 1], n: DOWN, e: [0.7, -0.6, -0.2], c: 10 });
  const armsBack = hands({ p: [0.27, 1.02, -0.36], f: [0.05, -0.8, -0.6], n: [-1, 0, 0], e: [0.3, 0.3, -1], c: 12 });
  M.armSwing = { dur: 1.8, keys: [[0, { ...HH(0.990, 0.01), ...tip, ...armsUp }], [0.25, HH(0.940, -0.043), 1], [0.5, { ...HH(0.905, -0.075), ...lean(6), ...armsBack }], [0.75, HH(0.940, -0.043), 1], [1, { ...HH(0.990, 0.01), ...tip, ...armsUp }]], cam: { az: 70, el: 8, at: [0, 0.92, 0.05], h: 2.05, w: 1.2 } };
  const front = hands({ p: [0.12, 1.40, 0.50], f: Z, n: [-1, 0, 0], e: [0.8, -0.5, 0], c: 8 }), open = hands({ p: [0.62, 1.40, -0.14], f: [1, 0, -0.25], n: [0.2, 0, 1], e: [0.2, -1, -0.3], c: 8 });
  M.chairTap = { dur: 0.75, alt: true, keys: [[0, { ...STAND, ...front }], [0.5, { ...STAND, hip: [0.02, 0.940, -0.05], ...open, RF: { p: [-0.10, 0.553, 0.33], t: [0, -0.45, 0.9], s: [0, -0.9, -0.45], k: [0, 0.5, 1], b: 20 } }], [1, { ...STAND, ...front }]], props: ['stool'], cam: { az: 52, el: 9, at: [0, 0.88, 0.1], h: 2.05, w: 1.35 } };
  const wide = feet({ p: [0.19, 0.086, -0.088], t: [0.28, 0, 1], s: DOWN, k: [0.35, 0, 1] });
  const high = hands({ p: [0.24, 1.93, 0.04], f: [0, 1, 0.05], n: [-1, 0, 0.2], e: [1, 0, 0.2], c: 6 });
  const S0 = { ...STAND, ...wide, hip: [0, 0.935, -0.043], ...high };
  const S1 = { ...STAND, ...wide, hip: [0, 0.78, -0.16], ...lean(18), chest: [-3, 0, 0], ...hands({ p: [0.30, 1.22, 0.42], f: [0.1, -0.3, 1], n: [-1, -0.2, 0], e: [0.7, -0.6, -0.4], c: 8 }) };
  const S2 = { ...STAND, ...wide, hip: [0, 0.58, -0.28], ...lean(40), chest: [-4, 0, 0], head: [-18, 0, 0], ...hands({ p: [0.32, 0.72, -0.34], f: [0.05, -0.5, -0.85], n: [-1, 0, 0], e: [0.4, 0.5, -1], c: 10 }) };
  M.swingSquat = { dur: 3, keys: [[0, S0], [0.25, S1, 1], [0.5, S2], [0.75, S1, 1], [1, S0]], cam: { az: 60, el: 9, at: [0, 0.98, 0.0], h: 2.3, w: 1.3 } };
  const plieFeet = feet({ p: [0.43, 0.086, -0.06], t: [0.62, 0, 0.78], s: DOWN, k: [0.75, 0, 0.66] });
  const Q = (y, o) => ({ ...STAND, ...plieFeet, hip: [0, y, -0.043], ...o });
  M.plie = { dur: 3.6, keys: [[0, Q(0.86, high)], [0.25, Q(0.72, hands({ p: [0.66, 1.18, 0.10], f: [1, 0, 0.1], n: [0, -1, 0.2], e: [0.2, -0.6, -1], c: 6 })), 1], [0.5, Q(0.55, hands({ p: [0.10, 0.62, 0.34], f: [-0.6, -0.7, 0.2], n: [0, -0.2, -1], e: [1, 0, -0.1], c: 10 }))], [0.75, Q(0.72, hands({ p: [0.66, 1.18, 0.10], f: [1, 0, 0.1], n: [0, -1, 0.2], e: [0.2, -0.6, -1], c: 6 })), 1], [1, Q(0.86, high)]], cam: { az: 18, el: 8, at: [0, 0.95, 0], h: 2.25, w: 1.6 } };
  const palms = hands({ sp: 'chest', p: [0.012, 1.29, 0.27], f: [0, 1, 0.12], n: [-1, 0, 0], e: [1, -0.35, -0.1], c: 4 });
  M.horse = { ...hold(4, Q(0.555, palms), Q(0.545, palms)), cam: { az: 18, el: 8, at: [0, 0.75, 0], h: 1.75, w: 1.5 } };
  const D = (y) => ({ ...STAND, hip: [0, y, -0.25], ...lean(26), chest: [-4, 0, 0], head: [-16, 0, 0], ...feet({ p: [0.23, 0.086, -0.05], t: [0.5, 0, 0.87], s: DOWN, k: [0.7, 0.45, 0.8] }), ...palms });
  M.deepSquat = { ...hold(5, D(0.30), D(0.285)), props: ['mat'], cam: { az: 36, el: 10, at: [0, 0.52, 0], h: 1.35, w: 1.2 } };
  const back = hands({ p: [0.27, 0.05, -0.60], f: [0.35, 0, -1], n: DOWN, e: [0.5, 0.1, -1], c: 4 });
  const HS = { hip: [0, 0.115, -0.18], ...lean(-22), chest: [6, 0, 0], head: [8, 0, 0], ...back, ...feet({ p: [0.25, 0.086, 0.36], t: Z, s: DOWN, k: [0.1, 1, 0.1] }) };
  const HSx = { ...HS, front: [0.22, 0.37, 0.9], chest: [6, 8, 0], LF: { p: [0.27, 0.075, 0.33], t: [0.1, 0, 1], s: [-0.85, -0.5, 0], k: [1, 0.12, 0] }, RF: { p: [-0.23, 0.075, 0.33], t: [0.1, 0, 1], s: [-0.85, -0.5, 0], k: [1, 0.25, 0.1] } };
  M.hipSwitch = { dur: 2.6, alt: true, keys: [[0, HS, 1], [0.42, HSx], [0.58, HSx], [1, HS, 1]], props: ['mat'], cam: { az: 34, el: 16, at: [0, 0.36, 0], h: 1.15, w: 1.5 } };
  const shin = feet({ p: [0.10, 0.10, -0.74], t: [0, -0.25, -1], s: [0, 1, -0.25], k: [0, -1, 0.35] });
  const four = { hip: [0, 0.50, -0.31], up: [0, 0.05, 1], front: [0, -1, 0.05], ...shin, RH: { p: [-0.13, 0.05, 0.22], f: Z, n: DOWN, e: [-0.3, 0, -1], c: 3 } };
  const nape = { sp: 'head', p: [0.13, 1.65, -0.07], f: [-0.75, 0.5, -0.25], n: [-0.7, 0, 0.9], e: [1, 0.05, 0.12], c: 14 };
  const T0 = { ...four, chest: [6, -28, 0], head: [6, -10, 0], LH: nape }, T1 = { ...four, chest: [-4, 58, 0], head: [-6, 26, 0], LH: nape };
  M.backTurn = { dur: 4, keys: [[0, T0], [0.42, T1], [0.6, T1], [1, T0]], props: ['mat'], cam: { az: 58, el: 14, at: [0, 0.36, -0.08], h: 1.15, w: 1.6 } };
  const G = (y, z, l, c, hd, e) => ({ hip: [0, y, z], ...lean(l), chest: c, head: hd, ...shin, ...hands({ p: [0.22, 0.05, 0.46], f: Z, n: DOWN, e, c: 3 }) });
  const F0 = G(0.37, -0.54, 100, [4, 0, 0], [6, 0, 0], [0.8, 0.2, -0.6]), F1 = G(0.30, -0.01, 97, [0, 0, 0], [-10, 0, 0], [0.7, 0.4, -1]), F2 = G(0.19, 0.04, 52, [-34, 0, 0], [-12, 0, 0], [0.3, 0, -1]);
  M.kneeFlow = { dur: 5.5, keys: [[0, F0], [0.3, F1], [0.55, F2], [0.7, F2], [1, F0]], props: ['mat'], cam: { az: 62, el: 12, at: [0, 0.38, -0.08], h: 1.15, w: 1.9 } };
}
{ // dance, 29 Dec 2026. The pelvis draws the shape, the ribs turn against it so that the shoulders stay quiet.
  const footR = (x, up = 0, out = 0.2) => ({ p: [x, 0.086 + up * 0.075, -0.088 + up * 0.045], t: [Math.sign(x || 1) * out, -0.5 * up, 1 - 0.13 * up], s: [0, -1 + 0.13 * up, -0.5 * up], k: [Math.sign(x || 1) * out, 0, 1], b: 30 * up });
  const body = (x, z, yaw, roll, y = 0.915, pitch = 0) => {
    const a = rad(yaw), b = rad(roll), c = rad(pitch);
    return { hip: [x, y, -0.043 + z], up: [-Math.sin(b), Math.cos(b), Math.sin(c)], front: [Math.sin(a), -Math.sin(c), Math.cos(a)], chest: [-pitch, -yaw, -roll], head: [0, 0, 0] };
  };
  const wide = { LF: footR(0.15), RF: footR(-0.15) };
  const low = hands({ p: [0.46, 1.13, 0.12], f: [0.85, -0.35, 0.35], n: [0, -1, 0.1], e: [0.4, -0.7, -0.6], c: 10 });
  const mid = hands({ p: [0.60, 1.36, 0.10], f: [1, 0.05, 0.2], n: [0, -1, 0.1], e: [0.1, -1, -0.4], c: 8 });
  const waist = hands({ p: [0.25, 1.13, 0.27], f: [-0.2, 0.25, 1], n: [-1, 0, 0], e: [0.8, -0.6, -0.6], c: 35 });
  const round = (dur, n, f) => ({ dur, keys: Array.from({ length: n + 1 }, (_, i) => [i / n, f(2 * Math.PI * i / n), 1]) });
  const cam = { az: 14, el: 7, at: [0, 0.92, 0], h: 2.1, w: 1.45 };
  const S = Math.sin, C = Math.cos;
  const calm = (y, tilt) => ({ ...STAND, LF: footR(0.13), RF: footR(-0.13), hip: [0, y, -0.043], chest: [tilt, 0, 0], head: [-tilt * 0.6, 0, 0], ...hands({ p: [0.34, 1.0, 0.04 - tilt * 0.004], f: [0.25, -1, 0.15], n: [-0.4, 0, 1], e: [0.5, 0, -1], c: 10 }) });
  M.chairSquat = M.squat; // stand-ins, from the closest move
  M.ground = { dur: 6, keys: [[0, calm(0.934, 2)], [0.4, calm(0.942, -5)], [1, calm(0.934, 2)]], cam: { ...cam, az: 30 } };
  M.wallPushup = M.inclinePushup;
  const sit = (y) => ({ ...SEAT, hip: [0, y, -0.06], ...hands({ ...hang, p: [0.27, y + 0.03, -0.02] }), ...feet({ ...seatFoot, p: [0.12, 0.086, 0.36] }) });
  M.wallSit = { dur: 4, keys: [[0, sit(0.525)], [0.5, { ...sit(0.525), chest: [-2, 0, 0] }], [1, sit(0.525)]], props: ['back'], cam: { az: 62, el: 8, at: [0, 0.7, 0.05], h: 1.65, w: 1.3 } };
  const corner = (d, z) => ({ ...STAND, hip: [0, 0.90, z], ...lean(d), ...hands({ p: [0.47, 1.66, 0.22], f: [0, 1, 0], n: [0.7, 0, 0.7], e: [0.6, -1, -0.2], c: 4 }),
    LF: { ...flat, p: [0.10, 0.086, 0.14] }, RF: { ...flat, p: [-0.10, 0.10, -0.52], b: 14 } });
  M.cornerStretch = { dur: 6, keys: [[0, corner(3, -0.10)], [0.4, corner(8, -0.02)], [0.75, corner(8, -0.02)], [1, corner(3, -0.10)]], props: ['corner'], cam: { az: 166, el: 14, at: [0, 0.95, 0], h: 2.0, w: 1.4 } };
  M.heelToe = M.ground;
  M.oneLeg = M.march;
  M.hipSway = { ...round(2, 8, (t) => ({ ...STAND, ...wide, ...body(0.095 * S(t), 0, 0, -9 * S(t), 0.905), ...low })), cam };
  M.hipTuck = { ...round(2, 8, (t) => ({ ...STAND, ...wide, ...body(0, 0.02 - 0.02 * C(t), 0, 0, 0.885, -8 + 8 * C(t)), ...waist })), cam: { ...cam, az: 62 } };
  M.hipRoll = { ...round(4, 12, (t) => ({ ...STAND, ...wide, ...body(0.075 * S(t), 0.06 * C(t), 0, -4 * S(t)), ...low })), cam: { ...cam, az: 28 } };
  M.figure8 = { ...round(4, 16, (t) => ({ ...STAND, ...wide, ...body(0.095 * S(t), 0.04 * S(2 * t), -27 * C(t), -6 * S(t), 0.90), ...low })), cam: { ...cam, az: 24, el: 14 } };
  M.figure8Arms = { ...round(4, 16, (t) => ({ ...STAND, ...wide, ...body(0.095 * S(t), 0.04 * S(2 * t), -27 * C(t), -6 * S(t), 0.90),
    LH: { ...mid.LH, p: [0.60, 1.36 - 0.16 * S(t), 0.10 + 0.12 * C(t)] }, RH: { ...mid.RH, p: [-0.60, 1.36 + 0.16 * S(t), 0.10 - 0.12 * C(t)] } })), cam: { ...cam, w: 1.7 } };
  M.figure8Up = { ...round(4, 16, (t) => ({ ...STAND, LF: footR(0.15, Math.max(0, C(t)) * 0.9), RF: footR(-0.15, Math.max(0, -C(t)) * 0.9), ...body(0.065 * S(t), 0, 0, 11 * C(t), 0.93), ...mid })), cam: { ...cam, w: 1.7 } };
  M.hipWalk = { ...round(2, 8, (t) => ({ ...STAND, LF: footR(0.12, Math.max(0, -S(t))), RF: footR(-0.12, Math.max(0, S(t))), ...body(0.08 * S(t), 0, 14 * C(t), 9 * S(t)),
    LH: { ...waist.LH, p: [0.25, 1.13, 0.24 - 0.09 * S(t)] }, RH: { ...waist.RH, p: [-0.25, 1.13, 0.24 + 0.09 * S(t)] } })), cam };
  const beat = (z) => hands({ p: [0.27, 1.16, 0.26 + z], f: [-0.1, 0.35, 1], n: [-1, 0, 0], e: [0.6, -0.6, -0.8], c: 50 });
  M.bounce = { ...round(1, 8, (t) => ({ ...STAND, LF: footR(0.19), RF: footR(-0.19), ...body(0, 0, 0, 0, 0.885 + 0.035 * C(t), 4), ...beat(-0.07 * C(t)) })), cam: { ...cam, az: 32 } };
  M.shoulders = { ...round(2, 8, (t) => ({ ...STAND, LF: footR(0.19), RF: footR(-0.19), ...body(0.02 * S(t), 0, 0, 0, 0.90 + 0.012 * C(2 * t)), chest: [3, 26 * S(t), 0], head: [0, -18 * S(t), 0],
    LH: { ...beat(0).LH, p: [0.30 - 0.08 * S(t), 1.12, 0.20 - 0.14 * S(t)] }, RH: { ...beat(0).RH, p: [-0.30 - 0.08 * S(t), 1.12, 0.20 + 0.14 * S(t)] } })), cam };
  const tall = hands({ p: [0.24, 1.66, 0.22], f: [0, 1, 0.1], n: [-1, 0, 0], e: [0.8, -0.3, 0.4], c: 40 }), down = hands({ p: [0.23, 1.06, 0.34], f: [0, 0, 1], n: [-1, 0, 0], e: [0.7, -0.3, -0.8], c: 45 });
  M.kneeDance = { dur: 1, alt: true, keys: [[0, { ...STAND, ...body(0, 0, 0, 0, 0.92), ...tall }], [0.5, { ...STAND, hip: [0.03, 0.944, -0.04], chest: [8, 0, 0], ...down, RF: { p: [-0.11, 0.56, 0.16], t: [0, -0.45, 1], s: [0, -1, -0.45], k: [0, 0.5, 1] } }], [1, { ...STAND, ...body(0, 0, 0, 0, 0.92), ...tall }]], cam: { ...cam, az: 42, at: [0, 0.96, 0], h: 2.2 } };
  const T = (x, l, lu, r0, ru, z) => ({ ...STAND, ...body(x, 0, 0, 0, 0.92), LF: footR(l, lu, 0.1), RF: footR(r0, ru, 0.1),
    LH: { ...waist.LH, p: [x + 0.26, 1.13, 0.20 + z] }, RH: { ...waist.RH, p: [x - 0.26, 1.13, 0.20 - z] } });
  M.stepTouch = { dur: 2, keys: [[0, T(-0.17, -0.06, 0.8, -0.28, 0, 0.1)], [0.25, T(0, 0.28, 0, -0.28, 0, 0), 1], [0.42, T(0.17, 0.28, 0, 0.06, 0.8, -0.1)], [0.5, T(0.17, 0.28, 0, 0.06, 0.8, -0.1)], [0.75, T(0, 0.28, 0, -0.28, 0, 0), 1], [0.92, T(-0.17, -0.06, 0.8, -0.28, 0, 0.1)], [1, T(-0.17, -0.06, 0.8, -0.28, 0, 0.1)]], cam: { ...cam, w: 1.6 } };
}
{ // wall Pilates, hips and glutes, soft stretch, 30 Dec 2026
  const low = { az: 104, el: 10, at: [0, 0.42, -0.25], h: 1.25, w: 1.6 };
  const onWall = (y) => ({ p: [0.11, y, 0.19], t: Y, s: Z, k: [0.05, 1, -0.6] });
  const WB = (hip, more) => ({ ...SUPINE, hip, ...hands({ ...floorHand, p: [0.36, 0.045, -0.30] }), ...feet(onWall(0.52)), ...more });
  const top = WB([0, 0.355, -0.297], { up: [0, -0.48, -0.877], front: [0, 0.877, -0.48], head: [28, 0, 0] }), down = WB([0, 0.125, -0.23]);
  M.wallBridge = { dur: 3.6, keys: [[0, down], [0.38, top], [0.62, top], [1, down]], props: ['mat', 'wall'], cam: low };
  const LU = { ...SUPINE, hip: [0, 0.125, 0.06], ...hands({ ...floorHand, p: [0.36, 0.045, -0.02] }), ...feet({ p: [0.10, 0.96, 0.17], t: [0, 0.35, -0.9], s: [0, 0.9, 0.35], k: [0, 0, -1] }) };
  const LD = { ...LU, RF: { p: [-0.11, 0.50, 0.19], t: Y, s: Z, k: [0, 0.4, -1] } };
  M.wallSlide = { dur: 4, alt: true, keys: [[0, LU], [0.45, LD], [0.58, LD], [1, LU]], props: ['mat', 'wall'], cam: { ...low, at: [0, 0.50, -0.2], h: 1.3 } };
  const SL = { ...STAND, hip: [0, 0.944, -0.12], ...hands({ p: [0.20, 1.26, 0.215], f: Y, n: Z, e: [0.7, -1, -0.3], c: 3 }), LF: { ...flat, p: [0.11, 0.086, -0.16] }, RF: { ...flat, p: [-0.09, 0.086, -0.16] } };
  M.legLift = { ...rep(3, SL, { ...SL, hip: [-0.035, 0.944, -0.12], LF: { p: [0.62, 0.34, -0.18], t: Z, s: [0.6, -0.8, 0], k: Z } }), props: ['wall'], cam: { az: 160, el: 9, at: [0.05, 0.86, 0], h: 2.05, w: 1.4 } };
  const walked = feet({ p: [0.11, 0.086, 0.13], t: Z, s: DOWN, k: Z });
  const R0 = { ...STAND, ...walked, hip: [0, 0.925, -0.075], ...hands({ ...hang, p: [0.27, 0.97, -0.03] }) };
  const R1 = { ...R0, ...lean(24), chest: [34, 0, 0], head: [30, 0, 0], ...hands({ p: [0.20, 0.78, 0.42], f: [0, -1, 0.1], n: [-1, 0, 0], e: [0.4, 0.2, -1], c: 14 }) };
  const R2 = { ...R0, hip: [0, 0.905, -0.075], ...lean(68), chest: [44, 0, 0], head: [34, 0, 0], ...hands({ p: [0.18, 0.36, 0.40], f: [0, -1, 0.05], n: [-1, 0, 0], e: [0.5, 0.2, -1], c: 14 }) };
  M.wallRoll = { dur: 8, keys: [[0, R0], [0.22, R1, 1], [0.45, R2], [0.6, R2], [0.8, R1, 1], [1, R0]], props: ['back'], cam: { az: 68, el: 8, at: [0, 0.84, 0.1], h: 2.0, w: 1.4 } };

  const side = { hip: [0, 0.165, 0], up: [0, 0.17, 0.985], front: [1, 0, 0], chest: [0, 0, -32], head: [0, 0, -4], LH: { p: [0.27, 0.05, 0.20], f: [0.3, 0, 1], n: DOWN, e: [0.3, 0.6, -0.8], c: 4 }, RH: { p: [0.17, 0.05, 0.50], f: [1, 0, 0.1], n: DOWN, e: [-0.3, -1, 0.1], c: 6 } };
  const sideCam = { az: 72, el: 16, at: [0, 0.32, -0.12], h: 1.15, w: 2.0 };
  const CL = (k) => ({ ...side, RF: { p: [0.02, 0.06, -0.60], t: [0.75, 0, -0.65], s: [-0.65, 0, -0.75], k: [1, 0, 0.1] }, LF: { p: [0.02, 0.17, -0.60], t: [0.75, 0, -0.65], s: [-0.65, 0, -0.75], k } });
  M.clamshell = { ...rep(2.8, CL([1, 0.02, 0.1]), CL([0.55, 1, 0.1])), props: ['mat'], cam: { ...sideCam, az: 64 } };
  const SR = (y, z) => ({ ...side, RF: { p: [0.20, 0.07, -0.72], t: [0.9, 0, -0.4], s: [-0.4, 0, -0.9], k: [1, 0, 0] }, LF: { p: [0.0, y, z], t: [1, 0, 0], s: [0, y > 0.4 ? 0.55 : 0.05, -1], k: [1, 0, 0] } });
  M.sideLegLift = { ...rep(2.8, SR(0.20, -0.85), SR(0.66, -0.68)), props: ['mat'], cam: sideCam };

  const shin = { p: [0.10, 0.10, -0.74], t: [0, -0.25, -1], s: [0, 1, -0.25], k: [0, -1, 0.35] };
  const four = { hip: [0, 0.50, -0.31], up: [0, 0.17, 0.985], front: [0, -0.985, 0.17], chest: [0, 0, 0], head: [-14, 0, 0], ...feet(shin), ...hands({ p: [0.17, 0.05, 0.20], f: Z, n: DOWN, e: [0.3, 0, -1], c: 3 }) };
  const fourCam = { az: 66, el: 13, at: [0, 0.42, -0.15], h: 1.2, w: 1.75 };
  M.donkeyKick = { ...rep(2.8, four, { ...four, LF: { p: [0.10, 0.90, -0.70], t: [0, 0.1, -1], s: [0, 1, 0.1], k: [0, -0.7, -1] } }), props: ['mat'], cam: fourCam };
  M.fireHydrant = { ...rep(3, four, { ...four, hip: [-0.03, 0.50, -0.31], LF: { p: [0.47, 0.42, -0.72], t: [0.2, -0.1, -1], s: [-0.9, 0.4, -0.2], k: [1, 0, 0.8] } }), props: ['mat'], cam: { ...fourCam, az: 32, el: 16, w: 1.5 } };
  const arch = (c, hd, y, tilt) => ({ ...four, hip: [0, y, -0.31], up: [0, tilt, 1], front: [0, -1, tilt], chest: [c, 0, 0], head: [hd, 0, 0] });
  const cow = arch(-24, -44, 0.485, 0.04), cat = arch(40, 26, 0.515, 0.50);
  M.catCow = { dur: 6, keys: [[0, cow], [0.45, cat], [0.55, cat], [1, cow]], props: ['mat'], cam: fourCam };
  const wideShin = feet({ ...shin, p: [0.16, 0.10, -0.74] });
  const CP = (y) => ({ hip: [0, y, -0.60], ...lean(97), chest: [6, 0, 0], head: [2, 0, 0], ...wideShin, ...hands({ p: [0.20, 0.05, 0.47], f: Z, n: DOWN, e: [0.9, 0.2, -0.4], c: 3 }) });
  M.childPose = { ...hold(6, CP(0.355), CP(0.345)), props: ['mat'], cam: { az: 66, el: 13, at: [0, 0.28, -0.12], h: 1.0, w: 1.8 } };
  const BF = (k, d) => ({ hip: [0, 0.115, -0.12], ...lean(d), chest: [2, 0, 0], head: [2, 0, 0], ...hands({ p: [0.075, 0.17, 0.27], f: [-0.4, -0.5, 0.8], n: [-0.6, -0.8, 0], e: [0.9, -0.2, -0.5], c: 30 }), ...feet({ p: [0.075, 0.075, 0.24], t: [0, 0.15, 1], s: [-1, 0, 0], k: [1, k, 0.2] }) });
  M.butterfly = { ...hold(6, BF(0.42, 4), BF(0.20, 12)), props: ['mat'], cam: { az: 28, el: 13, at: [0, 0.42, 0], h: 1.15, w: 1.5 } };
  const SF = (d, c, hd, y, z) => ({ hip: [0, 0.115, -0.38], ...lean(d), chest: [c, 0, 0], head: [hd, 0, 0], ...hands({ p: [0.13, y, z], f: [-0.1, -0.35, 1], n: [-0.2, -1, -0.3], e: [0.8, 0.1, -0.6], c: 12 }), ...feet({ p: [0.09, 0.075, 0.44], t: [0, 1, 0.15], s: [0, -0.15, 1], k: Y }) });
  M.seatedFold = { dur: 6, keys: [[0, SF(8, 2, 0, 0.24, 0.10)], [0.45, SF(36, 20, 12, 0.21, 0.34)], [0.7, SF(37, 21, 12, 0.21, 0.35)], [1, SF(8, 2, 0, 0.24, 0.10)]], props: ['mat'], cam: { az: 70, el: 12, at: [0, 0.38, -0.02], h: 1.1, w: 1.7 } };
}
export const MOVES = M;
