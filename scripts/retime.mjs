// 分段变速，把生成视频里的关键帧对到节拍上。
// 用法：node scripts/retime.mjs <输入> <输出> "src1:dst1,src2:dst2,..."
// 每对 src:dst 表示原视频 src 秒的画面要出现在新视频 dst 秒。第一对通常是 0:0，最后一对是结尾。
import { execFileSync } from 'node:child_process';
import ffmpeg from 'ffmpeg-static';

const [, , input, output, knotStr] = process.argv;
const knots = knotStr.split(',').map((p) => p.split(':').map(Number));
const parts = [];
for (let i = 0; i + 1 < knots.length; i++) {
  const [s0, d0] = knots[i], [s1, d1] = knots[i + 1];
  // 两个点的 dst 相同 = 剪掉这一段（比如多出来的一次弹跳）
  if (d1 === d0) continue;
  const f = (d1 - d0) / (s1 - s0);
  parts.push(`[0:v]trim=start=${s0}:end=${s1},setpts=(PTS-STARTPTS)*${f.toFixed(5)}[p${parts.length}]`);
}
const cat = parts.map((_, i) => `[p${i}]`).join('') + `concat=n=${parts.length}:v=1:a=0,fps=60,scale=1920:1080:flags=lanczos,format=yuv420p[v]`;
execFileSync(ffmpeg, ['-v', 'error', '-y', '-i', input, '-filter_complex', [...parts, cat].join(';'), '-map', '[v]', '-an', '-c:v', 'libx264', '-crf', '16', output], { stdio: 'inherit' });
console.log(knots.map(([s, d]) => `${s}s→${d}s`).join('  '));
