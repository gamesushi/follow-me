// 生成占位鼓点（wav）。重音只放在"画面上有动作"的时刻，让耳朵听到的拍子和眼睛看到的动作一致。
//   strong：底鼓 + 拍手（动作落下的时刻）
//   soft：  轻踩镲（抬手的时刻，或两个动作之间）
import fs from 'node:fs';

const SR = 48000;

export function writeBeatTrack(path, durSec, strong, soft) {
  const n = Math.ceil(durSec * SR);
  const buf = new Float32Array(n);
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;

  const add = (t, fn, len) => {
    const i0 = Math.round(t * SR);
    for (let i = 0; i < len * SR && i0 + i < n; i++) if (i0 + i >= 0) buf[i0 + i] += fn(i / SR);
  };
  // 底鼓：120 Hz 往 45 Hz 掉的正弦，快速衰减
  const kick = (t) => {
    const f = 45 + 75 * Math.exp(-30 * t);
    const ph = 2 * Math.PI * (45 * t + (75 / 30) * (1 - Math.exp(-30 * t)));
    void f;
    return 0.9 * Math.sin(ph) * Math.exp(-8 * t);
  };
  // 拍手：几次很近的噪声脉冲
  const clap = (t) => {
    let e = 0;
    for (const d of [0, 0.008, 0.016]) if (t >= d) e += Math.exp(-180 * (t - d));
    e += 0.6 * Math.exp(-25 * t);
    return 0.22 * rnd() * e;
  };
  // 踩镲：很短的高频噪声
  let hpPrev = 0, hpOut = 0;
  const hat = (t) => {
    const x = rnd();
    hpOut = 0.85 * (hpOut + x - hpPrev); hpPrev = x;
    return 0.09 * hpOut * Math.exp(-90 * t);
  };

  for (const t of strong) { add(t, kick, 0.5); add(t, clap, 0.25); }
  for (const t of soft) add(t, hat, 0.08);

  // 防爆音
  let peak = 0;
  for (const v of buf) peak = Math.max(peak, Math.abs(v));
  const g = peak > 0.95 ? 0.95 / peak : 1;

  const data = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) data.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(buf[i] * g * 32767))), i * 2);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8);
  h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(SR, 24); h.writeUInt32LE(SR * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(data.length, 40);
  fs.writeFileSync(path, Buffer.concat([h, data]));
}
