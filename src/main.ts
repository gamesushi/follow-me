import { makeSet, moves, lengthOf, chapterAt, sceneAt } from './setlist';
import { Band, loadCoach } from './music';
import { Stage, titleArt } from './stage';
import { ACTIONS } from './actions';
import { FxLayer, fxFor } from './fx';
import { loadSfxSamples, playSfx, setSfxVolume, sfxLog, unlockSfx } from './sfx';
import { estimateOffset, Metronome } from './calibrate';
import { SongClock } from './clock';
import { MotionDetector } from './detector';
import { Judge, WINDOWS, type Judgement } from './judge';
import { drawSkeleton, PoseTracker, type PoseFrame } from './pose';
import type { ActionId, Chart, MotionEvent } from './types';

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
const show = $<HTMLCanvasElement>('show');
const stage = new Stage(show);
titleArt($<HTMLCanvasElement>('hero'));
const options = $('options');
$('settings').onclick = () => { options.hidden = !options.hidden; msg.textContent = ''; };
$('close').onclick = () => { options.hidden = true; msg.textContent = ''; };

const oldVideos: Record<string,string> = {
  'ch1-own': new URL('../assets/video/ch1_own.mp4',import.meta.url).href,
  'ch1-own-144': new URL('../assets/video/ch1_own-144.mp4',import.meta.url).href,
  'ch1-own-162': new URL('../assets/video/ch1_own-162.mp4',import.meta.url).href,
};
function chooseMode() {
  const id = chartSel.value;
  msg.textContent = '';
  startSel.hidden = id==='full' || id==='quick';
  startSel.replaceChildren();
  if (id==='practice') {
    for (const [action,name] of moves) startSel.add(new Option(name+' · '+ACTIONS[action].label,action));
  } else if (id in oldVideos || id==='doit-ref') {
    startSel.add(new Option('从头开始','0'));
    startSel.add(new Option('跳过开场','1'));
  }
  $('tempo').textContent = (id.split('-').at(-1)?.match(/^\d+$/)?.[0] ?? '120')+' BPM';
  localStorage.setItem('fm.mode',id);
}
declare const __LOCAL_REFERENCE__: boolean;
function init() {
  const saved = localStorage.getItem('fm.mode');
  const legacy = $('legacy');
  for (const id in oldVideos) legacy.append(new Option('旧版 · '+(id.split('-')[2]??120)+' BPM',id));
  if (__LOCAL_REFERENCE__) legacy.append(new Option('参考片（本地）','doit-ref'));
  chartSel.onchange = chooseMode;
  if (saved && [...chartSel.options].some(o=>o.value === saved)) chartSel.value = saved;
  chooseMode();
}

function releaseCamera() {
  tracker?.stop();
  tracker = null;
  cam.hidden = true;
  $('tracking').hidden = true;
  lastLandmarks = null;
}

