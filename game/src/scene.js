// PENALTY KINGS 3D scene: night stadium, goal, low-poly players, ball and
// confetti, built as flat-shaded polygons for the software renderer.
// World units are metres. The goal plane is z=0 (posts x=±3.66, bar y=2.44),
// the penalty spot is z=11, the camera sits behind the ball near z=18.
// Screen-left is world -x, which is also the shooter's left.

import { V, makeTexture, rotEuler } from './engine3d.js';
import { makeRng } from './rng.js';

export const GOAL = { halfW: 4.6, h: 3.0, spotZ: 11 };
export const ZONE_X = [-3.07, 0, 3.07];
export const ZONE_Y = [2.25, 0.75]; // row 0 = high, row 1 = low
export function zoneOf(x, y) {
  const col = x < -1.53 ? 0 : x > 1.53 ? 2 : 1;
  const row = y > 1.5 ? 0 : 1;
  return row * 3 + col;
}
export function zoneCenter(z) { return [ZONE_X[z % 3], ZONE_Y[Math.floor(z / 3)], 0]; }

const SKIN = [232, 183, 140];
const SKIN2 = [150, 100, 66];

export function createTextures() {
  const rng = makeRng(20261208);
  const crowdRaw = makeTexture(320, 120, (g, w, h) => {
    g.fillStyle = '#16263f'; g.fillRect(0, 0, w, h);
    const cols = ['#b89a3a', '#4d8fb0', '#b04a38', '#b8c6d4', '#2f8a60', '#b06a90', '#b07f45', '#6f96b8'];
    for (let y = 6; y < h - 5; y += 9) {
      for (let x = 2; x < w - 2; x += 6) {
        if (rng.chance(0.12)) continue;
        g.fillStyle = rng.pick(cols);
        g.fillRect(x + rng.range(-1, 1), y + rng.range(-1, 1), 4, 5);
        g.fillStyle = rng.chance(0.5) ? '#b8946e' : '#6e4c30';
        g.fillRect(x + 1, y - 3, 2, 2);
      }
      g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(0, y + 6, w, 2);
    }
    g.fillStyle = 'rgba(184,154,58,.85)';
    for (let i = 0; i < 5; i++) g.fillRect(rng.range(8, w - 36), rng.range(8, 36), 28, 10);
  });
  // Soften the crowd so the affine mapping does not shimmer into moire.
  const crowd = makeTexture(1024, 384, (g, w, h) => {
    g.imageSmoothingEnabled = true;
    g.drawImage(crowdRaw, 0, 0, w, h);
    g.fillStyle = 'rgba(10,22,40,.34)'; g.fillRect(0, 0, w, h);
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(4,12,24,.45)'); grad.addColorStop(0.5, 'rgba(4,12,24,0)');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
  });
  const net = makeTexture(96, 96, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = 'rgba(235,245,255,.85)'; g.lineWidth = 2;
    for (let i = 0; i <= w; i += 12) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); }
    for (let i = 0; i <= h; i += 12) { g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); }
  });
  const boards = makeTexture(1024, 72, (g, w, h) => {
    g.fillStyle = '#0b2c52'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffd23e'; g.font = '900 44px Trebuchet MS, Verdana, sans-serif';
    g.textBaseline = 'middle';
    g.fillText('PENALTY KINGS  ★  MAKE.FUN  ★  PENALTY KINGS  ★  MAKE.FUN  ★', 12, h / 2 + 2);
  });
  const boardsAlt = makeTexture(1024, 72, (g, w, h) => {
    g.fillStyle = '#ffd23e'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#0b2c52'; g.font = '900 44px Trebuchet MS, Verdana, sans-serif';
    g.textBaseline = 'middle';
    g.fillText('WIN THE SHOOTOUT  ★  TAKE THE CROWN  ★  WIN THE SHOOTOUT  ★', 12, h / 2 + 2);
  });
  return { crowd, net, boards, boardsAlt };
}

