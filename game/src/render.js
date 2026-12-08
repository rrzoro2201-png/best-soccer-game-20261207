// All drawing: scene, HUD, prompts and full screens. Reads state, never mutates game logic.
import { GOAL, SPOT, ROUNDS, kickLabel, zoneName } from './game.js';
import { drawStadium, drawGoal, drawKeeper, drawKicker, drawBall, drawConfetti } from './sprites.js';

const YOU_COLORS = { skin: '#f2c79b', shirt: '#18b7d6', shorts: '#ffffff', socks: '#18b7d6' };
const CPU_COLORS = { skin: '#c98a5e', shirt: '#e33f36', shorts: '#17202a', socks: '#e33f36' };
const KEEPER_CPU = { skin: '#8a5a3b', shirt: '#ffd34e', shorts: '#17202a', socks: '#ffd34e' };
const KEEPER_YOU = { skin: '#f2c79b', shirt: '#43d17c', shorts: '#17202a', socks: '#43d17c' };

function panel(ctx, x, y, w, h, fill = 'rgba(4,20,38,0.82)') {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(140,210,255,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function text(ctx, str, x, y, size, color = '#ffffff', align = 'center', weight = 'bold') {
  ctx.font = `${weight} ${size}px Verdana, Geneva, sans-serif`;
  ctx.textAlign = align;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillText(str, x + 2, y + 2);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function drawDots(ctx, kicks, x, y, label) {
  text(ctx, label, x, y + 6, 17, '#9fd8ff', 'left');
  const total = Math.max(5, kicks.length);
  for (let i = 0; i < total; i++) {
    const cx = x + 58 + i * 26;
    ctx.beginPath();
    ctx.arc(cx, y, 10, 0, Math.PI * 2);
    if (i < kicks.length) {
      ctx.fillStyle = kicks[i] === 'goal' ? '#43d17c' : '#ff5a4e';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
      if (kicks[i] !== 'goal') {
        ctx.strokeStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(cx - 5, y - 5); ctx.lineTo(cx + 5, y + 5);
        ctx.moveTo(cx + 5, y - 5); ctx.lineTo(cx - 5, y + 5);
        ctx.stroke();
      }
    } else {
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
}

function drawHud(ctx, state) {
  const r = ROUNDS[state.round];
  panel(ctx, 10, 8, 1260, 100);
  text(ctx, r.name, 28, 42, 25, '#ffd34e', 'left');
  text(ctx, `YOU vs ${r.team}`, 28, 72, 19, '#d9f2ff', 'left');
  text(ctx, kickLabel(state), 28, 96, 16, '#9fd8ff', 'left');
  text(ctx, `YOU  ${state.scoreYou} — ${state.scoreCpu}  CPU`, 640, 68, 58, '#ffffff');
  text(ctx, state.suddenDeath ? 'SUDDEN DEATH' : 'PENALTY SHOOTOUT', 640, 96, 16, state.suddenDeath ? '#ff5a4e' : '#9fd8ff');
  drawDots(ctx, state.kicksYou, 930, 40, 'YOU');
  drawDots(ctx, state.kicksCpu, 930, 74, 'CPU');
  // Bracket chips.
  const labels = ['QF', 'SF', 'FINAL', '★'];
  labels.forEach((label, i) => {
    const x = 640 + (i - 1.5) * 92;
    const done = i < state.round || (i === 3 && state.phase === 'champion');
    const current = i === state.round;
    ctx.fillStyle = done ? '#43d17c' : current ? '#ffd34e' : 'rgba(8,30,54,0.95)';
    ctx.beginPath();
    ctx.roundRect(x - 40, 116, 80, 26, 13);
    ctx.fill();
    ctx.strokeStyle = 'rgba(160,220,255,0.55)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    text(ctx, label, x, 135, 15, done || current ? '#10233a' : '#9fd8ff');
  });
}

function drawPowerBar(ctx, state) {
  const x = 500;
  const y = 700;
  const w = 280;
  const h = 24;
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillRect(x, y, w, h);
  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, '#43d17c');
  grad.addColorStop(0.65, '#ffd34e');
  grad.addColorStop(0.88, '#ff8a3e');
  grad.addColorStop(1, '#ff5a4e');
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, (w * state.power.value) / 100, h);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
  // Danger marker at 88.
  const dx = x + (w * 88) / 100;
  ctx.strokeStyle = '#ff5a4e';
  ctx.beginPath();
  ctx.moveTo(dx, y - 5); ctx.lineTo(dx, y + h + 5);
  ctx.stroke();
  text(ctx, `POWER ${Math.round(state.power.value)}`, x + w / 2, y + h + 24, 18, '#ffffff');
}

function drawBottom(ctx, state) {
  panel(ctx, 12, 636, 442, 152);
  text(ctx, 'MATCH LOG', 28, 664, 17, '#ffd34e', 'left');
  state.log.forEach((line, i) => {
    ctx.font = `${i === 0 ? 'bold' : 'normal'} 20px Verdana, Geneva, sans-serif`;
    let shown = line;
    while (ctx.measureText(shown).width > 404 && shown.length > 4) shown = shown.slice(0, -2);
    if (shown !== line) shown += '…';
    text(ctx, shown, 28, 694 + i * 26, 20, i === 0 ? '#ffffff' : '#bfe9ff', 'left', i === 0 ? 'bold' : 'normal');
  });

  panel(ctx, 466, 636, 348, 152);
  if (state.phase === 'aim') {
    text(ctx, 'AIM YOUR SHOT!', 640, 672, 26, '#ffd34e');
    text(ctx, 'Mouse / arrows to aim', 640, 702, 18, '#d9f2ff', 'center', 'normal');
    text(ctx, 'CLICK or SPACE to lock', 640, 728, 18, '#ffffff');
  } else if (state.phase === 'power') {
    text(ctx, 'LOCK THE POWER!', 640, 672, 26, '#ffd34e');
    drawPowerBar(ctx, state);
  } else if (state.phase === 'keepPick') {
    const tell = state.keep ? ['LEFT', 'CENTER', 'RIGHT'][state.keep.tellSide] : '';
    text(ctx, 'PICK YOUR DIVE!', 640, 672, 26, '#ffd34e');
    text(ctx, `Run-up leans ${tell} — trust it?`, 640, 702, 19, '#ffffff');
    text(ctx, 'Click a zone or press 1–6', 640, 728, 17, '#d9f2ff', 'center', 'normal');
  } else if (state.phase === 'kickAnim') {
    text(ctx, state.shot && state.shot.shooter === 'you' ? 'SHOT AWAY...' : 'CPU SHOOTS...', 640, 700, 26, '#ffd34e');
  } else if (state.phase === 'result') {
    text(ctx, state.shot ? state.shot.note : '', 640, 700, 20, '#ffffff');
  } else {
    text(ctx, 'PENALTY KINGS', 640, 700, 24, '#ffd34e');
  }

  panel(ctx, 826, 636, 442, 152);
  text(ctx, 'YOUR NUMBERS', 842, 664, 17, '#ffd34e', 'left');
  text(ctx, `Goals ${state.stats.goals}`, 842, 696, 21, '#ffffff', 'left');
  text(ctx, `Saves ${state.stats.saves}`, 842, 726, 21, '#ffffff', 'left');
  text(ctx, `Streak ${state.stats.streak}  (best ${state.stats.bestStreak})`, 842, 756, 21, '#ffffff', 'left');
  text(ctx, 'Mouse + SPACE play everything', 1252, 664, 15, '#9fd8ff', 'right', 'normal');
}

function ballPosition(state) {
  const shot = state.shot;
  if (!shot) return { x: SPOT.x, y: SPOT.y, r: 16 };
  if (state.phase !== 'kickAnim' && state.phase !== 'result') return { x: SPOT.x, y: SPOT.y, r: 16 };
  const t = Math.min(1, state.animT / 0.55);
  const e = Math.pow(t, 0.75);
  let x = SPOT.x + (shot.tx - SPOT.x) * e;
  let y = SPOT.y + (shot.ty - SPOT.y) * e - Math.sin(e * Math.PI) * 26;
  let r = 16 - e * 7;
  if (t >= 1) {
    y = shot.ty;
    if (shot.outcome === 'save') {
      const dir = shot.keeperZone % 3 === 0 ? -1 : 1;
      x = shot.tx + dir * 54;
      y = shot.ty + 40;
    } else if (shot.outcome === 'post') {
      x = shot.tx + (shot.tx < 640 ? -70 : 70);
      y = shot.ty + 64;
    } else if (shot.outcome === 'goal') {
      y = shot.ty + 6;
    }
  }
  return { x, y, r };
}

function drawScene(ctx, state) {
  drawStadium(ctx, state.time);
  const cpuShooting = state.phase === 'keepPick' || (state.shot && state.shot.shooter === 'cpu' && (state.phase === 'kickAnim' || state.phase === 'result'));
  drawGoal(ctx, {
    showZones: state.phase === 'keepPick',
    cursorZone: state.cursorZone,
    pickedZone: state.keep ? state.keep.pickZone : null,
  });
  drawKeeper(ctx, state, cpuShooting ? KEEPER_YOU : KEEPER_CPU);
  if (cpuShooting) drawKicker(ctx, state, CPU_COLORS, 'right');
  else drawKicker(ctx, state, YOU_COLORS, 'left');
  const ball = ballPosition(state);
  drawBall(ctx, ball.x, ball.y, ball.r);
  // Reticle.
  if (state.phase === 'aim' || state.phase === 'power') {
    const locked = state.phase === 'power';
    ctx.strokeStyle = locked ? '#ffd34e' : '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(state.aim.x, state.aim.y, 17, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(state.aim.x - 26, state.aim.y); ctx.lineTo(state.aim.x - 8, state.aim.y);
    ctx.moveTo(state.aim.x + 8, state.aim.y); ctx.lineTo(state.aim.x + 26, state.aim.y);
    ctx.moveTo(state.aim.x, state.aim.y - 26); ctx.lineTo(state.aim.x, state.aim.y - 8);
    ctx.moveTo(state.aim.x, state.aim.y + 8); ctx.lineTo(state.aim.x, state.aim.y + 26);
    ctx.stroke();
    ctx.fillStyle = locked ? '#ffd34e' : '#ff5a4e';
    ctx.beginPath();
    ctx.arc(state.aim.x, state.aim.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBanner(ctx, state) {
  if (state.phase !== 'result' || !state.banner) return;
  const color = state.bannerKind === 'good' ? '#43d17c' : state.bannerKind === 'bad' ? '#ff5a4e' : '#ffd34e';
  panel(ctx, 340, 436, 600, 82, 'rgba(4,20,38,0.88)');
  text(ctx, state.banner, 640, 494, 52, color);
}

function drawTitle(ctx, state) {
  ctx.fillStyle = 'rgba(3,12,24,0.55)';
  ctx.fillRect(0, 0, 1280, 800);
  panel(ctx, 190, 96, 900, 608, 'rgba(4,20,38,0.92)');
  text(ctx, 'PENALTY', 640, 196, 88, '#ffd34e');
  text(ctx, 'KINGS', 640, 276, 88, '#5ec8ff');
  text(ctx, 'Win the shootout. Take the crown.', 640, 316, 24, '#d9f2ff', 'center', 'normal');
  const stages = ['QUARTER FINAL\nFC PIXELTON', 'SEMI FINAL\nRETRO ROVERS', 'FINAL\nCHAMPION CITY', '★ CHAMPION ★'];
  stages.forEach((s, i) => {
    const x = 640 + (i - 1.5) * 196;
    ctx.fillStyle = i === 3 ? '#ffd34e' : 'rgba(20,60,100,0.9)';
    ctx.beginPath();
    ctx.roundRect(x - 88, 348, 176, 74, 10);
    ctx.fill();
    const [a, b] = s.split('\n');
    text(ctx, a, x, 380, 17, i === 3 ? '#10233a' : '#ffd34e');
    if (b) text(ctx, b, x, 404, 15, i === 3 ? '#10233a' : '#ffffff');
    if (i < 3) text(ctx, '›', x + 98, 396, 30, '#9fd8ff');
  });
  text(ctx, 'HOW TO PLAY', 640, 462, 20, '#ffd34e');
  text(ctx, 'Shoot: aim the reticle, lock it, then lock the power. Over 88 risks the sky!', 640, 492, 19, '#ffffff', 'center', 'normal');
  text(ctx, 'Keep: read the run-up lean, pick one of 6 dive zones, save the day.', 640, 520, 19, '#ffffff', 'center', 'normal');
  text(ctx, 'Best of 5 kicks each, then sudden death. Win 3 shootouts to lift the crown.', 640, 548, 19, '#ffffff', 'center', 'normal');
  if (state.frozen || Math.sin(state.time * 4) > -0.2) {
    text(ctx, 'CLICK OR PRESS ENTER TO START', 640, 622, 28, '#43d17c');
  }
  text(ctx, 'Mouse + keyboard · sound on for whistles and roars', 640, 662, 16, '#9fd8ff', 'center', 'normal');
}

function drawIntro(ctx, state) {
  const r = ROUNDS[state.round];
  ctx.fillStyle = 'rgba(3,12,24,0.45)';
  ctx.fillRect(0, 0, 1280, 800);
  panel(ctx, 240, 250, 800, 250, 'rgba(4,20,38,0.92)');
  text(ctx, r.name, 640, 330, 54, '#ffd34e');
  text(ctx, `YOU  vs  ${r.team}`, 640, 386, 34, '#ffffff');
  text(ctx, `Keeper to beat: ${r.keeper}`, 640, 430, 22, '#d9f2ff', 'center', 'normal');
  text(ctx, 'Click or press SPACE', 640, 472, 19, '#43d17c');
}

function drawEnd(ctx, state) {
  ctx.fillStyle = 'rgba(3,12,24,0.55)';
  ctx.fillRect(0, 0, 1280, 800);
  panel(ctx, 240, 170, 800, 460, 'rgba(4,20,38,0.94)');
  if (state.phase === 'champion') {
    // Pixel trophy.
    const tx = 640;
    const ty = 300;
    ctx.fillStyle = '#ffd34e';
    ctx.fillRect(tx - 54, ty - 70, 108, 66);
    ctx.fillRect(tx - 76, ty - 62, 22, 34);
    ctx.fillRect(tx + 54, ty - 62, 22, 34);
    ctx.fillRect(tx - 12, ty - 4, 24, 30);
    ctx.fillRect(tx - 40, ty + 26, 80, 14);
    ctx.fillStyle = '#b98a14';
    ctx.fillRect(tx - 54, ty - 70, 108, 10);
    text(ctx, 'CHAMPION!', 640, 420, 64, '#ffd34e');
    text(ctx, 'You conquered all three shootouts.', 640, 458, 22, '#ffffff', 'center', 'normal');
  } else if (state.phase === 'matchEnd') {
    text(ctx, 'YOU WIN THE SHOOTOUT!', 640, 300, 46, '#43d17c');
    text(ctx, `Final score: YOU ${state.scoreYou} — ${state.scoreCpu} CPU`, 640, 352, 28, '#ffffff');
    text(ctx, `Next: ${ROUNDS[state.round + 1].name} vs ${ROUNDS[state.round + 1].team}`, 640, 404, 24, '#ffd34e');
  } else {
    text(ctx, 'KNOCKED OUT', 640, 300, 56, '#ff5a4e');
    text(ctx, `Final score: YOU ${state.scoreYou} — ${state.scoreCpu} CPU`, 640, 352, 28, '#ffffff');
    text(ctx, `You fell in the ${ROUNDS[state.round].name}. The crown waits.`, 640, 404, 22, '#d9f2ff', 'center', 'normal');
  }
  text(ctx, `Goals ${state.stats.goals} · Saves ${state.stats.saves} · Best streak ${state.stats.bestStreak}`, 640, 500, 22, '#ffffff');
  text(ctx, state.phase === 'matchEnd' ? 'CLICK FOR THE NEXT ROUND' : 'CLICK OR PRESS ENTER TO PLAY AGAIN', 640, 566, 24, '#43d17c');
}

export function render(ctx, state, dt) {
  drawScene(ctx, state);
  drawConfetti(ctx, state, dt);
  drawHud(ctx, state);
  drawBottom(ctx, state);
  drawBanner(ctx, state);
  if (state.phase === 'title') drawTitle(ctx, state);
  else if (state.phase === 'intro') drawIntro(ctx, state);
  else if (state.phase === 'matchEnd' || state.phase === 'champion' || state.phase === 'gameover') drawEnd(ctx, state);
}
