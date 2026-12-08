// PENALTY KINGS 3D bootstrap: render loop, camera, input, screenshot modes.
import { Renderer } from './engine3d.js';
import { createTextures, buildScene, drawOverlays, GOAL } from './scene.js';
import { createGame } from './game.js';
import { updateHud } from './hud.js';
import { makeRng } from './rng.js';

const canvas = document.getElementById('scene');
const renderer = new Renderer(canvas);
const tex = createTextures();
const params = new URLSearchParams(location.search);
const seed = parseInt(params.get('seed') || '20261208', 10);
const game = createGame(seed);
const st = game.state;
window.__pkState = st;
window.__pk = game;

const shot = parseInt(params.get('shot') || '0', 10);
if (shot >= 1 && shot <= 4) game.applyShot(shot);

// Pre-rendered night sky with stars.
const sky = document.createElement('canvas'); sky.width = 640; sky.height = 400;
{
  const g = sky.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 260);
  grad.addColorStop(0, '#030a18'); grad.addColorStop(0.6, '#07182c'); grad.addColorStop(1, '#0d2a47');
  g.fillStyle = grad; g.fillRect(0, 0, 640, 400);
  const rng = makeRng(77);
  g.fillStyle = '#cfe8ff';
  for (let i = 0; i < 130; i++) { g.globalAlpha = rng.range(0.25, 0.9); g.fillRect(rng.range(0, 640), rng.range(0, 170), 1.4, 1.4); }
  g.globalAlpha = 1;
}

function drawSkyAndGlow(time) {
  const ctx = renderer.ctx;
  ctx.drawImage(sky, 0, 0);
  // Floodlight glow at the two pylon heads.
  for (const sx of [-24.5, 24.5]) {
    const s = renderer.toScreen([sx, 13.4, -4]);
    if (!s) continue;
    const rad = 90;
    const grad = ctx.createRadialGradient(s[0], s[1], 2, s[0], s[1], rad);
    grad.addColorStop(0, 'rgba(255,246,200,.5)');
    grad.addColorStop(1, 'rgba(255,246,200,0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(s[0], s[1], rad, 0, Math.PI * 2); ctx.fill();
  }
  void time;
}

function frame(now) {
  const t = now / 1000;
  const dt = Math.min(0.05, frame.last ? t - frame.last : 0.016);
  frame.last = t;
  game.update(dt);
  // Camera: gentle sway on the title screen, slight push-in during kicks.
  // Keeping phases pull back and up so the CPU shooter's full run-up body
  // (and its lean tell) clears the bottom HUD boxes.
  let camPos = [0, 3.1, 16.8], camTgt = [0, -0.85, 0], camFov = 44;
  if (st.phase === 'title') camPos = [Math.sin(t * 0.25) * 1.4, 3.3, 17.2];
  if (st.phase === 'kickAnim' || st.phase === 'keepAnim') camPos = [0, 2.9, 16.0];
  if (st.phase === 'keepPick' || st.phase === 'keepAnim') { camPos = [0, 5.3, 20.8]; camTgt = [0, -0.35, 0]; camFov = 47; }
  if (st.frozen && st.phase !== 'keepPick' && st.phase !== 'keepAnim') camPos = [0, 3.1, 16.8];
  renderer.setCamera(camPos, camTgt, camFov);
  drawSkyAndGlow(t);
  buildScene(renderer, tex, st, t);
  drawOverlays(renderer, st, t);
  updateHud(st);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Fit the 1280x800 stage into the window.
function fit() {
  const s = Math.min(innerWidth / 1280, innerHeight / 800);
  const wrap = document.getElementById('wrap');
  wrap.style.transform = `translate(-50%,-50%) scale(${s})`;
}
addEventListener('resize', fit); fit();

// Input: mouse aims through the camera ray onto the goal plane; clicks lock
// aim/power or pick a dive zone; keys mirror everything.
function canvasPoint(ev) {
  const rect = canvas.getBoundingClientRect();
  return [(ev.clientX - rect.left) / rect.width * 640, (ev.clientY - rect.top) / rect.height * 400];
}
function goalPlanePoint(ev) {
  const [sx, sy] = canvasPoint(ev);
  const ray = renderer.rayAt(sx, sy);
  if (Math.abs(ray.dir[2]) < 1e-6) return null;
  const t = -ray.origin[2] / ray.dir[2];
  if (t < 0) return null;
  return [ray.origin[0] + ray.dir[0] * t, ray.origin[1] + ray.dir[1] * t];
}
canvas.addEventListener('mousemove', (ev) => {
  const p = goalPlanePoint(ev);
  if (p) {
    game.aimMouse(p[0], p[1]);
    if (st.phase === 'keepPick') {
      const col = p[0] < -1.53 ? 0 : p[0] > 1.53 ? 2 : 1;
      const row = p[1] > 1.5 ? 0 : 1;
      st.keep.hover = row * 3 + col;
    }
  }
});
canvas.addEventListener('mousedown', (ev) => {
  if (st.phase === 'keepPick') {
    const p = goalPlanePoint(ev);
    if (p && Math.abs(p[0]) <= GOAL.halfW + 0.4 && p[1] >= -0.2 && p[1] <= GOAL.h + 0.3) {
      const col = p[0] < -1.53 ? 0 : p[0] > 1.53 ? 2 : 1;
      const row = p[1] > 1.5 ? 0 : 1;
      game.pickZone(row * 3 + col);
      return;
    }
  }
  game.primaryAction();
});
addEventListener('keydown', (ev) => {
  if (ev.code === 'Space' || ev.code === 'Enter') { ev.preventDefault(); game.primaryAction(); }
  else if (ev.key >= '1' && ev.key <= '6') game.pickZone(parseInt(ev.key, 10) - 1);
  else if (ev.code === 'ArrowLeft') game.nudgeAim(-0.35, 0);
  else if (ev.code === 'ArrowRight') game.nudgeAim(0.35, 0);
  else if (ev.code === 'ArrowUp') game.nudgeAim(0, 0.22);
  else if (ev.code === 'ArrowDown') game.nudgeAim(0, -0.22);
});