// ---- figure construction -------------------------------------------------
// A figure is a set of joints; limbs are boxes between joints, the torso a
// rotated box, the head a box. Poses are joint sets we can interpolate.
function jointsIdle(bob) {
  const y = bob;
  return {
    pelvis: [0, 0.92 + y, 0], chest: [0, 1.34 + y, 0], head: [0, 1.6 + y, 0],
    shL: [-0.26, 1.46 + y, 0], shR: [0.26, 1.46 + y, 0],
    elL: [-0.44, 1.18 + y, 0.06], elR: [0.44, 1.18 + y, 0.06],
    haL: [-0.52, 0.94 + y, 0.14], haR: [0.52, 0.94 + y, 0.14],
    hipL: [-0.12, 0.9 + y, 0], hipR: [0.12, 0.9 + y, 0],
    knL: [-0.2, 0.48, 0.05], knR: [0.2, 0.48, 0.05],
    ftL: [-0.26, 0.03, 0.02], ftR: [0.26, 0.03, 0.02],
  };
}
function jointsDive(zone) {
  const col = zone % 3, row = Math.floor(zone / 3);
  const sx = col === 0 ? -1 : col === 2 ? 1 : 0;
  const high = row === 0;
  const reachX = sx * (col === 1 ? 0.15 : 3.2);
  const reachY = high ? 2.35 : 0.7;
  const bodyX = sx * (col === 1 ? 0 : 2.05);
  const bodyY = high ? 1.05 : 0.45;
  const lead = sx < 0 ? 'L' : 'R', trail = sx < 0 ? 'R' : 'L';
  const j = {
    pelvis: [bodyX, bodyY, 0.1], chest: [bodyX + sx * 0.34, bodyY + (high ? 0.28 : 0.1), 0.1],
    head: [bodyX + sx * 0.5, bodyY + (high ? 0.42 : 0.16), 0.1],
    hipL: [bodyX - 0.1, bodyY - 0.05, 0.1], hipR: [bodyX + 0.1, bodyY - 0.05, 0.1],
  };
  j['sh' + lead] = [bodyX + sx * 0.42, bodyY + (high ? 0.34 : 0.14), 0.12];
  j['el' + lead] = [reachX - sx * 0.35, reachY - 0.08, 0.14];
  j['ha' + lead] = [reachX, reachY, 0.16];
  j['sh' + trail] = [bodyX + sx * 0.2, bodyY + (high ? 0.2 : 0.04), 0.08];
  j['el' + trail] = [reachX - sx * 0.55, reachY - 0.3, 0.1];
  j['ha' + trail] = [reachX - sx * 0.3, reachY - 0.22, 0.12];
  j.knL = [bodyX - sx * 0.45 - 0.1, Math.max(0.12, bodyY - 0.35), 0.08];
  j.knR = [bodyX - sx * 0.45 + 0.12, Math.max(0.12, bodyY - 0.3), 0.08];
  j.ftL = [bodyX - sx * 0.95 - 0.12, Math.max(0.05, bodyY - 0.5), 0.06];
  j.ftR = [bodyX - sx * 0.8 + 0.14, Math.max(0.05, bodyY - 0.42), 0.06];
  if (col === 1) { // centre: stay big, arms up or down
    j.haL = [-0.3, high ? 2.15 : 0.25, 0.16]; j.haR = [0.3, high ? 2.15 : 0.25, 0.16];
    j.elL = [-0.34, high ? 1.8 : 0.6, 0.12]; j.elR = [0.34, high ? 1.8 : 0.6, 0.12];
    j.pelvis = [0, high ? 0.95 : 0.6, 0.1]; j.chest = [0, high ? 1.35 : 0.95, 0.1]; j.head = [0, high ? 1.62 : 1.2, 0.1];
  }
  return j;
}
function lerpJoints(a, b, t) {
  const out = {};
  for (const k in a) out[k] = V.lerp(a[k], b[k] || a[k], t);
  return out;
}
function drawFigure(r, joints, pos, facingY, kit) {
  const S = 1.12;
  const T = (p) => V.add(pos, rotEuler([p[0] * S, p[1] * S, p[2] * S], 0, facingY, 0));
  const j = {}; for (const k in joints) j[k] = T(joints[k]);
  const torsoC = V.lerp(j.pelvis, j.chest, 0.5);
  const tilt = Math.atan2(j.chest[0] - j.pelvis[0], Math.max(0.05, j.chest[1] - j.pelvis[1])) * 180 / Math.PI;
  r.addBox(torsoC, [0.46, 0.52, 0.26], kit.shirt, [0, facingY, -tilt]);
  // Kit detail: a trim chest stripe and sock bands so figures read as
  // footballers, not plain blocks, at screenshot size.
  const trim = kit.trim || [245, 248, 252];
  r.addBox(V.lerp(j.pelvis, j.chest, 0.74), [0.48, 0.09, 0.28], trim, [0, facingY, -tilt]);
  r.addBox(V.lerp(j.pelvis, j.chest, 0.08), [0.4, 0.2, 0.24], kit.shorts, [0, facingY, -tilt]);
  r.addBox(j.head, [0.24, 0.28, 0.24], kit.skin || SKIN, [0, facingY, -tilt * 0.6]);
  r.addBox(V.add(j.head, rotEuler([0, 0.13, -0.02], 0, facingY, 0)), [0.26, 0.07, 0.26], kit.hair || [30, 24, 20], [0, facingY, -tilt * 0.6]);
  for (const s of ['L', 'R']) {
    r.addLimb(j['sh' + s], j['el' + s], 0.13, kit.shirt);
    r.addLimb(j['el' + s], j['ha' + s], 0.11, kit.skin || SKIN);
    r.addBox(j['ha' + s], [0.13, 0.13, 0.13], kit.gloves || (kit.skin || SKIN));
    r.addLimb(j['hip' + s], j['kn' + s], 0.16, kit.shorts);
    r.addLimb(j['kn' + s], j['ft' + s], 0.13, kit.socks);
    r.addBox(V.lerp(j['kn' + s], j['ft' + s], 0.22), [0.15, 0.07, 0.15], trim);
    r.addBox(j['ft' + s], [0.11, 0.08, 0.26], [20, 20, 24], [0, facingY, 0]);
  }
}

