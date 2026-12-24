import { ACTIONS } from './actions';
import { FxLayer, fxFor } from './fx';
import { loadSfxSamples, playSfx, setSfxVolume, sfxLog, unlockSfx } from './sfx';
import { estimateOffset, Metronome } from './calibrate';
import { SongClock } from './clock';
import { MotionDetector } from './detector';
import { Judge, WINDOWS, type Judgement } from './judge';
import { drawSkeleton, PoseTracker, type PoseFrame } from './pose';
import type { Chapter, Chart, MotionEvent } from './types';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const song = $<HTMLVideoElement>('song');
const cam = $<HTMLCanvasElement>('cam');
const camCtx = cam.getContext('2d')!;
const hud = $('hud'), menu = $('menu'), result = $('result'), debug = $('debug');
const notesEl = $('notes'), gradeEl = $('grade');
const msg = $('msg');
const offsetInput = $<HTMLInputElement>('offset');
const startSel = $<HTMLSelectElement>('start-at');
const sfxInput = $<HTMLInputElement>('sfx');
sfxInput.value = localStorage.getItem('fm.sfx') ?? '70';
const applySfxVol = () => {
  $('sfx-val').textContent = sfxInput.value;
  localStorage.setItem('fm.sfx', sfxInput.value);
  setSfxVolume(Number(sfxInput.value) / 100);
};
sfxInput.oninput = applySfxVol;

const musicInput = $<HTMLInputElement>('music');
musicInput.value = localStorage.getItem('fm.music') ?? '100';
const applyMusicVol = () => {
  $('music-val').textContent = musicInput.value;
  localStorage.setItem('fm.music', musicInput.value);
  song.volume = Number(musicInput.value) / 100;
};
musicInput.oninput = applyMusicVol;
applyMusicVol();

const LOOKAHEAD = 2.0; // 提前几秒让音符出现
const HIT_X = 0.18; // 判定圈在屏幕宽度的位置

let chart: Chart;
/** 演出过的特效（测试用） */
const fxLog: string[] = [];
let tracker: PoseTracker | null = null;
let detector = new MotionDetector();
let lastLandmarks: PoseFrame['landmarks'] = null;
let poseStats = { frames: 0, inferMs: 0, fps: 0, lastCount: 0, lastT: performance.now() };

/** 校准时收集拍手事件；为 null 时事件进游戏 */
let calibrationSink: number[] | null = null;
let onEvent: ((e: MotionEvent) => void) | null = null;

let offsetMs = Number(localStorage.getItem('fm.offset') ?? 0);
offsetInput.value = String(offsetMs);
$('offset-val').textContent = String(offsetMs);
offsetInput.oninput = () => {
  offsetMs = Number(offsetInput.value);
  $('offset-val').textContent = String(offsetMs);
  localStorage.setItem('fm.offset', String(offsetMs));
};

const fx = new FxLayer($<HTMLCanvasElement>('fx'), song);
const chartSel = $<HTMLSelectElement>('chart-sel');
chartSel.value = localStorage.getItem('fm.chart') ?? 'ch1-own';
chartSel.onchange = () => { localStorage.setItem('fm.chart', chartSel.value); void loadChart(chartSel.value); };

async function loadChart(id: string) {
  chart = await (await fetch(`/charts/${id}.json`)).json();
  song.src = chart.video;
  startSel.innerHTML = `<option value="0">从头（含开场）</option>` +
    chart.chapters.map((c, i) => `<option value="${Math.max(0, c.cardStart - 1)}">${i + 1}. ${c.name}（${c.zh}）</option>`).join('');
}

async function init() {
  song.addEventListener('error', () => { msg.textContent = `视频加载失败：${chart?.video ?? ''}`; });
  // 自制视频的各个速度版本
  try {
    const own: { id: string; label: string }[] = await (await fetch('/charts/own-list.json')).json();
    chartSel.innerHTML = own.map((o) => `<option value="${o.id}">自制第 1 段 · ${o.label}</option>`).join('') +
      `<option value="doit-ref">DO IT 参考（仅本地）</option>`;
  } catch { /* 保留 HTML 里的默认选项 */ }
  const saved = localStorage.getItem('fm.chart');
  if (saved && [...chartSel.options].some((o) => o.value === saved)) chartSel.value = saved;
  await loadChart(chartSel.value);
}

// ---------- 摄像头 ----------
async function ensureCamera(): Promise<boolean> {
  if (tracker) return true;
  msg.textContent = '正在打开摄像头和加载识别模型…';
  const t = new PoseTracker(onPoseFrame);
  try {
    await t.start();
  } catch (err) {
    msg.textContent = `摄像头打开失败：${(err as Error).message}`;
    return false;
  }
  tracker = t;
  cam.hidden = false;
  msg.textContent = '';
  return true;
}

