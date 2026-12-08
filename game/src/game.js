// PENALTY KINGS — shootout logic and state. Rendering lives in render.js.
import { makeRng } from './rng.js';

export const GOAL = { x: 340, y: 196, w: 600, h: 238 };
export const SPOT = { x: 640, y: 628 };

export const ROUNDS = [
  { name: 'QUARTER FINAL', short: 'QF', team: 'FC PIXELTON', keeper: 'GLOVES GARY', read: 0.24, tellHonest: 0.82, aiMiss: 0.13, aiCorner: 0.34, powerSpeed: 95 },
  { name: 'SEMI FINAL', short: 'SF', team: 'RETRO ROVERS', keeper: 'THE WALL', read: 0.40, tellHonest: 0.66, aiMiss: 0.08, aiCorner: 0.48, powerSpeed: 118 },
  { name: 'FINAL', short: 'F', team: 'CHAMPION CITY', keeper: 'KING KEEPER', read: 0.55, tellHonest: 0.55, aiMiss: 0.04, aiCorner: 0.62, powerSpeed: 140 },
];

export function zoneOf(x, y) {
  const col = Math.min(2, Math.max(0, Math.floor((x - GOAL.x) / (GOAL.w / 3))));
  const row = Math.min(1, Math.max(0, Math.floor((y - GOAL.y) / (GOAL.h / 2))));
  return row * 3 + col;
}

export function zoneCenter(zone) {
  const col = zone % 3;
  const row = Math.floor(zone / 3);
  return { x: GOAL.x + (col + 0.5) * (GOAL.w / 3), y: GOAL.y + (row + 0.5) * (GOAL.h / 2) };
}

export function zoneName(zone) {
  return ['TOP LEFT', 'TOP CENTER', 'TOP RIGHT', 'LOW LEFT', 'LOW CENTER', 'LOW RIGHT'][zone];
}

export function createGame(seed = 20261208) {
  const state = {
    rng: makeRng(seed),
    seed,
    phase: 'title',
    round: 0,
    scoreYou: 0,
    scoreCpu: 0,
    kicksYou: [],
    kicksCpu: [],
    suddenDeath: false,
    log: [],
    stats: { goals: 0, saves: 0, streak: 0, bestStreak: 0, shots: 0, faced: 0 },
    aim: { x: GOAL.x + GOAL.w / 2, y: GOAL.y + GOAL.h / 2, t: 0, manual: false },
    power: { value: 0, dir: 1 },
    shot: null,
    keep: null,
    cursorZone: 4,
    animT: 0,
    phaseT: 0,
    banner: '',
    bannerKind: '',
    confetti: [],
    frozen: false,
    time: 0,
  };
  return state;
}

export function shooter(state) {
  return (state.kicksYou.length + state.kicksCpu.length) % 2 === 0 ? 'you' : 'cpu';
}

export function kickLabel(state) {
  const n = Math.floor((state.kicksYou.length + state.kicksCpu.length) / 2) + 1;
  return state.suddenDeath ? `SUDDEN DEATH ${n - 5}` : `KICK ${Math.min(n, 5)} OF 5`;
}

function pushLog(state, line) {
  state.log.unshift(line);
  state.log = state.log.slice(0, 4);
}

export function startMatch(state, round) {
  state.round = round;
  state.scoreYou = 0;
  state.scoreCpu = 0;
  state.kicksYou = [];
  state.kicksCpu = [];
  state.suddenDeath = false;
  state.shot = null;
  state.keep = null;
  state.banner = '';
  state.log = [];
  pushLog(state, `${ROUNDS[round].name}: YOU vs ${ROUNDS[round].team}`);
  pushLog(state, `Keeper to beat: ${ROUNDS[round].keeper}`);
  state.phase = 'intro';
  state.phaseT = 0;
}

export function beginKick(state) {
  state.shot = null;
  state.keep = null;
  state.banner = '';
  state.phaseT = 0;
  state.animT = 0;
  if (shooter(state) === 'you') {
    state.aim = { x: GOAL.x + GOAL.w / 2, y: GOAL.y + GOAL.h / 2, t: state.rng.range(0, 6), manual: false };
    state.power = { value: 0, dir: 1 };
    state.phase = 'aim';
  } else {
    const r = ROUNDS[state.round];
    const rng = state.rng;
    // AI picks a zone: corners more often in later rounds.
    const corners = [0, 2, 3, 5];
    const zone = rng.chance(r.aiCorner) ? rng.pick(corners) : rng.int(0, 5);
    const side = zone % 3; // 0 left, 1 center, 2 right
    const honest = rng.chance(r.tellHonest);
    let tellSide = side;
    if (!honest) {
      const others = [0, 1, 2].filter((s) => s !== side);
      tellSide = rng.pick(others);
    }
    state.keep = {
      aiZone: zone,
      tellSide,
      pickZone: null,
      quality: rng.range(0.35, 1), // placement quality of the AI shot
      offTarget: rng.chance(r.aiMiss),
    };
    state.cursorZone = 4;
    state.phase = 'keepPick';
  }
}

