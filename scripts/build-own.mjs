// 用自制片段拼出测试视频和谱面。运行：node scripts/build-own.mjs
// 现在只有第 1 段：开场 16 秒 + 示范卡 4 秒（占位）+ 1A / 1B / 1C 各 4 秒 = 32 秒（1 倍速时）。
// 同时出几种速度的版本，方便比较节奏：画面整体加快，音乐 BPM 跟着变，动作点跟着缩放。
// 音乐还没做，先用鼓点占位。视频里不带任何音效和特效：音效和特效都由游戏在玩家做对时才演出。
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import ffmpeg from 'ffmpeg-static';
import { writeBeatTrack } from './beat-track.mjs';

const V = 'assets/video';
const FONT = '/System/Library/Fonts/Supplemental/Arial Rounded Bold.ttf';
const run = (args) => execFileSync(ffmpeg, ['-v', 'error', '-y', ...args], { stdio: 'inherit' });

/** 速度版本：[倍数, 谱面 id 后缀, 菜单名] */
const SPEEDS = [
  [1.0, '', '120 BPM（1 秒 1 下）'],
  [1.2, '-144', '144 BPM（0.83 秒 1 下）'],
  [1.35, '-162', '162 BPM（0.74 秒 1 下）'],
];

// 示范卡占位：暖白底 + 动作名，人形示范以后再做
const card = `${V}/_card_chop_placeholder.mp4`;
run(['-f', 'lavfi', '-i', 'color=c=0xF6F1E7:s=1920x1080:r=60:d=4',
  '-vf', `drawtext=fontfile='${FONT}':text='CHOP!':fontsize=180:fontcolor=0xFF5A5F:x=(w-text_w)/2:y=(h-text_h)/2-60,` +
    `drawtext=fontfile='${FONT}':text='watch the move':fontsize=48:fontcolor=0x888888:x=(w-text_w)/2:y=h/2+90`,
  '-c:v', 'libx264', '-crf', '16', '-pix_fmt', 'yuv420p', card]);

const clips = [`${V}/intro_full_16s.mp4`, card, `${V}/1A_chop_cucumber.mp4`, `${V}/1B_pepper_steak.mp4`, `${V}/1C_whack_mole.mp4`];

// 谱面（1 倍速时的时间）：动作点在每个镜头的 0.5 / 1.5 / 2.5 / 3.5 秒；fx 是命中特效在画面里的位置
const scenes = [
  { start: 20, desc: '切黄瓜', sfx: 'slice', fx: [[0.58, 0.47], [0.56, 0.47], [0.54, 0.47], [0.52, 0.47]] },
  { start: 24, desc: '牛排撒胡椒', sfx: 'pepper', fx: [[0.56, 0.47], [0.56, 0.47], [0.56, 0.47], [0.56, 0.47]] },
  // 打地鼠：从视频里锤头落点量出来的
  { start: 28, desc: '打地鼠', sfx: 'bonk', fx: [[0.49, 0.48], [0.66, 0.47], [0.45, 0.62], [0.39, 0.58]] },
];
const segments = [
  { kind: 'intro', start: 0, end: 4, text: '' },
  { kind: 'intro', start: 4, end: 6, text: 'follow me' },
  { kind: 'intro', start: 6, end: 8, text: 'WATCH' },
  { kind: 'intro', start: 8, end: 10, text: 'MOVE' },
  { kind: 'intro', start: 10, end: 12, text: 'ON THE BEAT' },
  { kind: 'intro', start: 12, end: 14, text: 'COPY THE MOVES!' },
  { kind: 'count', start: 14, end: 16, text: '3 / 2 / 1 / GO!' },
];

const CLIP_DUR = [16, 4, 4, 4, 4];

// 1 倍速时画面上"有动作"的时刻（重音）和"抬手"的时刻（轻音）
const range = (a, b, step) => { const o = []; for (let t = a; t <= b + 1e-9; t += step) o.push(+t.toFixed(3)); return o; };
const STRONG = [
  ...range(0.5, 6.0, 0.5),    // 开场：圆点每拍落地、脚印每拍发光
  ...range(6.5, 13.5, 0.5),   // 讲解：眼睛看、手劈、彩纸、一起跳，都是每拍一下
  ...range(14, 15.5, 0.5),    // 3 / 2 / 1 / GO!
  ...range(16.5, 19.5, 1),    // 示范卡：每秒劈一下（以后的人形示范也按这个）
  ...range(20.5, 31.5, 1),    // 三个镜头：刀、胡椒、锤子落下
];
const SOFT = [...range(16, 19, 1), ...range(20, 31, 1)];

const r3 = (x) => +x.toFixed(3);
const list = [];
for (const [speed, suffix, label] of SPEEDS) {
  const bpm = Math.round(120 * speed);
  const beat = 60 / bpm;
  const dur = 32 / speed;
  const out = `${V}/ch1_own${suffix}.mp4`;

  // 鼓点占位：重音（底鼓 + 拍手）只放在画面上有动作的时刻，抬手的时刻放轻踩镲
  const music = `${V}/_beat_placeholder${suffix}.wav`;
  writeBeatTrack(music, dur, STRONG.map((t) => t / speed), SOFT.map((t) => t / speed));
  void beat;

  const inputs = clips.flatMap((c) => ['-i', c]);
  // 每段剪成整数秒，避免多出的一两帧让后面的镜头越来越晚
  const norm = clips.map((_, i) => `[${i}:v]fps=60,trim=duration=${CLIP_DUR[i]},setpts=PTS-STARTPTS,scale=1920:1080,setsar=1,format=yuv420p[v${i}]`);
  const cat = clips.map((_, i) => `[v${i}]`).join('') + `concat=n=${clips.length}:v=1:a=0,setpts=PTS/${speed},fps=60[v]`;
  run([...inputs, '-i', music, '-filter_complex', [...norm, cat].join(';'),
    '-map', '[v]', '-map', `${clips.length}:a`, '-c:v', 'libx264', '-crf', '18', '-c:a', 'aac', '-shortest', out]);

  const s = (t) => r3(t / speed);
  const chart = {
    id: `ch1-own${suffix}`,
    title: `follow me 第 1 段（自制，${label}）`,
    video: `/own/ch1_own${suffix}.mp4`,
    bpm,
    offset: 0,
    segments: segments.map((g) => ({ ...g, start: s(g.start), end: s(g.end) })),
    chapters: [{
      action: 'chop', name: 'CHOP!', zh: '劈下', cardStart: s(16), playStart: s(20), playEnd: s(32),
      scenes: scenes.map(({ start, desc, sfx }) => ({ start: s(start), desc, sfx })),
    }],
    notes: scenes.flatMap((sc) => sc.fx.map(([x, y], k) => ({ t: s(sc.start + 0.5 + k), action: 'chop', sfx: sc.sfx, fx: { x, y } }))),
  };
  fs.writeFileSync(`public/charts/${chart.id}.json`, JSON.stringify(chart, null, 1));
  list.push({ id: chart.id, label });
  console.log(`${out}  ${bpm} BPM  ${dur.toFixed(1)}s  notes=${chart.notes.length}`);
}
fs.writeFileSync('public/charts/own-list.json', JSON.stringify(list, null, 1));
