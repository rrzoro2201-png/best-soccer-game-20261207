// Deterministic screenshot scenes (?shot=1..4): real game states, frozen mid-moment.
import { GOAL, startMatch } from './game.js';
import { spawnConfetti } from './sprites.js';

export function applyShot(state, n) {
  state.frozen = true;
  state.time = 2.4;
  if (n === 1) {
    state.phase = 'title';
    return;
  }
  if (n === 2) {
    startMatch(state, 1);
    state.scoreYou = 2;
    state.scoreCpu = 1;
    state.kicksYou = ['goal', 'miss', 'goal'];
    state.kicksCpu = ['goal', 'save', 'miss'];
    state.stats = { goals: 2, saves: 1, streak: 1, bestStreak: 2, shots: 3, faced: 3 };
    state.aim = { x: GOAL.x + 72, y: GOAL.y + 54, t: 0, manual: true };
    state.power = { value: 78, dir: 1 };
    state.log = ['GOAL! Buried in the corner!', 'CPU skies it over the bar!', 'SAVED! Fingertips from you!', 'SEMI FINAL: YOU vs RETRO ROVERS'];
    state.phase = 'power';
    return;
  }
  if (n === 3) {
    startMatch(state, 2);
    state.scoreYou = 3;
    state.scoreCpu = 2;
    state.kicksYou = ['goal', 'goal', 'save', 'goal'];
    state.kicksCpu = ['goal', 'miss', 'goal', 'save'];
    state.stats = { goals: 3, saves: 2, streak: 2, bestStreak: 2, shots: 4, faced: 4 };
    state.shot = {
      shooter: 'you',
      tx: GOAL.x + GOAL.w - 62,
      ty: GOAL.y + 50,
      zone: 2,
      keeperZone: 3,
      outcome: 'goal',
      note: 'Buried in the corner!',
      power: 82,
    };
    state.banner = 'GOAL!';
    state.bannerKind = 'good';
    state.log = ['GOAL! Buried in the corner!', 'CPU scores. Low and hard.', 'SAVED! You read the lean!', 'FINAL: YOU vs CHAMPION CITY'];
    state.animT = 1.2;
    state.phase = 'result';
    spawnConfetti(state);
    // Freeze confetti mid-air at varied heights.
    state.confetti.forEach((p, i) => { p.y = 170 + ((i * 37) % 260); });
    return;
  }
  if (n === 4) {
    startMatch(state, 2);
    state.suddenDeath = true;
    state.scoreYou = 5;
    state.scoreCpu = 4;
    state.kicksYou = ['goal', 'goal', 'miss', 'goal', 'goal', 'goal'];
    state.kicksCpu = ['goal', 'goal', 'goal', 'miss', 'goal'];
    state.stats = { goals: 5, saves: 1, streak: 3, bestStreak: 3, shots: 6, faced: 5 };
    state.keep = { aiZone: 0, tellSide: 0, pickZone: null, quality: 0.8, offTarget: false };
    state.cursorZone = 3;
    state.phaseT = 1.0;
    state.log = ['SUDDEN DEATH: you scored! CPU must score...', 'GOAL! Ice cold from you!', 'CPU scores. Level again.', 'FINAL: YOU vs CHAMPION CITY'];
    state.phase = 'keepPick';
  }
}
