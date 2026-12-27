/**
 * 动作命中音效。全部用 Web Audio 现场合成，不用素材文件。
 * 每个镜头配一种音效（切黄瓜、撒胡椒、钉钉子……），只在玩家做对时响。
 */
export type SfxId =
  | 'slice' | 'pepper' | 'hammer' | 'blind' | 'paper' | 'switch'
  | 'pingpong' | 'splash' | 'swipe' | 'gas' | 'shower' | 'rewind'
  | 'spray' | 'staple' | 'squish' | 'bell' | 'pop' | 'dart'
  | 'thud' | 'taiko' | 'sparkle' | 'sugar' | 'fan' | 'rattle'
  | 'crackle' | 'rub' | 'achoo' | 'erase' | 'chime' | 'bonk';

let ctx: AudioContext | null = null;
let noiseBuf: AudioBuffer | null = null;
let master: GainNode | null = null;

function ac(): AudioContext {
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: 'interactive' });
    master = ctx.createGain();
    master.gain.value = 0.7;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.knee.value = 6;
    limiter.ratio.value = 8;
    limiter.attack.value = .002;
    limiter.release.value = .08;
    master.connect(limiter).connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return ctx;
}

/** 在用户点击时调用一次，解锁浏览器音频 */
export function unlockSfx() { const c = ac(); void c.resume(); return c; }

export function setSfxVolume(v: number) { ac(); master!.gain.value = v; }

