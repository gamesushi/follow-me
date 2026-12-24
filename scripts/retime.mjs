// 分段变速，把生成视频里的关键帧对到节拍上。
// 用法：node scripts/retime.mjs <输入> <输出> "src1:dst1,src2:dst2,..." [--audio <声音输出.wav>]
// 每对 src:dst 表示原视频 src 秒的画面要出现在新视频 dst 秒。
// 第一对的 src 可以不是 0（= 剪掉前面的部分），最后一对是结尾。
// 两个点的 dst 相同 = 剪掉这一段（比如多出来的一次弹跳）。
// --audio：把原片声音按同样的方式变速（音高不变），另存一个 wav，用来截音效或做预览。
import { execFileSync } from 'node:child_process';
import ffmpeg from 'ffmpeg-static';

const [, , input, output, knotStr, flag, audioOut] = process.argv;
const knots = knotStr.split(',').map((p) => p.split(':').map(Number));
const segs = [];
for (let i = 0; i + 1 < knots.length; i++) {
  const [s0, d0] = knots[i], [s1, d1] = knots[i + 1];
  if (d1 === d0) continue;
  segs.push({ s0, s1, f: (d1 - d0) / (s1 - s0) });
}

const v = segs.map((g, i) => `[0:v]trim=start=${g.s0}:end=${g.s1},setpts=(PTS-STARTPTS)*${g.f.toFixed(5)}[p${i}]`);
const vcat = segs.map((_, i) => `[p${i}]`).join('') + `concat=n=${segs.length}:v=1:a=0,fps=60,scale=1920:1080:flags=lanczos,format=yuv420p[v]`;
execFileSync(ffmpeg, ['-v', 'error', '-y', '-i', input, '-filter_complex', [...v, vcat].join(';'), '-map', '[v]', '-an', '-c:v', 'libx264', '-crf', '16', output], { stdio: 'inherit' });

if (flag === '--audio' && audioOut) {
  // atempo = 播放速度倍数 = 1 / f
  const a = segs.map((g, i) => `[0:a]atrim=start=${g.s0}:end=${g.s1},asetpts=PTS-STARTPTS,atempo=${(1 / g.f).toFixed(5)}[q${i}]`);
  const acat = segs.map((_, i) => `[q${i}]`).join('') + `concat=n=${segs.length}:v=0:a=1[a]`;
  execFileSync(ffmpeg, ['-v', 'error', '-y', '-i', input, '-filter_complex', [...a, acat].join(';'), '-map', '[a]', '-ar', '48000', audioOut], { stdio: 'inherit' });
}
console.log(knots.map(([s, d]) => `${s}s→${d}s`).join('  '));