function onPoseFrame(f: PoseFrame) {
  lastLandmarks = f.landmarks;
  poseStats.frames++;
  poseStats.inferMs = poseStats.inferMs * 0.9 + f.inferMs * 0.1;
  for (const e of detector.push(f.t, f.landmarks)) {
    if (calibrationSink && e.axis === 'd' && e.dir === -1) calibrationSink.push(e.t);
    else onEvent?.(e);
  }
}

function drawCam() {
  if (tracker) drawSkeleton(camCtx, tracker.video, lastLandmarks);
  const now = performance.now();
  if (now - poseStats.lastT > 1000) {
    poseStats.fps = ((poseStats.frames - poseStats.lastCount) * 1000) / (now - poseStats.lastT);
    poseStats.lastCount = poseStats.frames;
    poseStats.lastT = now;
  }
  requestAnimationFrame(drawCam);
}
requestAnimationFrame(drawCam);

// ---------- 校准 ----------
$('btn-cal').onclick = async () => {
  if (!(await ensureCamera())) return;
  setButtons(false);
  msg.textContent = '先听 4 声低音准备，之后跟着高音拍手 8 下。';
  const m = new Metronome();
  calibrationSink = [];
  await m.play(8);
  const off = estimateOffset(m.clicks, calibrationSink);
  m.close();
  calibrationSink = null;
  if (off === null) {
    msg.textContent = '没识别到足够的拍手，请站远一点让双手入镜，再试一次。';
  } else {
    offsetMs = Math.round(off / 10) * 10;
    offsetInput.value = String(offsetMs);
    offsetInput.dispatchEvent(new Event('input'));
    msg.textContent = `校准完成：延迟约 ${Math.round(off)} ms，已自动填入。`;
  }
  setButtons(true);
};

function setButtons(on: boolean) {
  for (const id of ['btn-cam', 'btn-key', 'btn-cal']) $<HTMLButtonElement>(id).disabled = !on;
}

// ---------- 游戏 ----------
interface Game {
  judge: Judge;
  clock: SongClock;
  noteEls: HTMLDivElement[];
  keyboard: boolean;
  deltas: number[];
  running: boolean;
}
let game: Game | null = null;

$('btn-cam').onclick = async () => { if (await ensureCamera()) startGame(false); };
$('btn-key').onclick = () => startGame(true);
$('btn-again').onclick = () => { result.hidden = true; menu.hidden = false; };

function startGame(keyboard: boolean) {
  const startAt = Number(startSel.value);
  const notes = chart.notes.filter((n) => n.t > startAt + 0.5);
  const judge = new Judge(notes);
  notesEl.innerHTML = '';
  const noteEls = notes.map((n) => {
    const d = document.createElement('div');
    d.className = 'note';
    d.textContent = ACTIONS[n.action].label.slice(0, 2);
    d.style.display = 'none';
    notesEl.appendChild(d);
    return d;
  });
  detector = new MotionDetector();
  const g: Game = {
    judge, clock: new SongClock(song), noteEls, keyboard, deltas: [], running: true,
  };
  unlockSfx();
  void loadSfxSamples();
  applySfxVol();
  game = g;
  onEvent = (e) => {
    if (!g.running || g.keyboard) return;
    applyHit(g, g.clock.at(e.t - offsetMs), e);
  };
  menu.hidden = true;
  hud.hidden = false;
  song.currentTime = startAt;
  song.play().catch((err) => { msg.textContent = `播放失败：${err.message}`; endGame(); });
  requestAnimationFrame(frame);
}

function applyHit(g: Game, songT: number, e: MotionEvent) {
  const j = g.judge.hit(songT, e);
  if (j) {
    showJudgement(g, j);
    // 只有做对了才响：视频、音乐、喊拍一直放，音效跟着玩家
    const n = g.judge.notes[j.index];
    playSfx(n.sfx);
    // 特效也只在做对时演出，视频里本身没有特效
    fx.play(fxFor(n.sfx), n.fx?.x ?? 0.5, n.fx?.y ?? 0.5, j.grade === 'perfect');
    fxLog.push(fxFor(n.sfx));
  }
  lastEventInfo = `${e.hand} ${e.axis}${e.dir > 0 ? '+' : '-'} 移动${e.travel.toFixed(2)} → ${j ? `${j.grade} ${(j.delta * 1000).toFixed(0)}ms` : '没对上'}`;
}
let lastEventInfo = '';

function showJudgement(g: Game, j: Judgement) {
  const el = g.noteEls[j.index];
  el.classList.add(j.grade === 'miss' ? 'miss' : 'hit');
  if (j.grade !== 'miss') g.deltas.push(j.delta * 1000);
  gradeEl.textContent = j.grade === 'perfect' ? 'Perfect' : j.grade === 'good' ? 'Good' : 'Miss';
  gradeEl.className = '';
  void gradeEl.offsetWidth;
  gradeEl.className = `${j.grade} pop`;
}

