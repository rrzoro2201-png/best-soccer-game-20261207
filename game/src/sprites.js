// Procedural pixel-art scene pieces: stadium, goal, keeper, kicker, ball, confetti.
import { GOAL, SPOT } from './game.js';
import { mulberry32 } from './rng.js';

const crowdRand = mulberry32(777);
const CROWD = [];
const CROWD_COLORS = ['#ffd34e', '#ff6b5e', '#5ec8ff', '#f2f2f2', '#7dff8a', '#ff9de2', '#ffa53e', '#9db4ff'];
for (let i = 0; i < 2600; i++) {
  CROWD.push({
    x: crowdRand() * 1280,
    y: 118 + crowdRand() * 92,
    c: CROWD_COLORS[Math.floor(crowdRand() * CROWD_COLORS.length)],
    p: crowdRand() * Math.PI * 2,
  });
}

function px(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export function drawStadium(ctx, t) {
  // Night sky.
  const sky = ctx.createLinearGradient(0, 0, 0, 240);
  sky.addColorStop(0, '#071528');
  sky.addColorStop(1, '#10365c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1280, 240);
  // Stars.
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  for (let i = 0; i < 40; i++) {
    const sx = (i * 173) % 1280;
    const sy = 8 + ((i * 97) % 90);
    ctx.fillRect(sx, sy, 2, 2);
  }
  // Stands band.
  px(ctx, 0, 112, 1280, 104, '#122c4a');
  px(ctx, 0, 112, 1280, 6, '#1d4a78');
  for (const fan of CROWD) {
    const bounce = Math.sin(t * 3 + fan.p) > 0.72 ? -3 : 0;
    px(ctx, fan.x, fan.y + bounce, 5, 5, fan.c);
  }
  // Floodlight towers and cones.
  for (const fx of [70, 1210]) {
    px(ctx, fx - 5, 40, 10, 92, '#2a3f57');
    px(ctx, fx - 26, 18, 52, 26, '#dceeff');
    for (let i = 0; i < 4; i++) px(ctx, fx - 20 + i * 12, 24, 8, 14, '#fff6bf');
    const cone = ctx.createLinearGradient(fx, 44, 640, 430);
    cone.addColorStop(0, 'rgba(255,246,191,0.20)');
    cone.addColorStop(1, 'rgba(255,246,191,0)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(fx - 24, 44);
    ctx.lineTo(fx + 24, 44);
    ctx.lineTo(640 + (fx < 640 ? 260 : -260), 450);
    ctx.closePath();
    ctx.fill();
  }
  // Pitch with mowing stripes.
  for (let i = 0; i < 8; i++) {
    px(ctx, 0, 430 + i * 47, 1280, 47, i % 2 ? '#1d7a3a' : '#229544');
  }
  // Penalty box lines (perspective).
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(120, 800); ctx.lineTo(300, 470); ctx.lineTo(980, 470); ctx.lineTo(1160, 800);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(300, 470); ctx.lineTo(980, 470);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(SPOT.x, SPOT.y, 90, Math.PI * 1.08, Math.PI * 1.92);
  ctx.stroke();
  px(ctx, SPOT.x - 5, SPOT.y - 2, 10, 4, '#ffffff');
  // Ad boards behind the goal line.
  px(ctx, 0, 438, 1280, 30, '#0b2c52');
  ctx.font = 'bold 20px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd34e';
  ctx.fillText('PENALTY KINGS ★ MAKE.FUN ★ PENALTY KINGS ★ MAKE.FUN ★ PENALTY KINGS', 640, 461);
}

export function drawGoal(ctx, opts = {}) {
  const { x, y, w, h } = GOAL;
  // Net depth.
  ctx.fillStyle = 'rgba(220,240,255,0.10)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(230,245,255,0.35)';
  ctx.lineWidth = 1;
  for (let gx = x + 20; gx < x + w; gx += 20) {
    ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx - 14, y + h); ctx.stroke();
  }
  for (let gy = y + 18; gy < y + h; gy += 18) {
    ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x + w, gy); ctx.stroke();
  }
  // Zone grid for the keeper pick.
  if (opts.showZones) {
    for (let zone = 0; zone < 6; zone++) {
      const col = zone % 3;
      const row = Math.floor(zone / 3);
      const zx = x + col * (w / 3);
      const zy = y + row * (h / 2);
      const active = zone === opts.cursorZone;
      const picked = zone === opts.pickedZone;
      ctx.fillStyle = picked ? 'rgba(125,255,138,0.35)' : active ? 'rgba(255,211,78,0.32)' : 'rgba(120,200,255,0.10)';
      ctx.fillRect(zx + 3, zy + 3, w / 3 - 6, h / 2 - 6);
      ctx.strokeStyle = active || picked ? '#ffd34e' : 'rgba(160,220,255,0.5)';
      ctx.lineWidth = active ? 4 : 2;
      ctx.strokeRect(zx + 3, zy + 3, w / 3 - 6, h / 2 - 6);
      ctx.font = 'bold 22px Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(String(zone + 1), zx + w / 6, zy + h / 4 + 8);
    }
  }
  // Frame.
  px(ctx, x - 8, y - 8, w + 16, 10, '#ffffff');
  px(ctx, x - 8, y - 8, 10, h + 8, '#ffffff');
  px(ctx, x + w - 2, y - 8, 10, h + 8, '#ffffff');
  px(ctx, x - 8, y + h - 2, w + 16, 4, 'rgba(255,255,255,0.5)');
}

function drawFigure(ctx, x, y, s, colors, pose) {
  // Chunky pixel player, feet at (x, y), s = pixel unit.
  const { skin, shirt, shorts, socks } = colors;
  const legSwing = pose.legSwing || 0;
  const armUp = pose.armUp || 0;
  const lean = pose.lean || 0;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(lean);
  // Legs.
  px(ctx, -5 * s, -10 * s + legSwing * s, 4 * s, 10 * s, skin);
  px(ctx, 1 * s, -10 * s - legSwing * s, 4 * s, 10 * s, skin);
  px(ctx, -5 * s, -3 * s + legSwing * s, 4 * s, 3 * s, socks);
  px(ctx, 1 * s, -3 * s - legSwing * s, 4 * s, 3 * s, socks);
  // Shorts and shirt.
  px(ctx, -6 * s, -16 * s, 12 * s, 7 * s, shorts);
  px(ctx, -6 * s, -27 * s, 12 * s, 12 * s, shirt);
  px(ctx, -6 * s, -27 * s, 12 * s, 3 * s, 'rgba(255,255,255,0.35)');
  // Arms.
  const ay = -26 * s - armUp * 6 * s;
  px(ctx, -10 * s, ay, 4 * s, 11 * s, shirt);
  px(ctx, 6 * s, ay, 4 * s, 11 * s, shirt);
  px(ctx, -10 * s, ay + 10 * s, 4 * s, 3 * s, skin);
  px(ctx, 6 * s, ay + 10 * s, 4 * s, 3 * s, skin);
  // Head.
  px(ctx, -4 * s, -36 * s, 8 * s, 9 * s, skin);
  px(ctx, -4 * s, -36 * s, 8 * s, 3 * s, '#241a12');
  ctx.restore();
}

export function drawKeeper(ctx, state, keeperColors) {
  const baseX = GOAL.x + GOAL.w / 2;
  const baseY = GOAL.y + GOAL.h - 4;
  let x = baseX;
  let y = baseY;
  let lean = 0;
  let armUp = 0.4;
  const shot = state.shot;
  if ((state.phase === 'kickAnim' || state.phase === 'result') && shot) {
    const t = Math.min(1, state.animT / 0.55);
    const ease = 1 - Math.pow(1 - t, 2);
    const col = shot.keeperZone % 3;
    const row = Math.floor(shot.keeperZone / 3);
    const targetX = GOAL.x + (col + 0.5) * (GOAL.w / 3);
    const targetY = row === 0 ? baseY - 86 : baseY - 18;
    x = baseX + (targetX - baseX) * ease;
    y = baseY + (targetY - baseY) * ease;
    lean = (col - 1) * 1.05 * ease;
    armUp = 1;
  } else if (state.phase === 'keepPick' || state.phase === 'aim' || state.phase === 'power') {
    y = baseY + Math.sin(state.time * 6) * 2;
    armUp = 0.5 + Math.sin(state.time * 6) * 0.12;
  }
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(x, baseY + 6, 44, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  drawFigure(ctx, x, y, 3.1, keeperColors, { armUp, lean, legSwing: 0 });
  // Gloves.
  ctx.fillStyle = '#ffffff';
  const gy = y - 26 * 3.1 - armUp * 6 * 3.1 + 10 * 3.1;
  ctx.fillRect(x - 10 * 3.1 - 2, gy, 10, 10);
  ctx.fillRect(x + 6 * 3.1 - 2, gy, 10, 10);
}

export function drawKicker(ctx, state, kickerColors, side) {
  const kicking = state.phase === 'kickAnim';
  const runT = state.phase === 'keepPick' ? Math.min(1, state.phaseT / 1.4) : 0;
  let x = side === 'left' ? SPOT.x - 74 : SPOT.x + 74;
  let y = SPOT.y + 16;
  let legSwing = 0;
  let lean = 0;
  if (state.phase === 'keepPick') {
    x += (side === 'left' ? 26 : -26) * runT;
    legSwing = Math.sin(state.time * 14) * 1.4;
    const tell = state.keep ? state.keep.tellSide : 1;
    lean = (tell - 1) * 0.16 * runT;
  } else if (kicking) {
    legSwing = Math.min(1, state.animT / 0.18) * 2.2;
    lean = -0.08;
  } else {
    legSwing = Math.sin(state.time * 3) * 0.25;
  }
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(x, y + 4, 34, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  drawFigure(ctx, x, y, 3.4, kickerColors, { legSwing, lean, armUp: kicking ? 0.8 : 0.15 });
}

export function drawBall(ctx, x, y, r) {
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(x, y + r * 0.9, r * 0.9, r * 0.28, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#17202a';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.34, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.5;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * r * 0.72, y + Math.sin(a) * r * 0.72, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function spawnConfetti(state) {
  const rng = state.rng;
  for (let i = 0; i < 90; i++) {
    state.confetti.push({
      x: rng.range(340, 940),
      y: rng.range(150, 260),
      vx: rng.range(-60, 60),
      vy: rng.range(40, 190),
      s: rng.range(4, 9),
      c: rng.pick(CROWD_COLORS),
      p: rng.range(0, Math.PI * 2),
    });
  }
}

export function drawConfetti(ctx, state, dt) {
  for (const p of state.confetti) {
    if (!state.frozen) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 60 * dt;
    }
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.p + state.time * 2);
    ctx.fillStyle = p.c;
    ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
    ctx.restore();
  }
  state.confetti = state.confetti.filter((p) => p.y < 820);
}
