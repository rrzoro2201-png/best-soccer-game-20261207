// PENALTY KINGS 3D game logic: a three-round penalty-shootout tournament.
// You alternate taking kicks (aim + power) and keeping goal (read the CPU
// run-up lean, pick one of six dive zones). Best of five, then sudden death.
// This module owns state and rules; scene.js draws it, hud.js labels it.

import { GOAL, zoneOf, zoneCenter } from './scene.js';
import { makeRng } from './rng.js';
import { sfx } from './audio.js';

export const ROUNDS = [
  { name: 'QUARTER FINAL', team: 'FC PIXELTON', read: 0.24, honesty: 0.8,
    keeperKit: { shirt: [250, 205, 40], shorts: [24, 24, 28], socks: [250, 205, 40], trim: [20, 32, 60], gloves: [240, 240, 240], skin: [232, 183, 140], hair: [40, 30, 20] },
    shooterKit: { shirt: [40, 170, 80], shorts: [240, 240, 240], socks: [40, 170, 80], trim: [245, 248, 252], skin: [150, 100, 66], hair: [15, 12, 10] } },
  { name: 'SEMI FINAL', team: 'RETRO ROVERS', read: 0.4, honesty: 0.7,
    keeperKit: { shirt: [220, 60, 160], shorts: [240, 240, 240], socks: [220, 60, 160], trim: [245, 248, 252], gloves: [255, 220, 60], skin: [150, 100, 66], hair: [15, 12, 10] },
    shooterKit: { shirt: [130, 80, 220], shorts: [24, 24, 28], socks: [130, 80, 220], trim: [255, 210, 62], skin: [232, 183, 140], hair: [90, 60, 30] } },
  { name: 'FINAL', team: 'CHAMPION CITY', read: 0.55, honesty: 0.6,
    keeperKit: { shirt: [215, 40, 45], shorts: [18, 18, 22], socks: [215, 40, 45], trim: [245, 248, 252], gloves: [240, 240, 240], skin: [232, 183, 140], hair: [20, 16, 12] },
    shooterKit: { shirt: [28, 28, 34], shorts: [215, 40, 45], socks: [28, 28, 34], trim: [215, 40, 45], skin: [150, 100, 66], hair: [15, 12, 10] } },
];
const YOU_SHOOTER = { shirt: [38, 178, 230], shorts: [245, 248, 252], socks: [38, 178, 230], trim: [255, 210, 62], skin: [232, 183, 140], hair: [40, 30, 20] };
const YOU_KEEPER = { shirt: [255, 140, 40], shorts: [18, 18, 22], socks: [255, 140, 40], trim: [18, 18, 22], gloves: [245, 248, 252], skin: [150, 100, 66], hair: [15, 12, 10] };

const GOAL_LINES = ['GOAL! Buried in the corner!', 'GOAL! Sent him the wrong way.', 'GOAL! Top bins!', 'GOAL! Too hot to handle!'];
const SAVE_LINES = ['SAVED! He read it all the way.', 'SAVED! Strong wrists!', 'SAVED! Fingertips deny you.'];
const MISS_LINES = ['OFF TARGET! Skied it!', 'WIDE! Dragged past the post.', 'OVER! Row Z for that one.'];
const CPU_GOAL_LINES = ['CPU scores. Low and hard.', 'CPU scores. Right in the corner.', 'CPU scores. No chance for you.'];
const CPU_SAVE_LINES = ['SAVED! You read the lean!', 'SAVED! What a stop!', 'SAVED! You guessed right!'];
const CPU_MISS_LINES = ['CPU misses! Wide of the post.', 'CPU skies it! Over the bar.', 'CPU drags it wide!'];