function cornerFactor(x, y) {
  // 0 at goal center, 1 deep in a corner.
  const cx = GOAL.x + GOAL.w / 2;
  const cy = GOAL.y + GOAL.h / 2;
  const dx = Math.abs(x - cx) / (GOAL.w / 2);
  const dy = Math.abs(y - cy) / (GOAL.h / 2);
  return Math.min(1, (dx + dy) / 1.6);
}

export function resolvePlayerShot(state) {
  const r = ROUNDS[state.round];
  const rng = state.rng;
  const power = state.power.value;
  // Aim error grows with power.
  const spread = 6 + Math.max(0, power - 60) * 0.9;
  let tx = state.aim.x + rng.range(-spread, spread);
  let ty = state.aim.y + rng.range(-spread, spread);
  let outcome;
  let note = '';
  const skyRisk = power > 88 ? (power - 88) / 12 : 0;
  if (power > 88 && rng.chance(0.38 * skyRisk + 0.1)) {
    ty = GOAL.y - rng.range(24, 70);
    outcome = 'miss';
    note = 'SKIED IT! Too much power!';
  } else if (tx < GOAL.x - 6 || tx > GOAL.x + GOAL.w + 6 || ty < GOAL.y - 6) {
    outcome = 'miss';
    note = ty < GOAL.y ? 'Over the bar!' : 'Wide of the post!';
  } else if (tx < GOAL.x + 8 || tx > GOAL.x + GOAL.w - 8 || ty < GOAL.y + 8) {
    // Close to the frame: post chance.
    if (rng.chance(0.45)) {
      outcome = 'post';
      note = 'OFF THE POST!';
      tx = tx < GOAL.x + GOAL.w / 2 ? GOAL.x + 4 : GOAL.x + GOAL.w - 4;
    }
  }
  const zone = zoneOf(Math.min(Math.max(tx, GOAL.x + 4), GOAL.x + GOAL.w - 4), Math.min(Math.max(ty, GOAL.y + 4), GOAL.y + GOAL.h - 4));
  // Keeper read.
  let keeperZone;
  if (rng.chance(r.read)) keeperZone = zone;
  else {
    const others = [0, 1, 2, 3, 4, 5].filter((z) => z !== zone);
    keeperZone = rng.pick(others);
  }
  if (!outcome) {
    const corner = cornerFactor(tx, ty);
    if (keeperZone === zone) {
      let saveP = 0.82 - corner * 0.45;
      if (power < 30) saveP += 0.18;
      if (power >= 70) saveP -= 0.18;
      if (corner > 0.78 && power >= 55) saveP = Math.min(saveP, 0.32);
      if (rng.chance(Math.max(0.08, saveP))) { outcome = 'save'; note = `${r.keeper} read it!`; }
      else { outcome = 'goal'; note = corner > 0.7 ? 'Top bins! Unstoppable!' : 'Keeper got a hand to it — in!'; }
    } else if (Math.abs((keeperZone % 3) - (zone % 3)) === 1 && Math.floor(keeperZone / 3) === Math.floor(zone / 3) && rng.chance(0.16)) {
      outcome = 'save';
      note = 'Fingertip save!';
    } else {
      outcome = 'goal';
      note = corner > 0.7 ? 'Buried in the corner!' : 'Keeper sent the wrong way!';
    }
  }
  state.shot = { shooter: 'you', tx, ty, zone, keeperZone, outcome, note, power };
  state.phase = 'kickAnim';
  state.animT = 0;
  state.phaseT = 0;
}

