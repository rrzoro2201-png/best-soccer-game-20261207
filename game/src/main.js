// Boot, input and the main loop for PENALTY KINGS.
import { GOAL, ROUNDS, createGame, startMatch, beginKick, resolvePlayerShot, resolveCpuShot, applyOutcome, afterResult, zoneOf } from './game.js';
import { render } from './render.js';
import { spawnConfetti } from './sprites.js';
import { applyShot } from './shots.js';
import { sfx } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const wrap = document.getElementById('wrap');

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 20261208;
const state = createGame(seed);
const shotParam = Number(params.get('shot'));
if (shotParam >= 1 && shotParam <= 4) applyShot(state, shotParam);
window.__pkState = state;

function fit() {
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 800);
  wrap.style.transform = `translate(-50%, -50%) scale(${scale})`;
}
window.addEventListener('resize', fit);
fit();

function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * 1280,
    y: ((event.clientY - rect.top) / rect.height) * 800,
  };
}

function clampAim() {
  state.aim.x = Math.min(Math.max(state.aim.x, GOAL.x - 30), GOAL.x + GOAL.w + 30);
  state.aim.y = Math.min(Math.max(state.aim.y, GOAL.y - 40), GOAL.y + GOAL.h + 10);
}

function primaryAction() {
  if (state.frozen) return;
  sfx.unlock();
  switch (state.phase) {
    case 'title':
      sfx.whistle();
      startMatch(state, 0);
      break;
    case 'intro':
      beginKick(state);
      break;
    case 'aim':
      state.power = { value: 0, dir: 1 };
      state.phase = 'power';
      sfx.lock();
      break;
    case 'power':
      sfx.kick();
      resolvePlayerShot(state);
      break;
    case 'keepPick':
      state.keep.pickZone = state.cursorZone;
      sfx.kick();
      resolveCpuShot(state);
      break;
    case 'matchEnd':
      sfx.whistle();
      startMatch(state, state.round + 1);
      break;
    case 'champion':
    case 'gameover': {
      const fresh = createGame(seed + 7);
      Object.assign(state, fresh);
      sfx.whistle();
      startMatch(state, 0);
      break;
    }
    default:
      break;
  }
}

canvas.addEventListener('mousemove', (event) => {
  if (state.frozen) return;
  const pos = canvasPos(event);
  if (state.phase === 'aim') {
    state.aim.manual = true;
    state.aim.x = pos.x;
    state.aim.y = pos.y;
    clampAim();
  } else if (state.phase === 'keepPick') {
    if (pos.x >= GOAL.x && pos.x <= GOAL.x + GOAL.w && pos.y >= GOAL.y && pos.y <= GOAL.y + GOAL.h) {
      state.cursorZone = zoneOf(pos.x, pos.y);
    }
  }
});

canvas.addEventListener('click', (event) => {
  if (state.frozen) return;
  const pos = canvasPos(event);
  if (state.phase === 'keepPick' && pos.x >= GOAL.x && pos.x <= GOAL.x + GOAL.w && pos.y >= GOAL.y && pos.y <= GOAL.y + GOAL.h) {
    state.cursorZone = zoneOf(pos.x, pos.y);
  }
  primaryAction();
});

window.addEventListener('keydown', (event) => {
  if (state.frozen) return;
  const key = event.key;
  if (key === ' ' || key === 'Enter') {
    event.preventDefault();
    primaryAction();
    return;
  }
  if (state.phase === 'keepPick' && key >= '1' && key <= '6') {
    state.cursorZone = Number(key) - 1;
    return;
  }
  const col = state.cursorZone % 3;
  const row = Math.floor(state.cursorZone / 3);
  if (state.phase === 'keepPick') {
    if (key === 'ArrowLeft') state.cursorZone = row * 3 + Math.max(0, col - 1);
    if (key === 'ArrowRight') state.cursorZone = row * 3 + Math.min(2, col + 1);
    if (key === 'ArrowUp') state.cursorZone = Math.max(0, row - 1) * 3 + col;
    if (key === 'ArrowDown') state.cursorZone = Math.min(1, row + 1) * 3 + col;
  } else if (state.phase === 'aim') {
    const step = 16;
    if (key === 'ArrowLeft') { state.aim.manual = true; state.aim.x -= step; }
    if (key === 'ArrowRight') { state.aim.manual = true; state.aim.x += step; }
    if (key === 'ArrowUp') { state.aim.manual = true; state.aim.y -= step; }
    if (key === 'ArrowDown') { state.aim.manual = true; state.aim.y += step; }
    clampAim();
  }
});

let outcomeApplied = false;
let last = performance.now();

function update(dt) {
  state.time += dt;
  state.phaseT += dt;
  const r = ROUNDS[state.round];
  switch (state.phase) {
    case 'intro':
      if (state.phaseT >= 2.4) beginKick(state);
      break;
    case 'aim':
      if (!state.aim.manual) {
        state.aim.t += dt * 1.55;
        state.aim.x = GOAL.x + GOAL.w / 2 + Math.sin(state.aim.t * 1.35) * 248;
        state.aim.y = GOAL.y + GOAL.h / 2 + Math.sin(state.aim.t * 2.15) * 84;
      }
      break;
    case 'power':
      state.power.value += state.power.dir * r.powerSpeed * dt;
      if (state.power.value >= 100) { state.power.value = 100; state.power.dir = -1; }
      if (state.power.value <= 0) { state.power.value = 0; state.power.dir = 1; }
      break;
    case 'kickAnim':
      state.animT += dt;
      if (state.animT >= 0.55 && !outcomeApplied) {
        outcomeApplied = true;
        applyOutcome(state);
        const shot = state.shot;
        if (shot.outcome === 'goal' && shot.shooter === 'you') { sfx.goal(); spawnConfetti(state); }
        else if (shot.outcome === 'goal') sfx.miss();
        else if (shot.outcome === 'save') sfx.save();
        else if (shot.outcome === 'post') sfx.post();
        else sfx.miss();
      }
      if (state.animT >= 1.05) {
        state.phase = 'result';
        state.phaseT = 0;
        outcomeApplied = false;
      }
      break;
    case 'result':
      if (state.phaseT >= 1.7) {
        afterResult(state);
        if (state.phase === 'champion') sfx.fanfare();
        else if (state.phase === 'matchEnd' || state.phase === 'gameover') sfx.whistle();
      }
      break;
    default:
      break;
  }
}

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!state.frozen) update(dt);
  render(ctx, state, state.frozen ? 0 : dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
