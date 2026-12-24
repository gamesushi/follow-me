// 用自制片段拼出测试视频和谱面。运行：node scripts/build-own.mjs
// 现在只有第 1 段：开场 16 秒 + 示范卡 4 秒（占位）+ 1A / 1B / 1C 各 4 秒 = 32 秒。
// 音乐还没做，先用 120 BPM 的鼓点占位。视频里不带任何音效和特效：
// 音效和特效都由游戏在玩家做对时才演出。
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import ffmpeg from 'ffmpeg-static';

const V = 'assets/video';
const OUT = `${V}/ch1_own.mp4`;
const FONT = '/System/Library/Fonts/Supplemental/Arial Rounded Bold.ttf';
const run = (args) => execFileSync(ffmpeg, ['-v', 'error', '-y', ...args], { stdio: 'inherit' });

// 示范卡占位：暖白底 + 动作名，人形示范以后再做
const card = `${V}/_card_chop_placeholder.mp4`;
run(['-f', 'lavfi', '-i', 'color=c=0xF6F1E7:s=1920x1080:r=60:d=4',
  '-vf', `drawtext=fontfile='${FONT}':text='CHOP!':fontsize=180:fontcolor=0xFF5A5F:x=(w-text_w)/2:y=(h-text_h)/2-60,` +
    `drawtext=fontfile='${FONT}':text='watch the move':fontsize=48:fontcolor=0x888888:x=(w-text_w)/2:y=h/2+90`,
  '-c:v', 'libx264', '-crf', '16', '-pix_fmt', 'yuv420p', card]);

// 鼓点占位：每拍底鼓，2、4 拍加拍手
const music = `${V}/_beat_placeholder.wav`;
run(['-f', 'lavfi', '-i',
  "aevalsrc='0.8*sin(2*PI*(55+90*exp(-25*mod(t,0.5)))*mod(t,0.5))*exp(-9*mod(t,0.5))" +
  "+0.25*(random(0)*2-1)*exp(-40*mod(t-0.5,1))*gte(mod(t,1),0.5)':s=48000:d=32",
  music]);

const clips = [`${V}/intro_full_16s.mp4`, card, `${V}/1A_chop_cucumber.mp4`, `${V}/1B_pepper_steak.mp4`, `${V}/1C_whack_mole.mp4`];
const inputs = clips.flatMap((c) => ['-i', c]);
const norm = clips.map((_, i) => `[${i}:v]fps=60,scale=1920:1080,setsar=1,format=yuv420p,setpts=PTS-STARTPTS[v${i}]`);
const cat = clips.map((_, i) => `[v${i}]`).join('') + `concat=n=${clips.length}:v=1:a=0[v]`;
run([...inputs, '-i', music, '-filter_complex', [...norm, cat].join(';'),
  '-map', '[v]', '-map', `${clips.length}:a`, '-c:v', 'libx264', '-crf', '18', '-c:a', 'aac', '-shortest', OUT]);

// 谱面：动作点在每个镜头的 0.5 / 1.5 / 2.5 / 3.5 秒；fx 是命中特效在画面里的位置
const scenes = [
  { start: 20, desc: '切黄瓜', sfx: 'slice', fx: [[0.58, 0.47], [0.56, 0.47], [0.54, 0.47], [0.52, 0.47]] },
  { start: 24, desc: '牛排撒胡椒', sfx: 'pepper', fx: [[0.56, 0.47], [0.56, 0.47], [0.56, 0.47], [0.56, 0.47]] },
  // 打地鼠：从视频里锤头落点量出来的
  { start: 28, desc: '打地鼠', sfx: 'bonk', fx: [[0.30, 0.46], [0.58, 0.43], [0.39, 0.43], [0.59, 0.42]] },
];
const notes = scenes.flatMap((s) => s.fx.map(([x, y], k) => ({ t: s.start + 0.5 + k, action: 'chop', sfx: s.sfx, fx: { x, y } })));
const chart = {
  id: 'ch1-own',
  title: 'follow me 第 1 段（自制）',
  video: '/own/ch1_own.mp4',
  bpm: 120,
  offset: 0,
  segments: [
    { kind: 'intro', start: 0, end: 4, text: '' },
    { kind: 'intro', start: 4, end: 6, text: 'follow me' },
    { kind: 'intro', start: 6, end: 8, text: 'WATCH' },
    { kind: 'intro', start: 8, end: 10, text: 'MOVE' },
    { kind: 'intro', start: 10, end: 12, text: 'ON THE BEAT' },
    { kind: 'intro', start: 12, end: 14, text: 'COPY THE MOVES!' },
    { kind: 'count', start: 14, end: 16, text: '3 / 2 / 1 / GO!' },
  ],
  chapters: [{
    action: 'chop', name: 'CHOP!', zh: '劈下', cardStart: 16, playStart: 20, playEnd: 32,
    scenes: scenes.map(({ start, desc, sfx }) => ({ start, desc, sfx })),
  }],
  notes,
};
fs.writeFileSync('public/charts/ch1-own.json', JSON.stringify(chart, null, 1));
console.log(`video=${OUT} notes=${notes.length}`);