export function resolveCpuShot(state) {
  const r = ROUNDS[state.round];
  const rng = state.rng;
  const keep = state.keep;
  const c = zoneCenter(keep.aiZone);
  // AI placement inside its zone, closer to the corner when quality is high.
  const col = keep.aiZone % 3;
  const row = Math.floor(keep.aiZone / 3);
  const cornerX = col === 0 ? GOAL.x + 26 : col === 2 ? GOAL.x + GOAL.w - 26 : c.x;
  const cornerY = row === 0 ? GOAL.y + 22 : GOAL.y + GOAL.h - 22;
  let tx = c.x + (cornerX - c.x) * keep.quality * 0.8;
  let ty = c.y + (cornerY - c.y) * keep.quality * 0.8;
  let outcome;
  let note = '';
  if (keep.offTarget) {
    if (rng.chance(0.5)) { ty = GOAL.y - rng.range(20, 60); note = 'CPU skies it!'; }
    else { tx = col === 0 ? GOAL.x - rng.range(16, 50) : GOAL.x + GOAL.w + rng.range(16, 50); note = 'CPU drags it wide!'; }
    outcome = 'miss';
  } else {
    const pick = keep.pickZone;
    if (pick === keep.aiZone) {
      const unstoppable = keep.quality > 0.85 ? (state.round === 2 ? 0.24 : 0.1) : 0.03;
      if (rng.chance(unstoppable)) { outcome = 'goal'; note = 'Too good — in off the dive!'; }
      else { outcome = 'save'; note = 'YOU SAVED IT!'; }
    } else if (pick % 3 === keep.aiZone % 3 && rng.chance(0.3)) {
      outcome = 'save';
      note = 'Fingertips! You got there!';
    } else {
      outcome = 'goal';
      note = 'CPU scores.';
    }
  }
  state.shot = { shooter: 'cpu', tx, ty, zone: keep.aiZone, keeperZone: keep.pickZone, outcome, note, power: 60 + keep.quality * 30 };
  state.phase = 'kickAnim';
  state.animT = 0;
  state.phaseT = 0;
}

export function applyOutcome(state) {
  const shot = state.shot;
  const scored = shot.outcome === 'goal';
  if (shot.shooter === 'you') {
    state.kicksYou.push(shot.outcome);
    state.stats.shots++;
    if (scored) {
      state.scoreYou++;
      state.stats.goals++;
      state.stats.streak++;
      state.stats.bestStreak = Math.max(state.stats.bestStreak, state.stats.streak);
      pushLog(state, `GOAL! ${shot.note}`);
    } else {
      state.stats.streak = 0;
      pushLog(state, shot.outcome === 'save' ? `SAVED. ${shot.note}` : `${shot.note}`);
    }
  } else {
    state.kicksCpu.push(shot.outcome);
    state.stats.faced++;
    if (scored) {
      state.scoreCpu++;
      pushLog(state, `CPU GOAL. ${shot.note}`);
    } else if (shot.outcome === 'save') {
      state.stats.saves++;
      pushLog(state, `SAVED! ${shot.note}`);
    } else {
      pushLog(state, `${shot.note}`);
    }
  }
  state.banner = shot.outcome === 'goal' ? (shot.shooter === 'you' ? 'GOAL!' : 'CPU SCORES') : shot.outcome === 'save' ? (shot.shooter === 'you' ? 'SAVED!' : 'YOU SAVED IT!') : shot.outcome === 'post' ? 'OFF THE POST!' : 'NO GOAL!';
  state.bannerKind = shot.outcome === 'goal' ? (shot.shooter === 'you' ? 'good' : 'bad') : shot.outcome === 'save' && shot.shooter === 'cpu' ? 'good' : 'neutral';
}

export function matchDecided(state) {
  const y = state.scoreYou;
  const c = state.scoreCpu;
  const ky = state.kicksYou.length;
  const kc = state.kicksCpu.length;
  if (ky >= 5 && kc >= 5 && ky === kc && y !== c) return y > c ? 'you' : 'cpu';
  // Early decision inside the first five pairs.
  const remYou = Math.max(0, 5 - ky);
  const remCpu = Math.max(0, 5 - kc);
  if (y > c + remCpu) return 'you';
  if (c > y + remYou) return 'cpu';
  return null;
}

export function afterResult(state) {
  const decided = matchDecided(state);
  if (decided === 'you') {
    if (state.round >= 2) { state.phase = 'champion'; }
    else { state.phase = 'matchEnd'; }
    state.phaseT = 0;
    return;
  }
  if (decided === 'cpu') {
    state.phase = 'gameover';
    state.phaseT = 0;
    return;
  }
  if (state.kicksYou.length >= 5 && state.kicksCpu.length >= 5 && state.scoreYou === state.scoreCpu) {
    state.suddenDeath = true;
  }
  beginKick(state);
}