export function createGame(seed) {
  const rng = makeRng(seed || 12345);
  const st = {
    phase: 'title', phaseT: 0, frozen: false,
    round: 0, scoreYou: 0, scoreCpu: 0,
    kicksYou: [], kicksCpu: [], suddenDeath: false,
    stats: { goals: 0, saves: 0, streak: 0, bestStreak: 0 },
    log: [],
    aim: { x: 0, y: 1.2, locked: false, sweepT: 0, mouse: false },
    power: { value: 0, dir: 1, active: false },
    keeper: { kit: ROUNDS[0].keeperKit, diveZone: null, diveT: 0 },
    shooter: { kit: YOU_SHOOTER, pos: [-0.85, 0, 14.3], phase: 'stand', t: 0, lean: 0 },
    ball: { pos: [0, 0.11, GOAL.spotZ], visible: true, spin: 0, trail: [], netRipple: 0 },
    flight: null, outcome: null,
    keep: { tellCol: 1, pick: null, cpuTarget: null, cpuPower: 70 },
    confetti: [], banner: null, prompt: '',
    reticle: null, zoneGrid: null, tell: '',
    matchWinner: null,
  };

  function log(line) { st.log.unshift(line); st.log = st.log.slice(0, 4); }
  function setPhase(p) { st.phase = p; st.phaseT = 0; }

  function resetKickVisuals(shooterIsYou) {
    st.keeper.diveZone = null; st.keeper.diveT = 0;
    st.ball.pos = [0, 0.11, GOAL.spotZ]; st.ball.visible = true; st.ball.spin = 0;
    st.ball.trail = []; st.ball.netRipple = 0;
    st.flight = null; st.banner = null;
    st.shooter.pos = [-0.95, 0, 13.6]; st.shooter.phase = 'stand'; st.shooter.t = 0; st.shooter.lean = 0;
    st.shooter.kit = shooterIsYou ? YOU_SHOOTER : ROUNDS[st.round].shooterKit;
    st.keeper.kit = shooterIsYou ? ROUNDS[st.round].keeperKit : YOU_KEEPER;
  }

  function startMatch(round) {
    st.round = round; st.scoreYou = 0; st.scoreCpu = 0;
    st.kicksYou = []; st.kicksCpu = []; st.suddenDeath = false; st.matchWinner = null;
    st.log = [];
    log(`${ROUNDS[round].name}: YOU vs ${ROUNDS[round].team}`);
    resetKickVisuals(true);
    setPhase('intro');
    sfx.whistle(1);
  }

  function startYourKick() {
    resetKickVisuals(true);
    st.aim = { x: 0, y: 1.2, locked: false, sweepT: rng.range(0, 6), mouse: false };
    st.power = { value: 0, dir: 1, active: false };
    setPhase('aim');
  }

  function startCpuKick() {
    resetKickVisuals(false);
    const cfg = ROUNDS[st.round];
    // CPU picks a zone: corners get likelier in later rounds.
    const cornerW = 0.42 + st.round * 0.14;
    let zone;
    if (rng.chance(cornerW)) zone = rng.pick([0, 2, 3, 5]);
    else zone = rng.int(0, 5);
    const c = zoneCenter(zone);
    const miss = rng.chance(0.07);
    const post = !miss && rng.chance(0.04);
    let tx = c[0] + rng.range(-0.9, 0.9), ty = c[1] + rng.range(-0.5, 0.5);
    if (miss) { if (rng.chance(0.5)) tx = Math.sign(tx || 1) * rng.range(4.9, 5.7); else ty = rng.range(3.3, 3.9); }
    if (post) { tx = Math.sign(tx || 1) * GOAL.halfW; }
    st.keep.cpuTarget = { x: tx, y: Math.max(0.15, ty), zone: zoneOf(Math.max(-4.5, Math.min(4.5, tx)), Math.min(2.9, Math.max(0.1, ty))), miss, post };
    st.keep.cpuPower = rng.range(58, 96);
    const trueCol = st.keep.cpuTarget.zone % 3;
    let tellCol = trueCol;
    if (!rng.chance(cfg.honesty)) tellCol = rng.pick([0, 1, 2].filter((c2) => c2 !== trueCol));
    st.keep.tellCol = tellCol; st.keep.pick = null;
    st.shooter.lean = tellCol === 0 ? -10 : tellCol === 2 ? 10 : 0;
    setPhase('keepPick');
  }

  function decide() {
    const ky = st.kicksYou.length, kc = st.kicksCpu.length;
    if (!st.suddenDeath) {
      const remY = 5 - ky, remC = 5 - kc;
      if (st.scoreYou > st.scoreCpu + remC) return 'you';
      if (st.scoreCpu > st.scoreYou + remY) return 'cpu';
      if (ky === 5 && kc === 5) {
        if (st.scoreYou !== st.scoreCpu) return st.scoreYou > st.scoreCpu ? 'you' : 'cpu';
        st.suddenDeath = true; log('SUDDEN DEATH! Next miss loses.');
      }
      return null;
    }
    if (ky === kc && ky > 5 && st.scoreYou !== st.scoreCpu) return st.scoreYou > st.scoreCpu ? 'you' : 'cpu';
    return null;
  }

  function afterKick() {
    const w = decide();
    if (w) {
      st.matchWinner = w;
      setPhase('matchEnd');
      if (w === 'you') { sfx.whistle(2); if (st.round === 2) sfx.champion(); }
      else sfx.whistle(3);
      return;
    }
    if (st.kicksYou.length === st.kicksCpu.length) startYourKick();
    else startCpuKick();
  }

  function spawnConfetti(n = 150) {
    const cols = ['#ffd23e', '#57c8ff', '#ff6a4d', '#35e08a', '#ff9fd0', '#ffffff'];
    for (let i = 0; i < n; i++) {
      st.confetti.push({
        pos: [rng.range(-3.4, 3.4), rng.range(1.6, 3.4), rng.range(-0.6, 1.6)],
        vel: [rng.range(-0.7, 0.7), rng.range(0.4, 1.8), rng.range(-0.4, 0.9)],
        rot: rng.range(0, 6.28), vr: rng.range(-4, 4), color: rng.pick(cols), life: rng.range(1.6, 2.8),
      });
    }
  }

  function beginFlight(target, kind) {
    // kind: 'goal' | 'save' | 'miss' | 'post-out' | 'post-in'
    const end = kind === 'goal' || kind === 'post-in'
      ? [target.x, target.y, -0.75]
      : kind === 'save'
        ? [target.x + Math.sign(target.x || 1) * 1.7, Math.max(0.2, target.y - 0.5), 1.6]
        : [target.x * 1.12, target.y, -1.6];
    st.flight = { from: [0, 0.11, GOAL.spotZ], ctrl: [target.x * 0.55, Math.max(target.y, 0.6) + 0.35, GOAL.spotZ * 0.45], mid: [target.x, target.y, kind === 'save' ? 0.45 : 0], end, t: 0, kind };
    sfx.kick();
  }

  function resolveYourKick() {
    const cfg = ROUNDS[st.round];
    const p = st.power.value;
    let tx = st.aim.x, ty = st.aim.y;
    const err = p > 70 ? ((p - 70) / 30) * 0.85 : 0.05;
    tx += rng.range(-err, err) * 0.7; ty += rng.range(-err, err) * 0.45;
    let skied = false;
    if (p > 88 && rng.chance(((p - 88) / 12) * 0.75)) { ty += rng.range(0.9, 1.8); skied = true; }
    const inside = Math.abs(tx) <= GOAL.halfW && ty <= GOAL.h && ty >= 0;
    const nearPost = Math.abs(Math.abs(tx) - GOAL.halfW) < 0.13 || Math.abs(ty - GOAL.h) < 0.13;
    const zone = zoneOf(Math.max(-4.5, Math.min(4.5, tx)), Math.max(0.1, Math.min(2.9, ty)));
    let diveZone;
    if (rng.chance(cfg.read)) diveZone = zone;
    else diveZone = rng.pick([0, 1, 2, 3, 4, 5].filter((z) => z !== zone).concat([4]));
    st.keeper.diveZone = diveZone;
    let kind, line;
    if (!inside) { kind = nearPost ? 'post-out' : 'miss'; line = nearPost ? 'POST! Inches away!' : (skied ? MISS_LINES[0] : rng.pick(MISS_LINES)); }
    else if (nearPost && rng.chance(0.45)) { kind = 'post-out'; line = 'POST! Off the woodwork!'; }
    else if (diveZone === zone) {
      const corner = Math.abs(tx) > 3.7 && (ty > 2.2 || ty < 0.7);
      if (corner && p >= 52) { kind = 'goal'; line = GOAL_LINES[0]; }
      else if (p >= 93 && rng.chance(0.4)) { kind = 'goal'; line = GOAL_LINES[3]; }
      else { kind = 'save'; line = rng.pick(SAVE_LINES); }
    } else { kind = 'goal'; line = nearPost ? 'GOAL! In off the post!' : rng.pick(GOAL_LINES); }
    st.outcome = { who: 'you', kind, line, target: { x: tx, y: ty } };
    st.shooter.phase = 'run';
    setPhase('kickAnim');
  }

  function resolveCpuKick() {
    const t = st.keep.cpuTarget;
    const pick = st.keep.pick;
    st.keeper.diveZone = pick;
    let kind, line;
    if (t.miss) { kind = 'miss'; line = rng.pick(CPU_MISS_LINES); }
    else if (t.post) { kind = rng.chance(0.5) ? 'post-in' : 'post-out'; line = kind === 'post-in' ? 'CPU scores. In off the post.' : 'POST! CPU rattles the woodwork!'; }
    else if (pick === t.zone) {
      const corner = Math.abs(t.x) > 3.7 && (t.y > 2.2 || t.y < 0.7);
      if (corner && rng.chance(0.3 + st.round * 0.1)) { kind = 'goal'; line = CPU_GOAL_LINES[1]; }
      else { kind = 'save'; line = rng.pick(CPU_SAVE_LINES); }
    } else { kind = 'goal'; line = rng.pick(CPU_GOAL_LINES); }
    st.outcome = { who: 'cpu', kind, line, target: { x: t.x, y: t.y } };
    st.shooter.phase = 'run';
    setPhase('keepAnim');
  }

  function applyOutcome() {
    const o = st.outcome;
    const goal = o.kind === 'goal' || o.kind === 'post-in';
    if (o.who === 'you') {
      st.kicksYou.push(goal);
      if (goal) { st.scoreYou++; st.stats.goals++; st.stats.streak++; st.stats.bestStreak = Math.max(st.stats.bestStreak, st.stats.streak); }
      else st.stats.streak = 0;
    } else {
      st.kicksCpu.push(goal);
      if (goal) st.scoreCpu++;
      if (o.kind === 'save') st.stats.saves++;
    }
    log(o.line);
    st.banner = { main: goal ? 'GOAL!' : o.kind === 'save' ? 'SAVED!' : o.kind.startsWith('post') ? 'POST!' : 'MISS!', sub: o.line, bad: o.who === 'you' ? !goal : goal };
    st.shooter.phase = goal ? (o.who === 'you' ? 'celebrate' : 'celebrate') : (o.who === 'you' ? 'deject' : 'deject');
    if (goal) { sfx.goal(); spawnConfetti(o.who === 'you' ? 150 : 60); st.ball.netRipple = 1; }
    else if (o.kind === 'save') sfx.save();
    else if (o.kind.startsWith('post')) sfx.post();
    else sfx.miss();
    setPhase('result');
  }

  function updateFlight(dt) {
    const f = st.flight; if (!f) return;
    f.t += dt / 0.52;
    const t = Math.min(1, f.t);
    const bez = (a, b, c, tt) => {
      const u = 1 - tt;
      return [u * u * a[0] + 2 * u * tt * b[0] + tt * tt * c[0], u * u * a[1] + 2 * u * tt * b[1] + tt * tt * c[1], u * u * a[2] + 2 * u * tt * b[2] + tt * tt * c[2]];
    };
    if (t < 0.72) st.ball.pos = bez(f.from, f.ctrl, f.mid, t / 0.72);
    else st.ball.pos = V_lerp(f.mid, f.end, (t - 0.72) / 0.28);
    st.ball.spin += dt * 14;
    // Keep a short flight trail for the renderer's motion ghosts.
    st.ball.trail.push([...st.ball.pos]);
    if (st.ball.trail.length > 7) st.ball.trail.shift();
    if (f.t >= 1 && st.phase !== 'result') applyOutcome();
  }
  function V_lerp(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

  function updateConfetti(dt) {
    for (const p of st.confetti) {
      p.life -= dt;
      p.vel[1] -= 2.6 * dt; p.vel[0] *= (1 - 0.6 * dt); p.vel[2] *= (1 - 0.6 * dt);
      p.pos = [p.pos[0] + p.vel[0] * dt, Math.max(0.03, p.pos[1] + p.vel[1] * dt), p.pos[2] + p.vel[2] * dt];
      p.rot += p.vr * dt;
    }
    st.confetti = st.confetti.filter((p) => p.life > 0);
  }

  function update(dt) {
    updateConfetti(dt);
    st.shooter.t += dt;
    if (st.frozen) { updateFlight(0); return; }
    if (st.ball.netRipple > 0) st.ball.netRipple = Math.max(0, st.ball.netRipple - dt * 0.45);
    st.phaseT += dt;
    switch (st.phase) {
      case 'title': break;
      case 'intro': if (st.phaseT > 1.4) startYourKick(); break;
      case 'aim': {
        if (!st.aim.mouse) {
          st.aim.sweepT += dt;
          st.aim.x = Math.sin(st.aim.sweepT * 1.7) * 4.2;
          st.aim.y = 1.5 + Math.sin(st.aim.sweepT * 2.6 + 1.3) * 1.3;
        }
        break;
      }
      case 'power': {
        st.power.value += st.power.dir * dt * 105;
        if (st.power.value >= 100) { st.power.value = 100; st.power.dir = -1; }
        if (st.power.value <= 0) { st.power.value = 0; st.power.dir = 1; }
        break;
      }
      case 'kickAnim': case 'keepAnim': {
        const runDur = 0.55;
        if (st.phaseT < runDur) {
          const t = st.phaseT / runDur;
          st.shooter.pos = [-0.95 + 0.55 * t, 0, 13.6 - 2.0 * t];
          st.shooter.phase = 'run'; st.shooter.t = t;
        } else if (!st.flight) {
          st.shooter.phase = 'kick'; st.shooter.t = 0;
          beginFlight(st.outcome.target, st.outcome.kind);
        } else {
          st.shooter.t = Math.min(1, st.shooter.t + dt);
          if (st.phaseT > runDur + 0.1) st.keeper.diveT = Math.min(1, st.keeper.diveT + dt / 0.42);
          updateFlight(dt);
        }
        break;
      }
      case 'result': {
        st.keeper.diveT = Math.min(1, st.keeper.diveT + dt / 0.42);
        if (st.phaseT > 1.7) afterKick();
        break;
      }
      case 'matchEnd': {
        if (st.matchWinner === 'you' && st.round === 2 && st.phaseT > 0.4 && st.confetti.length < 40) spawnConfetti(120);
        if (st.phaseT > 2.6) {
          if (st.matchWinner === 'you') {
            if (st.round === 2) setPhase('champion');
            else startMatch(st.round + 1);
          } else setPhase('gameover');
        }
        break;
      }
      default: break;
    }
    // Derived view state for scene + HUD.
    st.reticle = (st.phase === 'aim' || st.phase === 'power') ? { x: st.aim.x, y: st.aim.y, locked: st.phase === 'power' } : null;
    st.zoneGrid = st.phase === 'keepPick' ? { hover: st.keep.hover ?? null } : null;
    st.tell = st.phase === 'keepPick'
      ? (st.suddenDeath && st.scoreYou > st.scoreCpu ? 'SUDDEN DEATH · CPU MUST SCORE · ' : '') + `CPU leans ${st.keep.tellCol === 0 ? 'LEFT' : st.keep.tellCol === 2 ? 'RIGHT' : 'CENTRE'}!`
      : '';
    st.prompt =
      st.phase === 'aim' ? 'AIM — click or SPACE to lock the reticle' :
      st.phase === 'power' ? 'POWER — click or SPACE to shoot!' :
      st.phase === 'keepPick' ? 'PICK A DIVE ZONE — click the goal or press 1–6' :
      st.phase === 'intro' ? `${ROUNDS[st.round].name} — get ready…` :
      st.phase === 'matchEnd' ? (st.matchWinner === 'you' ? (st.round === 2 ? 'CHAMPIONS!' : 'YOU WIN THE SHOOTOUT!') : 'CPU WINS THE SHOOTOUT') :
      st.phase === 'champion' ? '★ CHAMPION ★ Click or ENTER to play again' :
      st.phase === 'gameover' ? 'FULL TIME — Click or ENTER to try again' :
      st.phase === 'result' ? (st.outcome ? st.outcome.line : '') : '';
  }

  function primaryAction() {
    if (st.frozen) return;
    if (st.phase === 'title') { sfx.click(); startMatch(0); }
    else if (st.phase === 'aim') { st.aim.locked = true; st.power = { value: 0, dir: 1, active: true }; setPhase('power'); sfx.click(); }
    else if (st.phase === 'power') { st.power.active = false; resolveYourKick(); }
    else if (st.phase === 'champion' || st.phase === 'gameover') { st.stats = { goals: 0, saves: 0, streak: 0, bestStreak: 0 }; startMatch(0); }
  }
  function pickZone(z) {
    if (st.frozen || st.phase !== 'keepPick') return;
    st.keep.pick = z; sfx.click(); resolveCpuKick();
  }
  function aimMouse(x, y) {
    if (st.phase !== 'aim') return;
    st.aim.mouse = true;
    st.aim.x = Math.max(-5.7, Math.min(5.7, x));
    st.aim.y = Math.max(0.05, Math.min(3.9, y));
  }
  function nudgeAim(dx, dy) {
    if (st.phase !== 'aim') return;
    st.aim.mouse = true;
    st.aim.x = Math.max(-5.7, Math.min(5.7, st.aim.x + dx));
    st.aim.y = Math.max(0.05, Math.min(3.9, st.aim.y + dy));
  }

  // Deterministic screenshot scenes (?shot=1..4).
  function applyShot(n) {
    st.frozen = true;
    st.confetti = [];
    if (n === 1) {
      st.phase = 'title'; st.round = 0; st.scoreYou = 0; st.scoreCpu = 0;
      st.kicksYou = []; st.kicksCpu = []; st.log = [];
      resetKickVisuals(true);
      st.shooter.pos = [-1.7, 0, 13.6];
    } else if (n === 2) {
      st.round = 1; st.kicksYou = [true, true]; st.kicksCpu = [true, false];
      st.scoreYou = 2; st.scoreCpu = 1;
      st.stats = { goals: 5, saves: 3, streak: 2, bestStreak: 3 };
      resetKickVisuals(true);
      st.phase = 'power';
      st.aim = { x: -3.95, y: 2.55, locked: true, sweepT: 0, mouse: true };
      st.power = { value: 78, dir: 1, active: true };
      st.log = ['GOAL! Buried in the corner!', 'CPU misses! Wide of the post.', 'GOAL! Sent him the wrong way.', 'SEMI FINAL: YOU vs RETRO ROVERS'];
      st.prompt = 'POWER — click or SPACE to shoot!';
      st.reticle = { x: -3.95, y: 2.55, locked: true };
    } else if (n === 3) {
      st.round = 2; st.kicksYou = [true, false, true, true]; st.kicksCpu = [true, false, true];
      st.scoreYou = 3; st.scoreCpu = 2;
      st.stats = { goals: 8, saves: 5, streak: 2, bestStreak: 3 };
      resetKickVisuals(true);
      st.phase = 'result';
      st.keeper.diveZone = 3; st.keeper.diveT = 1;
      st.ball.pos = [3.9, 2.5, -0.7]; st.ball.spin = 2.2;
      // Seed the flight trail + net ripple so the frozen goal reads as a
      // struck ball burying itself in the top corner.
      st.ball.netRipple = 0.9;
      st.ball.trail = [[1.15, 1.55, 7.6], [2.05, 2.15, 5.2], [2.85, 2.45, 3.0], [3.45, 2.52, 1.2], [3.8, 2.5, -0.1]];
      st.shooter.phase = 'celebrate'; st.shooter.t = 0.3; st.shooter.pos = [-1.55, 0, 12.6];
      st.banner = { main: 'GOAL!', sub: 'Buried in the corner!', bad: false };
      st.outcome = { who: 'you', kind: 'goal', line: 'GOAL! Buried in the corner!' };
      st.log = ['GOAL! Buried in the corner!', 'SAVED! You read the lean!', 'CPU scores. Low and hard.', 'FINAL: YOU vs CHAMPION CITY'];
      st.prompt = 'GOAL! Buried in the corner!';
      spawnConfetti(260);
      for (let i = 0; i < 30; i++) updateConfetti(1 / 60);
    } else if (n === 4) {
      st.round = 2; st.suddenDeath = true;
      st.kicksYou = [true, true, false, true, true, true]; st.kicksCpu = [true, false, true, true, true];
      st.scoreYou = 5; st.scoreCpu = 4;
      st.stats = { goals: 9, saves: 6, streak: 3, bestStreak: 3 };
      resetKickVisuals(false);
      st.phase = 'keepPick';
      st.keep.tellCol = 0; st.keep.hover = 3;
      st.shooter.lean = -10; st.shooter.phase = 'stand'; st.shooter.pos = [-0.95, 0, 13.6];
      st.zoneGrid = { hover: 3 };
      st.tell = 'SUDDEN DEATH · CPU MUST SCORE · leans LEFT!';
      st.log = ['GOAL! Top bins! Sudden death!', 'CPU scores. Low and hard.', 'SAVED! You read the lean!', 'FINAL: YOU vs CHAMPION CITY'];
      st.prompt = 'PICK A DIVE ZONE — click the goal or press 1–6';
    }
  }

  return { state: st, update, primaryAction, pickZone, aimMouse, nudgeAim, applyShot, startMatch };
}