// ---------- 小积木 ----------
function env(g: GainNode, t: number, peak: number, attack: number, decay: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

function tone(t: number, freq: number, dur: number, opt: { type?: OscillatorType; peak?: number; to?: number; attack?: number } = {}) {
  const c = ac();
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = opt.type ?? 'sine';
  o.frequency.setValueAtTime(freq, t);
  if (opt.to) o.frequency.exponentialRampToValueAtTime(opt.to, t + dur);
  env(g, t, opt.peak ?? 0.5, opt.attack ?? 0.003, dur);
  o.connect(g).connect(master!);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function noise(t: number, dur: number, opt: { type?: BiquadFilterType; freq?: number; to?: number; q?: number; peak?: number; attack?: number } = {}) {
  const c = ac();
  const s = c.createBufferSource();
  s.buffer = noiseBuf;
  s.loop = true;
  const f = c.createBiquadFilter();
  f.type = opt.type ?? 'bandpass';
  f.frequency.setValueAtTime(opt.freq ?? 2000, t);
  if (opt.to) f.frequency.exponentialRampToValueAtTime(opt.to, t + dur);
  f.Q.value = opt.q ?? 1;
  const g = c.createGain();
  env(g, t, opt.peak ?? 0.5, opt.attack ?? 0.003, dur);
  s.connect(f).connect(g).connect(master!);
  s.start(t, Math.random() * 0.5);
  s.stop(t + dur + 0.05);
}

/** 一串细小颗粒声（胡椒、糖粉、拨浪鼓） */
function grains(t: number, count: number, span: number, freq: number, peak: number) {
  for (let i = 0; i < count; i++) {
    noise(t + Math.random() * span, 0.012 + Math.random() * 0.02, { type: 'highpass', freq: freq * (0.7 + Math.random() * 0.6), peak: peak * (0.4 + Math.random() * 0.6) });
  }
}

// ---------- 音效 ----------
const SFX: Record<SfxId, (t: number) => void> = {
  slice: (t) => { noise(t, 0.05, { type: 'highpass', freq: 3500, peak: 0.5 }); tone(t + 0.01, 180, 0.08, { to: 90, peak: 0.6 }); },
  pepper: (t) => grains(t, 18, 0.22, 6000, 0.35),
  hammer: (t) => { tone(t, 120, 0.12, { to: 60, peak: 0.9 }); tone(t, 2400, 0.25, { type: 'triangle', peak: 0.15 }); noise(t, 0.03, { type: 'highpass', freq: 2000, peak: 0.4 }); },
  blind: (t) => { for (let i = 0; i < 6; i++) noise(t + i * 0.025, 0.012, { type: 'highpass', freq: 3000 + i * 300, peak: 0.35 }); },
  paper: (t) => noise(t, 0.18, { freq: 1500, to: 5000, q: 0.8, peak: 0.35, attack: 0.02 }),
  switch: (t) => { noise(t, 0.015, { type: 'highpass', freq: 4000, peak: 0.6 }); tone(t, 1800, 0.03, { type: 'square', peak: 0.08 }); },
  pingpong: (t) => { tone(t, 1250, 0.07, { peak: 0.5 }); tone(t + 0.16, 1180, 0.05, { peak: 0.3 }); },
  splash: (t) => { noise(t, 0.3, { type: 'lowpass', freq: 6000, to: 600, peak: 0.6, attack: 0.005 }); grains(t + 0.05, 10, 0.25, 4000, 0.2); },
  swipe: (t) => noise(t, 0.2, { freq: 600, to: 4000, q: 2, peak: 0.45, attack: 0.04 }),
  gas: (t) => { noise(t, 0.012, { type: 'highpass', freq: 5000, peak: 0.6 }); noise(t + 0.04, 0.35, { type: 'lowpass', freq: 300, to: 1200, peak: 0.6, attack: 0.05 }); },
  shower: (t) => noise(t, 0.4, { type: 'highpass', freq: 3000, peak: 0.3, attack: 0.05 }),
  rewind: (t) => tone(t, 1800, 0.25, { type: 'sawtooth', to: 400, peak: 0.12 }),
  spray: (t) => noise(t, 0.25, { type: 'highpass', freq: 5000, peak: 0.4, attack: 0.01 }),
  staple: (t) => { noise(t, 0.02, { type: 'highpass', freq: 2500, peak: 0.6 }); tone(t + 0.04, 3200, 0.06, { type: 'triangle', peak: 0.2 }); noise(t + 0.06, 0.02, { type: 'highpass', freq: 2500, peak: 0.5 }); },
  squish: (t) => { noise(t, 0.2, { type: 'lowpass', freq: 400, to: 1500, q: 4, peak: 0.6, attack: 0.02 }); },
  bell: (t) => { tone(t, 1319, 0.5, { peak: 0.35 }); tone(t + 0.25, 1047, 0.6, { peak: 0.35 }); },
  pop: (t) => tone(t, 500, 0.08, { to: 1200, peak: 0.5 }),
  dart: (t) => { tone(t, 220, 0.06, { to: 110, peak: 0.7 }); noise(t, 0.02, { type: 'highpass', freq: 1500, peak: 0.5 }); },
  thud: (t) => { tone(t, 140, 0.1, { to: 70, peak: 0.6 }); noise(t, 0.04, { type: 'lowpass', freq: 800, peak: 0.3 }); },
  taiko: (t) => { tone(t, 110, 0.35, { to: 55, peak: 1.0 }); noise(t, 0.05, { type: 'lowpass', freq: 1200, peak: 0.5 }); },
  sparkle: (t) => { [2093, 2637, 3136, 4186].forEach((f, i) => tone(t + i * 0.04, f, 0.2, { type: 'triangle', peak: 0.12 })); },
  sugar: (t) => grains(t, 14, 0.25, 8000, 0.2),
  fan: (t) => { noise(t, 0.25, { type: 'lowpass', freq: 500, to: 200, peak: 0.6, attack: 0.04 }); grains(t + 0.1, 6, 0.3, 2500, 0.25); },
  rattle: (t) => { for (let i = 0; i < 5; i++) { noise(t + i * 0.03, 0.02, { freq: 2500, q: 6, peak: 0.45 }); } },
  crackle: (t) => grains(t, 10, 0.3, 1800, 0.45),
  rub: (t) => noise(t, 0.22, { freq: 1200, q: 0.7, peak: 0.35, attack: 0.05 }),
  achoo: (t) => { noise(t, 0.08, { freq: 900, to: 1600, peak: 0.3, attack: 0.05 }); noise(t + 0.12, 0.25, { freq: 2200, to: 800, q: 1.5, peak: 0.7, attack: 0.005 }); },
  erase: (t) => { for (let i = 0; i < 3; i++) noise(t + i * 0.06, 0.05, { freq: 1500, q: 1, peak: 0.3, attack: 0.01 }); },
  bonk: (t) => { tone(t, 420, 0.12, { type: 'triangle', to: 160, peak: 0.7 }); noise(t, 0.02, { type: 'lowpass', freq: 1500, peak: 0.4 }); [1760, 2349].forEach((f, i) => tone(t + 0.06 + i * 0.05, f, 0.12, { type: 'triangle', peak: 0.1 })); },
  chime: (t) => { tone(t, 1568, 0.4, { type: 'triangle', peak: 0.25 }); tone(t + 0.06, 2093, 0.4, { type: 'triangle', peak: 0.2 }); },
};

/**
 * 真实录音的音效（从自制视频里截出来的）。有录音就用录音，没有就用上面的合成音。
 * 文件放在 public/sfx/。
 */
const SAMPLE_FILES: Partial<Record<SfxId, string>> = {
  slice: '/sfx/chop_cucumber.wav',
  pepper: '/sfx/pepper_steak.wav',
  bonk: '/sfx/bonk_mole.wav',
};
const samples: Partial<Record<SfxId, AudioBuffer>> = {};

/** 预先加载录音音效。加载失败时退回合成音，不报错。 */
export async function loadSfxSamples(): Promise<void> {
  const c = ac();
  await Promise.all(Object.entries(SAMPLE_FILES).map(async ([id, url]) => {
    try {
      if (samples[id as SfxId]) return;
      const res = await fetch(url!);
      if (!res.ok) return;
      samples[id as SfxId] = await c.decodeAudioData(await res.arrayBuffer());
    } catch { /* 用合成音 */ }
  }));
}

/** 已播放的音效（调试用），录音版记为 "id:sample" */
export const sfxLog: string[] = [];

export function playSfx(id: SfxId | undefined) {
  if (!id) return;
  const c = ac();
  const buf = samples[id];
  if (buf) {
    sfxLog.push(`${id}:sample`);
    const s = c.createBufferSource();
    s.buffer = buf;
    const level = c.createGain();
    level.gain.value = id === 'bonk' ? 1.05 : 2.15;
    s.connect(level).connect(master!);
    s.start(c.currentTime + 0.003, id === 'pepper' ? .038 : 0);
    return;
  }
  sfxLog.push(id);
  SFX[id](c.currentTime + 0.005);
}

export const SFX_IDS = Object.keys(SFX) as SfxId[];