// Shooter joints for run-up / kick / celebrate, in local space facing -z
// (toward the goal). phase: 'stand' | 'run' | 'kick' | 'celebrate' | 'deject'
function jointsShooter(phase, t, lean) {
  const j = jointsIdle(0);
  // Face the goal: rotate local +z arms forward; lean = tell tilt in degrees.
  const tilt = lean || 0;
  const leanP = (p) => rotEuler(p, 0, 0, tilt);
  if (phase === 'stand') {
    j.haL = [-0.3, 0.85, 0.1]; j.haR = [0.3, 0.85, 0.1];
    j.ftL = [-0.14, 0.03, 0.05]; j.ftR = [0.16, 0.03, -0.12];
    j.knL = [-0.15, 0.5, 0.02]; j.knR = [0.15, 0.5, -0.04];
  } else if (phase === 'run') {
    const s = Math.sin(t * Math.PI * 5);
    j.knL = [-0.16, 0.55, -0.3 * s]; j.ftL = [-0.16, 0.06 + Math.max(0, 0.25 * s), -0.55 * s];
    j.knR = [0.16, 0.55, 0.3 * s]; j.ftR = [0.16, 0.06 + Math.max(0, -0.25 * s), 0.55 * s];
    j.haL = [-0.42, 1.05, 0.3 * s]; j.haR = [0.42, 1.05, -0.3 * s];
    j.elL = [-0.4, 1.25, 0.12 * s]; j.elR = [0.4, 1.25, -0.12 * s];
    j.chest = [0, 1.32, -0.08]; j.head = [0, 1.58, -0.1];
  } else if (phase === 'kick') {
    const k = Math.min(1, t * 1.6);
    j.knL = [-0.15, 0.5, -0.05]; j.ftL = [-0.16, 0.03, -0.28];
    j.knR = [0.18, 0.62, -0.45 * k]; j.ftR = [0.2, 0.1 + 0.55 * k, -0.75 * k];
    j.haL = [-0.55, 1.15, -0.15]; j.haR = [0.5, 1.0, 0.2];
    j.chest = [0, 1.3, 0.06]; j.head = [0, 1.56, 0.02];
  } else if (phase === 'celebrate') {
    const b = Math.abs(Math.sin(t * Math.PI * 3)) * 0.12;
    j.haL = [-0.42, 2.05 + b, 0]; j.haR = [0.42, 2.05 + b, 0];
    j.elL = [-0.36, 1.7 + b, 0]; j.elR = [0.36, 1.7 + b, 0];
    j.pelvis = [0, 0.95 + b, 0]; j.chest = [0, 1.37 + b, 0]; j.head = [0, 1.63 + b, 0];
    j.shL = [-0.26, 1.49 + b, 0]; j.shR = [0.26, 1.49 + b, 0];
    j.hipL = [-0.12, 0.93 + b, 0]; j.hipR = [0.12, 0.93 + b, 0];
  } else if (phase === 'deject') {
    j.head = [0, 1.5, -0.08]; j.chest = [0, 1.26, -0.04];
    j.haL = [-0.2, 1.62, 0.05]; j.haR = [0.2, 1.62, 0.05];
    j.elL = [-0.42, 1.4, 0.05]; j.elR = [0.42, 1.4, 0.05];
  }
  const out = {};
  for (const key in j) out[key] = leanP(j[key]);
  return out;
}

