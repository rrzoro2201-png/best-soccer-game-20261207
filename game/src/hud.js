// HUD: DOM overlay updated from game state. Text stays sharp in screenshots
// while the 3D scene renders at retro resolution underneath.
import { ROUNDS } from './game.js';

const el = (id) => document.getElementById(id);
const els = {
  roundName: el('roundName'), matchup: el('matchup'), kickInfo: el('kickInfo'),
  scoreLine: el('scoreLine'), dotsYou: el('dotsYou'), dotsCpu: el('dotsCpu'),
  logLines: el('logLines'), prompt: el('prompt'),
  powerWrap: el('powerWrap'), powerFill: el('powerFill'), powerNum: el('powerNum'),
  numLines: el('numLines'), banner: el('banner'), bannerMain: el('bannerMain'), bannerSub: el('bannerSub'),
  titlePanel: el('titlePanel'), tell: el('tell'), bracket: el('bracket'),
  pills: [el('pill0'), el('pill1'), el('pill2'), el('pill3')],
};

function dotsHtml(kicks) {
  let html = '';
  const total = Math.max(5, kicks.length);
  for (let i = 0; i < total; i++) {
    const sd = i >= 5 ? ' sd' : '';
    if (i < kicks.length) html += `<span class="dot ${kicks[i] ? 'goal' : 'miss'}${sd}"></span>`;
    else html += `<span class="dot${sd}"></span>`;
  }
  return html;
}

export function updateHud(st) {
  const cfg = ROUNDS[st.round];
  els.roundName.textContent = st.phase === 'champion' ? 'CHAMPION' : cfg.name;
  els.matchup.textContent = `YOU vs ${cfg.team}`;
  const yourTurn = st.kicksYou.length === st.kicksCpu.length;
  els.kickInfo.textContent = st.suddenDeath
    ? 'SUDDEN DEATH'
    : `KICK ${Math.min(5, (yourTurn ? st.kicksYou.length : st.kicksCpu.length) + 1)} OF 5`;
  els.scoreLine.textContent = `YOU ${st.scoreYou} — ${st.scoreCpu} CPU`;
  els.dotsYou.innerHTML = dotsHtml(st.kicksYou);
  els.dotsCpu.innerHTML = dotsHtml(st.kicksCpu);
  els.pills.forEach((p, i) => {
    p.className = 'pill' + (st.phase === 'champion' || i < st.round ? ' done' : i === st.round ? ' now' : '');
  });
  els.logLines.innerHTML = st.log.map((l, i) => `<div class="${i ? 'old' : ''}">${l}</div>`).join('');
  els.prompt.textContent = st.prompt || '';
  const showPower = st.phase === 'power';
  els.powerWrap.style.display = showPower ? 'block' : 'none';
  els.powerNum.style.display = showPower ? 'block' : 'none';
  if (showPower) {
    els.powerFill.style.width = `${st.power.value}%`;
    els.powerNum.textContent = `POWER ${Math.round(st.power.value)}${st.power.value > 88 ? ' — DANGER!' : ''}`;
  }
  els.numLines.innerHTML = `Goals ${st.stats.goals}<br>Saves ${st.stats.saves}<br>Streak ${st.stats.streak} <span style="color:#9fd0ff;font-size:16px">(best ${st.stats.bestStreak})</span>`;
  if (st.banner && (st.phase === 'result' || st.phase === 'matchEnd')) {
    els.banner.style.display = 'block';
    els.banner.className = 'hud' + (st.banner.bad ? ' bad' : '');
    els.bannerMain.textContent = st.banner.main;
    els.bannerSub.textContent = st.banner.sub;
  } else if (st.phase === 'champion') {
    els.banner.style.display = 'block';
    els.banner.className = 'hud';
    els.bannerMain.textContent = '★ CHAMPION ★';
    els.bannerSub.textContent = 'You win the shootout. The crown is yours!';
  } else {
    els.banner.style.display = 'none';
  }
  els.titlePanel.style.display = st.phase === 'title' ? 'block' : 'none';
  els.bracket.style.display = st.phase === 'title' ? 'none' : 'flex';
  els.tell.style.display = st.tell ? 'block' : 'none';
  els.tell.textContent = st.tell || '';
}