function currentChapter(t: number): Chapter | null {
  for (const c of chart.chapters) if (t >= c.cardStart && t < c.playEnd) return c;
  return null;
}

/** 开场、过场时显示的字，用 " / " 分开的几句按时间轮换 */
function segmentText(t: number): string {
  const s = chart.segments.find((x) => t >= x.start && t < x.end);
  if (!s || s.kind === 'outro') return '';
  const parts = s.text.split(' / ');
  // 倒数平均分在整段里（变速版本也对）；开场 1 秒一句，过场 2 秒一句
  const step = s.kind === 'count' ? (s.end - s.start) / parts.length : s.kind === 'intro' ? 1 : 2;
  return parts[Math.min(parts.length - 1, Math.floor((t - s.start) / step))] ?? '';
}

function frame() {
  const g = game;
  if (!g || !g.running) return;
  const t = g.clock.now();
  // 识别有延迟，晚 0.25 秒再判 Miss，给迟到的事件留时间
  for (const j of g.judge.sweep(t - 0.25)) showJudgement(g, j);

  // 音符位置
  const w = window.innerWidth;
  const pxPerSec = (w * (1 - HIT_X)) / LOOKAHEAD;
  g.judge.notes.forEach((n, i) => {
    const el = g.noteEls[i];
    const dt = n.t - t;
    if (dt > LOOKAHEAD || dt < -0.6) { el.style.display = 'none'; return; }
    el.style.display = 'flex';
    el.style.left = `${HIT_X * w + dt * pxPerSec}px`;
  });

  // 动作提示
  const c = currentChapter(t);
  $('verb-ja').textContent = c?.name ?? segmentText(t);
  $('verb-en').textContent = c?.zh ?? '';
  const scene = c ? [...c.scenes].reverse().find((s) => t >= s.start) : undefined;
  $('verb-hint').textContent = !c ? '' : t < c.playStart ? `看示范：${ACTIONS[c.action].label}` : `${scene?.desc ?? ''}：跟着拍子${ACTIONS[c.action].label}！`;

  $('score').textContent = String(g.judge.score);
  $('combo').textContent = g.judge.combo >= 3 ? `${g.judge.combo} 连击` : '';

  if (!debug.hidden) {
    const med = median(g.deltas);
    debug.textContent = [
      `歌曲时间 ${t.toFixed(2)}s  ${g.keyboard ? '键盘' : '摄像头'}`,
      `识别 ${poseStats.fps.toFixed(0)} fps，每帧 ${poseStats.inferMs.toFixed(1)} ms`,
      `延迟补偿 ${offsetMs} ms`,
      `偏差中位数 ${isNaN(med) ? '-' : med.toFixed(0)} ms（正数=做晚了） 样本 ${g.deltas.length}`,
      `最近一下：${lastEventInfo}`,
      `P/G/M ${g.judge.counts.perfect}/${g.judge.counts.good}/${g.judge.counts.miss}  判定窗 ±${WINDOWS.perfect * 1000}/±${WINDOWS.good * 1000}ms`,
    ].join('\n');
  }

  const last = g.judge.notes.at(-1);
  if (song.ended || (last && t > last.t + 1.5)) { endGame(); return; }
  requestAnimationFrame(frame);
}

function endGame() {
  const g = game;
  if (!g) return;
  g.running = false;
  g.clock.stop();
  song.pause();
  hud.hidden = true;
  onEvent = null;
  const j = g.judge;
  $('rank').textContent = j.rank();
  const med = median(g.deltas);
  $('stats').innerHTML = [
    ['分数', `${j.score} / ${j.total * 100}`],
    ['Perfect', j.counts.perfect], ['Good', j.counts.good], ['Miss', j.counts.miss],
    ['最大连击', j.maxCombo],
    ['偏差中位数（正数=做晚了）', isNaN(med) ? '-' : `${med.toFixed(0)} ms`],
  ].map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('');
  result.hidden = false;
  game = null;
}

function median(a: number[]): number {
  if (!a.length) return NaN;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// ---------- 键盘 ----------
window.addEventListener('keydown', (ev) => {
  if (ev.key === 'd' || ev.key === 'D') { debug.hidden = !debug.hidden; return; }
  if (ev.key === 'Escape' && game) { endGame(); return; }
  if ((ev.code === 'Space' || ev.key === 'j' || ev.key === 'f') && game?.keyboard && !ev.repeat) {
    ev.preventDefault();
    const e: MotionEvent = { t: ev.timeStamp, hand: 'R', axis: 'y', dir: 1, travel: 1, pos: { x: 0, y: 0 }, handsDist: Infinity, synthetic: true };
    applyHit(game, game.clock.at(ev.timeStamp), e);
  }
});

// 测试用：暴露少量状态
(window as unknown as { __fm: unknown }).__fm = {
  get game() { return game; },
  get chart() { return chart; },
  sfxLog,
  fxLog,
  get fxActive() { return fx.active; },
};

init();