// ---- stadium -------------------------------------------------------------
function drawPitch(r) {
  const g1 = [34, 128, 58], g2 = [28, 110, 50];
  for (let i = 0; i < 16; i++) {
    const z0 = -4 + i * 2.4, z1 = z0 + 2.4;
    r.addQuad([-24, 0, z0], [24, 0, z0], [24, 0, z1], [-24, 0, z1], i % 2 ? g1 : g2);
  }
  const line = [240, 248, 255];
  const strip = (x0, z0, x1, z1, w = 0.14) => {
    const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1;
    const px = (-dz / l) * w / 2, pz = (dx / l) * w / 2;
    r.addQuad([x0 + px, 0.02, z0 + pz], [x1 + px, 0.02, z1 + pz], [x1 - px, 0.02, z1 - pz], [x0 - px, 0.02, z0 - pz], line, { emissive: 0.25 });
  };
  strip(-24, 0, 24, 0);                       // goal line
  strip(-11, 0, -11, 16.5); strip(11, 0, 11, 16.5); strip(-11, 16.5, 11, 16.5); // box
  strip(-5.5, 0, -5.5, 5.5); strip(5.5, 0, 5.5, 5.5); strip(-5.5, 5.5, 5.5, 5.5); // 6-yard
  r.addQuad([-0.18, 0.02, GOAL.spotZ - 0.18], [0.18, 0.02, GOAL.spotZ - 0.18], [0.18, 0.02, GOAL.spotZ + 0.18], [-0.18, 0.02, GOAL.spotZ + 0.18], line, { emissive: 0.3 });
  for (let i = 0; i < 14; i++) { // D arc
    const a0 = Math.PI * (0.15 + i * 0.05), a1 = Math.PI * (0.15 + (i + 1) * 0.05);
    strip(Math.cos(a0) * 9.15, GOAL.spotZ + Math.sin(a0) * 9.15, Math.cos(a1) * 9.15, GOAL.spotZ + Math.sin(a1) * 9.15, 0.12);
  }
}
function drawGoal(r, tex) {
  const post = [245, 250, 255];
  r.addBox([-GOAL.halfW, GOAL.h / 2, 0], [0.13, GOAL.h, 0.13], post, [0, 0, 0], { emissive: 0.35 });
  r.addBox([GOAL.halfW, GOAL.h / 2, 0], [0.13, GOAL.h, 0.13], post, [0, 0, 0], { emissive: 0.35 });
  r.addBox([0, GOAL.h, 0], [GOAL.halfW * 2 + 0.13, 0.13, 0.13], post, [0, 0, 0], { emissive: 0.35 });
  const uv = [[0, 0], [10, 0], [10, 3], [0, 3]];
  const netOpts = { tex: tex.net, alpha: 0.62, noFog: true };
  r.addQuad([-GOAL.halfW, 0, -1.15], [GOAL.halfW, 0, -1.15], [GOAL.halfW, 1.7, -1.15], [-GOAL.halfW, 1.7, -1.15], [200, 220, 240], { ...netOpts, uv });
  r.addQuad([-GOAL.halfW, GOAL.h, 0], [GOAL.halfW, GOAL.h, 0], [GOAL.halfW, 1.7, -1.15], [-GOAL.halfW, 1.7, -1.15], [200, 220, 240], { ...netOpts, uv: [[0, 0], [10, 0], [10, 1.6], [0, 1.6]] });
  for (const s of [-1, 1]) {
    r.addQuad([s * GOAL.halfW, 0, 0], [s * GOAL.halfW, 0, -1.15], [s * GOAL.halfW, 1.7, -1.15], [s * GOAL.halfW, GOAL.h, 0], [200, 220, 240], { ...netOpts, uv: [[0, 0], [1.6, 0], [1.6, 3], [0, 3]] });
  }
}
function drawStands(r, tex) {
  const uvFull = [[0, 1], [1, 1], [1, 0], [0, 0]];
  // Textured quad split into vertical strips so the affine mapping stays
  // close to true perspective (no chevron seams on wide surfaces).
  const stripQuad = (a, b, c, d, color, opts, strips = 8) => {
    const lerp3 = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
    for (let i = 0; i < strips; i++) {
      const t0 = i / strips, t1 = (i + 1) / strips;
      const uv = opts.uv;
      const uAt = (t, top) => {
        const bot = [uv[0][0] + (uv[1][0] - uv[0][0]) * t, uv[0][1] + (uv[1][1] - uv[0][1]) * t];
        const tp = [uv[3][0] + (uv[2][0] - uv[3][0]) * t, uv[3][1] + (uv[2][1] - uv[3][1]) * t];
        return top ? tp : bot;
      };
      r.addQuad(lerp3(a, b, t0), lerp3(a, b, t1), lerp3(d, c, t1), lerp3(d, c, t0), color,
        { ...opts, uv: [uAt(t0, false), uAt(t1, false), uAt(t1, true), uAt(t0, true)] });
    }
  };
  // Main stand behind the goal: three rising tiers.
  for (let i = 0; i < 3; i++) {
    const y0 = 2.0 + i * 4.1, z0 = -4.8 - i * 3.4;
    stripQuad([-30, y0, z0], [30, y0, z0], [30, y0 + 4.1, z0 - 3.0], [-30, y0 + 4.1, z0 - 3.0], [90, 110, 140], { tex: tex.crowd, uv: [[0, 1], [3, 1], [3, 0], [0, 0]] }, 10);
    r.addQuad([-30, y0 + 4.1, z0 - 3.0], [30, y0 + 4.1, z0 - 3.0], [30, y0 + 4.1, z0 - 3.4], [-30, y0 + 4.1, z0 - 3.4], [40, 58, 84]);
  }
  r.addQuad([-30, 14.3, -15.2], [30, 14.3, -15.2], [30, 16.2, -16.2], [-30, 16.2, -16.2], [24, 40, 66]);
  // Side stands.
  for (const s of [-1, 1]) {
    stripQuad([s * 30, 1, 26], [s * 30, 1, -8], [s * 36, 10.5, -12], [s * 36, 10.5, 26], [90, 110, 140], { tex: tex.crowd, uv: [[0, 1], [3, 1], [3, 0], [0, 0]] }, 6);
    r.addBox([s * 24.5, 6.5, -4], [0.5, 13, 0.5], [60, 74, 96]);
    r.addBox([s * 24.5, 13.4, -4], [3.4, 1.7, 0.3], [255, 246, 200], [0, s * -18, 0], { emissive: 0.9, noFog: true });
  }
  // Ad boards behind goal and along the sides.
  stripQuad([-15, 0, -2.6], [15, 0, -2.6], [15, 1.05, -2.6], [-15, 1.05, -2.6], [30, 60, 100], { tex: tex.boards, uv: uvFull, noFog: true }, 8);
  stripQuad([-15, 1.05, -2.6], [15, 1.05, -2.6], [15, 2.1, -2.6], [-15, 2.1, -2.6], [30, 60, 100], { tex: tex.boardsAlt, uv: uvFull, noFog: true }, 8);
  for (const s of [-1, 1]) {
    const uvSide = s < 0 ? uvFull : [[1, 1], [0, 1], [0, 0], [1, 0]];
    stripQuad([s * 13.5, 0, 14], [s * 13.5, 0, -2.6], [s * 13.5, 1.05, -2.6], [s * 13.5, 1.05, 14], [30, 60, 100], { tex: tex.boards, uv: uvSide, noFog: true }, 6);
  }
}