// ---------- 摄像头 ----------
async function ensureCamera(): Promise<boolean> {
  if (tracker) return true;
  msg.textContent = '正在打开摄像头和加载识别模型…';
  const t = new PoseTracker(onPoseFrame);
  try {
    await t.start();
  } catch (err) {
    t.stop();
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
  $('tracking').hidden = !!f.landmarks && [11,12,15,16].every(i => (f.landmarks![i].visibility ?? 1) > .5);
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
  setButtons(false);
  if (!(await ensureCamera())) { setButtons(true); return; }
  msg.textContent = '先听 4 声低音准备，之后跟着高音拍手 8 下。';
  const m = new Metronome();
  calibrationSink = [];
  await m.play(8);
  const off = estimateOffset(m.clicks, calibrationSink);
  m.close();
  releaseCamera();
  calibrationSink = null;
  if (off === null) {
    msg.textContent = '没识别到足够的拍手，请站远一点让双手入镜，再试一次。';
  } else {
    offsetMs = Math.max(-300, Math.min(500,Math.round(off / 10) * 10));
    offsetInput.value = String(offsetMs);
    offsetInput.dispatchEvent(new Event('input'));
    msg.textContent = `校准完成：延迟约 ${Math.round(off)} ms，已自动填入。`;
  }
  setButtons(true);
};

function setButtons(on: boolean) {
  startSel.disabled = chartSel.disabled = !on;
  for (const id of ['settings','close','btn-cam', 'btn-key', 'btn-cal']) $<HTMLButtonElement>(id).disabled = !on;
}

// ---------- 游戏 ----------
interface Game {
  judge: Judge;
  clock: SongClock | Band;
  noteEls: HTMLDivElement[];
  keyboard: boolean;
  deltas: number[];
  running: boolean;
}
let game: Game | null = null;

$('btn-cam').onclick = () => startGame(false);
$('btn-key').onclick = () => startGame(true);
$('btn-again').onclick = () => { result.hidden = true; menu.hidden = false; };
$('exit').onclick = () => endGame();

async function startGame(keyboard: boolean) {
  setButtons(false);
  msg.textContent = '准备中…';
  const ctx = unlockSfx();
  applySfxVol();
  const id = chartSel.value;
  const live = !(id in oldVideos || id === 'doit-ref');
  let startAt = 0;
  try {
    if (live) {
      chart = makeSet(id==='practice' ? startSel.value as ActionId : id as 'full'|'quick');
      stage.prepare(chart);
      await loadCoach(ctx);
    } else {
      chart = await (await fetch('/charts/'+id+'.json')).json();
      song.src = oldVideos[id] ?? chart.video;
      if (startSel.value==='1') startAt = chart.chapters[0].cardStart;
    }
    await loadSfxSamples();
    if (!keyboard && !(await ensureCamera())) return;
    await ctx.resume();
  } catch(err) {
    releaseCamera();
    msg.textContent = '加载失败，请重试。'+(err as Error).message;
    return;
  } finally {
    setButtons(true);
  }
  msg.textContent = '';
  gradeEl.textContent = '';
  sfxLog.length = fxLog.length = 0;
  song.hidden = live;
  show.hidden = !live;
  $('stage').classList.toggle('legacy',!live);
  const notes = chart.notes.filter((n) => n.t > startAt + 0.5);
  const judge = new Judge(notes);
  notesEl.innerHTML = '';
  const noteEls = notes.map((n) => {
    const d = document.createElement('div');
    d.className = 'note';
    d.textContent = n.hand ? (n.hand==='L'?'左':'右') : ACTIONS[n.action].label.slice(0, 2);
    d.style.display = 'none';
    notesEl.appendChild(d);
    return d;
  });
  detector = new MotionDetector();
  const g: Game = {
    judge, clock: live ? new Band(ctx,chart,+musicInput.value/100,+sfxInput.value/100) : new SongClock(song), noteEls, keyboard, deltas: [], running: true,
  };

  game = g;
  onEvent = (e) => {
    if (!g.running || g.keyboard) return;
    applyHit(g, g.clock.at(e.t - offsetMs), e);
  };
  menu.hidden = true;
  hud.hidden = false;
  if (g.clock instanceof Band) g.clock.start();
  else {
    song.currentTime = startAt;
    song.play().catch((err) => { if (game===g) { endGame(); $('summary').textContent = '播放失败 '+err.message; } });
  }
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
    const live = g.clock instanceof Band;
    if (g.clock instanceof Band) g.clock.respond(n, j.grade==='perfect',g.judge.combo);
    const spot = live ? stage.hit(n,g.clock.now()) : n.fx;
    fx.play(fxFor(n.sfx), spot?.x ?? .5, spot?.y ?? .5, j.grade==='perfect',live);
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
  const live = g.clock instanceof Band;
  if (live) stage.draw(chart,t,g.keyboard);
  $('progress').style.width = Math.max(0,Math.min(100,100*t/(live ? lengthOf(chart) : song.duration || 1)))+'%';
  $('hitline').style.transform = 'scale('+(1+.1*Math.exp(-10*(t%0.5)))+')';
  // 识别有延迟，晚 0.25 秒再判 Miss，给迟到的事件留时间
  for (const j of g.judge.sweep(t - (g.keyboard ? 0 : .25+Math.max(0,offsetMs/1000)))) showJudgement(g, j);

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
  const c = chapterAt(chart,t);
  const scene = c && (live ? sceneAt(c,t) : [...c.scenes].reverse().find(s=>t>=s.start));
  $('verb-ja').textContent = live ? (scene ? c!.name+'!' : '') : c?.name ?? segmentText(t);
  $('verb-en').textContent = live ? scene?.desc ?? '' : c?.zh ?? '';
  $('verb-hint').textContent = live ? (c ? [
    (chart.chapters.indexOf(c)+1)+' / '+chart.chapters.length,
    !scene ? '看示范' : g.keyboard ? '空格跟拍' : c.zh,
    c.action==='tap' ? '每拍一下' : '两拍一下'
  ].join('　·　') : '') : c ? ACTIONS[c.action].label : '';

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
  if (live ? t >= lengthOf(chart) : song.ended || (last && t > last.t + 1.5)) { endGame(); return; }
  requestAnimationFrame(frame);
}

function endGame() {
  const g = game;
  if (!g) return;
  g.running = false;
  g.clock.stop();
  song.pause();
  stage.stop();
  song.hidden = show.hidden = debug.hidden = true;
  releaseCamera();
  $('summary').textContent = g.judge.judged === g.judge.total ? '本局成绩' : '提前结束 · 本局成绩';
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
  if (ev.key === 'Escape') { if (game) endGame(); else if (!$<HTMLButtonElement>('close').disabled) options.hidden = true; return; }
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
