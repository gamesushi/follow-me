/**
 * 回放检验：把参考视频本身当"摄像头"，识别视频里那位示范者的动作，
 * 再用同一份谱面打分。用来检查谱面时间和动作判定是否对得上。
 * 打开 /replay.html 使用。
 */
import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import { ACTIONS } from './actions';
import { MotionDetector, type Landmark } from './detector';
import { Judge } from './judge';
import type { Chart, MotionEvent } from './types';

const out = document.getElementById('out')!;
const video = document.getElementById('v') as HTMLVideoElement;
const canvas = document.getElementById('c') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;

type Meta = { mediaTime: number };
type RVFC = HTMLVideoElement & { requestVideoFrameCallback: (cb: (n: number, m: Meta) => void) => number };

async function main() {
  const q = new URLSearchParams(location.search);
  const model = q.get('model') ?? 'pose_landmarker_lite';
  const rate = Number(q.get('rate') ?? 1);
  const chart: Chart = await (await fetch('/charts/doit-ref.json')).json();
  const fileset = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
  const lmk = await PoseLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: `/models/${model}.task`, delegate: (q.get('delegate') as 'GPU' | 'CPU') ?? 'GPU' },
    runningMode: 'VIDEO', numPoses: 1,
  });
  const judge = new Judge(chart.notes);
  const det = new MotionDetector();
  const events: (MotionEvent & { song: number })[] = [];
  let frames = 0, seen = 0, inferSum = 0, lastTs = 0;

  video.src = chart.video;
  video.muted = true;
  video.playbackRate = rate;
  await video.play();

  const step = (_n: number, m: Meta) => {
    const ts = Math.max(lastTs + 1, Math.round(m.mediaTime * 1000));
    lastTs = ts;
    const t0 = performance.now();
    const r = lmk.detectForVideo(video, ts);
    inferSum += performance.now() - t0;
    frames++;
    const lm = (r.landmarks[0] as Landmark[] | undefined) ?? null;
    if (lm) seen++;
    for (const e of det.push(m.mediaTime * 1000, lm)) {
      events.push({ ...e, song: e.t / 1000 });
      judge.hit(e.t / 1000, e);
    }
    judge.sweep(m.mediaTime - 0.3);
    if (frames % 15 === 0) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      if (lm) {
        ctx.fillStyle = '#ff0';
        for (const p of lm) ctx.fillRect(p.x * canvas.width - 2, p.y * canvas.height - 2, 4, 4);
      }
      out.textContent = `t=${m.mediaTime.toFixed(1)}s frames=${frames} 有人=${seen}`;
    }
    if (!video.ended) (video as RVFC).requestVideoFrameCallback(step);
  };
  (video as RVFC).requestVideoFrameCallback(step);

  await new Promise<void>((res) => video.addEventListener('ended', () => res(), { once: true }));
  judge.sweep(1e9);

  const perChapter = chart.chapters.map((c) => {
    const idx = chart.notes.map((n, i) => [n, i] as const).filter(([n]) => n.t >= c.playStart && n.t < c.playEnd);
    const res = idx.map(([, i]) => judge.results[i]!);
    const hits = res.filter((r) => r.grade !== 'miss');
    const ds = hits.map((r) => r.delta * 1000).sort((a, b) => a - b);
    const evs = events.filter((e) => e.song >= c.playStart && e.song < c.playEnd);
    const kinds: Record<string, number> = {};
    for (const e of evs) { const k = `${e.hand}${e.axis}${e.dir > 0 ? '+' : '-'}`; kinds[k] = (kinds[k] ?? 0) + 1; }
    return {
      action: c.action, label: ACTIONS[c.action].label, notes: res.length,
      perfect: res.filter((r) => r.grade === 'perfect').length,
      good: res.filter((r) => r.grade === 'good').length,
      medianMs: ds.length ? Math.round(ds[ds.length >> 1]) : null,
      events: evs.length, kinds,
    };
  });
  const summary = {
    model, frames, framesWithPerson: seen, avgInferMs: +(inferSum / frames).toFixed(1),
    score: judge.score, counts: judge.counts, rank: judge.rank(), perChapter,
    events: events.map((e) => ({ t: +e.song.toFixed(3), hand: e.hand, axis: e.axis, dir: e.dir, travel: +e.travel.toFixed(2), y: +e.pos.y.toFixed(2), hd: Number.isFinite(e.handsDist) ? +e.handsDist.toFixed(2) : null })),
  };
  (window as unknown as { __replay: unknown }).__replay = summary;
  out.textContent = JSON.stringify(summary, null, 1);
}

main().catch((e) => { out.textContent = 'ERROR ' + e; (window as unknown as { __replay: unknown }).__replay = { error: String(e) }; });