// ---- dynamic scene -------------------------------------------------------
export function buildScene(r, tex, st, time) {
  r.clear();
  drawPitch(r);
  drawStands(r, tex);
  drawGoal(r, tex);
  // Keeper.
  const bob = Math.sin(time * 5.2) * 0.03;
  const idle = jointsIdle(bob);
  let kj = idle;
  if (st.keeper.diveZone != null && st.keeper.diveT > 0) {
    const t = 1 - Math.pow(1 - Math.min(1, st.keeper.diveT), 2);
    kj = lerpJoints(idle, jointsDive(st.keeper.diveZone), t);
  }
  drawFigure(r, kj, [0, 0, 0.35], 0, st.keeper.kit);
  // Shooter.
  const sh = st.shooter;
  const sj = jointsShooter(sh.phase, sh.t, sh.lean || 0);
  drawFigure(r, sj, sh.pos, 180, sh.kit);
  r.render();
  drawBallAndFx(r, st, time);
}

function drawBallAndFx(r, st, time) {
  const ctx = r.ctx;
  // Confetti (projected quads).
  for (const p of st.confetti) {
    const s = r.toScreen(p.pos);
    if (!s) continue;
    const size = Math.max(2.2, 54 / s[2]);
    ctx.save();
    ctx.translate(s[0], s[1]); ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    ctx.fillRect(-size / 2, -size / 4, size, size / 2);
    ctx.restore();
  }
  // Ball shadow + ball sprite.
  const b = st.ball;
  if (!b.visible) return;
  const ground = r.toScreen([b.pos[0], 0.02, b.pos[2]]);
  const bs = r.toScreen(b.pos);
  if (!bs) return;
  if (ground) {
    const shR = Math.max(2, 30 / bs[2]) * Math.max(0.35, 1 - b.pos[1] * 0.16);
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.beginPath(); ctx.ellipse(ground[0], ground[1], shR, shR * 0.32, 0, 0, Math.PI * 2); ctx.fill();
  }
  const rad = Math.max(4.2, 80 / bs[2]);
  // Motion trail: fading ghosts along the recent flight path so a goal
  // frozen in the net still reads as a struck ball.
  if (b.trail) {
    for (let i = 0; i < b.trail.length; i++) {
      const ts = r.toScreen(b.trail[i]);
      if (!ts) continue;
      const tr = Math.max(2, rad * (0.35 + 0.5 * (i / b.trail.length)));
      ctx.fillStyle = `rgba(255,255,255,${0.10 + 0.16 * (i / b.trail.length)})`;
      ctx.beginPath(); ctx.arc(ts[0], ts[1], tr, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Soft halo so the ball pops against the net and boards.
  const halo = ctx.createRadialGradient(bs[0], bs[1], rad * 0.4, bs[0], bs[1], rad * 2.6);
  halo.addColorStop(0, 'rgba(255,255,255,.28)'); halo.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(bs[0], bs[1], rad * 2.6, 0, Math.PI * 2); ctx.fill();
  // Net ripple rings around a ball that has just hit the net.
  if (b.netRipple > 0) {
    ctx.strokeStyle = `rgba(235,245,255,${0.55 * b.netRipple})`;
    ctx.lineWidth = 1.6;
    for (const m of [1.9, 2.9, 4.0]) {
      ctx.beginPath(); ctx.ellipse(bs[0], bs[1], rad * m, rad * m * 0.82, 0, 0, Math.PI * 2); ctx.stroke();
    }
  }
  const grad = ctx.createRadialGradient(bs[0] - rad * 0.35, bs[1] - rad * 0.35, rad * 0.15, bs[0], bs[1], rad);
  grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.75, '#dfe9f2'); grad.addColorStop(1, '#9fb4c6');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(bs[0], bs[1], rad, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#14202e';
  const spin = b.spin || 0;
  for (let i = 0; i < 5; i++) {
    const a = spin + (i * Math.PI * 2) / 5;
    const px = bs[0] + Math.cos(a) * rad * 0.58, py = bs[1] + Math.sin(a) * rad * 0.58;
    ctx.beginPath(); ctx.arc(px, py, rad * 0.2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.beginPath(); ctx.arc(bs[0], bs[1], rad * 0.24, 0, Math.PI * 2); ctx.fill();
}

// Screen-space overlays drawn on the 3D canvas: reticle, dive-zone grid.
export function drawOverlays(r, st, time) {
  const ctx = r.ctx;
  if (st.reticle) {
    const s = r.toScreen([st.reticle.x, st.reticle.y, 0]);
    if (s) {
      const pulse = 1 + Math.sin(time * 6) * 0.08;
      const rad = 13 * pulse;
      ctx.strokeStyle = st.reticle.locked ? '#35e08a' : '#ffd23e';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(s[0], s[1], rad, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(s[0] - rad - 6, s[1]); ctx.lineTo(s[0] - 4, s[1]);
      ctx.moveTo(s[0] + 4, s[1]); ctx.lineTo(s[0] + rad + 6, s[1]);
      ctx.moveTo(s[0], s[1] - rad - 6); ctx.lineTo(s[0], s[1] - 4);
      ctx.moveTo(s[0], s[1] + 4); ctx.lineTo(s[0], s[1] + rad + 6);
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(s[0], s[1], 2, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (st.zoneGrid) {
    const tl = r.toScreen([-GOAL.halfW, GOAL.h, 0]), br = r.toScreen([GOAL.halfW, 0, 0]);
    if (tl && br) {
      const w = br[0] - tl[0], h = br[1] - tl[1];
      ctx.lineWidth = 2;
      for (let row = 0; row < 2; row++) {
        for (let col = 0; col < 3; col++) {
          const z = row * 3 + col;
          const x = tl[0] + (col * w) / 3, y = tl[1] + (row * h) / 2;
          ctx.fillStyle = st.zoneGrid.hover === z ? 'rgba(255,210,62,.4)' : 'rgba(87,200,255,.13)';
          ctx.fillRect(x, y, w / 3, h / 2);
          ctx.strokeStyle = 'rgba(234,244,255,.8)';
          ctx.strokeRect(x, y, w / 3, h / 2);
          ctx.fillStyle = '#fff';
          ctx.font = '900 20px Trebuchet MS, Verdana, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(String(z + 1), x + w / 6, y + h / 4 + 7);
        }
      }
    }
  }
}
