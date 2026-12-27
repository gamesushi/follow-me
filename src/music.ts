import type { Chart, Note } from './types';
import { beat, chapterAt, lengthOf, moves } from './setlist';

// 录音内每条口令的起音秒数。留少许辅音预卷，截掉下一句之前的空白。
const starts = [.10,1.14,2.10,3.11,4.09,5.10,6.09,7.13,8.10,9.02,10.09,11.13,12.06,13.12,14.15,15.08,16.11,17.10,18.02,19.05,20.02,21.06];
let coach: AudioBuffer | undefined;
export async function loadCoach(ctx: AudioContext) {
  if (coach) return;
  const response = await fetch('/sfx/coach.wav');
  coach = await ctx.decodeAudioData(await response.arrayBuffer());
}

const freq = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);
const tick = beat / 4;
const roots = [38,38,43,43,41,41,36,36,38,38,43,43,36,36,38,38];
const grooves = [
  [0, 3, 6, 10, 14],
  [0, 2, 7, 10, 13, 15],
  [0, 3, 5, 8, 11, 14],
  [0, 6, 8, 10, 15],
];
const degrees = [0, 12, 7, 10, 12, 7];
const lines = [[0,7,12,10], [12,10,7,0], [7,12,14,19]];
const pattern = (s: number) => ((Math.floor(s / 2) % 16) + 16) % 16;

/** 同一音频时钟用于排程、画面和判定。只提前排很短一段，玩家声部即时演奏。 */
export class Band {
  private bus: GainNode;
  private lead: GainNode;
  private noise: AudioBuffer;
  private origin = 0;
  private timer = 0;
  private next = 0;
  private anchor: number;
  private end: number;

  constructor(private ctx: AudioContext, private chart: Chart, music: number, hits: number) {
    this.anchor = chart.chapters[0].cardStart;
    this.end = lengthOf(chart);
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.ratio.value = 5;
    limiter.knee.value = 6;
    limiter.attack.value = .002;
    limiter.release.value = .13;
    limiter.connect(ctx.destination);
    this.bus = ctx.createGain();
    this.lead = ctx.createGain();
    this.bus.gain.value = music;
    this.lead.gain.value = hits;
    this.bus.connect(limiter);
    this.lead.connect(limiter);
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = 2 * Math.random() - 1;
  }

  start() {
    this.origin = this.ctx.currentTime + .09;
    const pump = () => {
      const current = this.ctx.currentTime - this.origin;
      // 避免窗口恢复后一次性补发旧声音
      this.next = Math.max(this.next, Math.floor(current / tick));
      while (this.next * tick < Math.min(current + .42, this.end)) {
        const at = this.next++ * tick;
        this.render(at, at + this.origin);
      }
    };
    pump();
    this.timer = window.setInterval(pump, 25);
  }

  at(perfMs: number) {
    const ts = this.ctx.getOutputTimestamp?.();
    if (ts?.performanceTime && ts.contextTime) {
      return ts.contextTime - this.origin + (perfMs - ts.performanceTime) / 1000;
    }
    return this.ctx.currentTime - this.origin - (this.ctx.outputLatency || 0) + (perfMs - performance.now()) / 1000;
  }
  now() { return this.at(performance.now()); }
  stop() {
    clearInterval(this.timer);
    for (const g of [this.bus,this.lead]) {
      g.gain.setTargetAtTime(0, this.ctx.currentTime, .008);
      setTimeout(() => g.disconnect(), 80);
    }
  }

  private envelope(t: number, peak: number, length: number, out = this.bus, hold = .01) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + .003);
    g.gain.setValueAtTime(peak * .85, t + hold);
    g.gain.exponentialRampToValueAtTime(.0001, t + length);
    g.connect(out);
    return g;
  }
  private oscillator(t: number, pitch: number, length: number, output: AudioNode, type: OscillatorType = 'sine', slide?: number) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(pitch, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + .055);
    o.connect(output);
    o.start(t);
    o.stop(t + length);
  }
  private hiss(t: number, hz: number, length: number, level: number, type: BiquadFilterType = 'highpass') {
    const n = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter();
    n.buffer = this.noise;
    f.type = type;
    f.frequency.value = hz;
    n.connect(f).connect(this.envelope(t, level, length));
    n.start(t, Math.random() * .4, length);
  }
  private bass(t: number, pitch: number, long: boolean) {
    const length = long ? .37 : .20;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(long ? 1100 : 1600, t);
    f.frequency.exponentialRampToValueAtTime(115, t + .125);
    f.Q.value = 4;
    f.connect(this.envelope(t, .16, length, this.bus, long ? .115 : .045));
    this.oscillator(t, pitch, length, f, 'sawtooth');
    this.oscillator(t, pitch, length, this.envelope(t, .2, length, this.bus, .07), 'sine');
  }
  private mallet(t: number, midi: number, level: number, out: GainNode, length = .42) {
    const pitch = freq(midi);
    this.oscillator(t, pitch, length, this.envelope(t, level, length, out, .035), 'triangle');
    this.oscillator(t, pitch * 3.01, .15, this.envelope(t, level * .42, .15, out));
    this.oscillator(t, pitch * 2, length, this.envelope(t, level * .26, length, out));
  }

  private voice(t: number, index: number, speed = 1.09) {
    if (!coach) return;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = coach;
    s.playbackRate.value = speed;
    g.gain.value = 1.85;
    s.connect(g).connect(this.bus);
    s.start(t, starts[index], .70);
  }

  // 十六分音符网格，普通段第 2、4 拍留给动作。第 4 个镜头结束前留空换段。
  private render(time: number, t: number) {
    const relative = time - this.anchor;
    const bar = pattern(relative);
    const root = roots[bar];
    const step = ((Math.round(relative / tick) % 16) + 16) % 16;
    const chapter = chapterAt(this.chart, time);
    const segment = this.chart.segments.find(s => time >= s.start && time < s.end);
    const elapsed = time - (chapter?.cardStart ?? segment?.start ?? 0);
    const demo = chapter && elapsed < 4;
    const breakTime = segment?.kind === 'interlude';
    const count = segment?.kind === 'count';
    const end = segment?.kind === 'outro';
    const stage = this.chart.chapters.filter(c => c.playEnd <= time).length;
    if (end && time >= this.end - 2) {
      if (time === this.end - 2) {
        [50,57,62,65,76].forEach((m,i) => this.mallet(t+i*.06,m,.11,this.bus,1.5));
        this.voice(t + .35, 21);
      }
      return;
    }

    if (chapter && Number.isInteger(elapsed)) {
      const call = moves.findIndex(m => m[0] === chapter.action) + 6;
      if (chapter.action === 'tap' && demo) {
        this.voice(t,16);
        this.voice(t + beat,17);
      } else if (demo || elapsed % 2 === 0) this.voice(t,call, elapsed % 2 ? 1.16 : 1.07);
    } else if (count && step % 4 === 0) this.voice(t, 2 + elapsed / beat);
    else if (relative === -4) this.voice(t,1);
    else if (time === 0) this.voice(t,0);
    else if (breakTime && elapsed === 0) this.voice(t,19);
    else if (breakTime && elapsed === 6) this.voice(t,stage === 9 ? 20 : 1);

    const sparse = count || (breakTime && elapsed < 4) || relative < -13;
    const fill = (chapter && elapsed >= 15.625) || (breakTime && elapsed >= 7.5);
    if (step === 0 || step === 8 || (!sparse && (step === 6 || (step === 14 && bar % 2)))) {
      this.oscillator(t, 165, .34, this.envelope(t,.49,.34,this.bus,.052),'sine',47);
      this.hiss(t,2400,.038,.1);
    }
    if (step === 4 || step === 12 || fill) {
      const amp = fill ? .09 : .19;
      this.hiss(t,1550,.18,amp,'bandpass');
      this.hiss(t + .013,2400,.125,amp*.72,'bandpass');
      this.oscillator(t,218,.13,this.envelope(t,amp*.6,.13),'sine',139);
    }
    if (step % 2 === 0 || (!sparse && stage >= 3 && step % 4 === 3)) {
      this.hiss(t + (step % 2 ? .012 : 0),6900, step === 10 ? .19 : .063,step % 4 === 2 ? .097 : .039);
    }
    if (sparse) return;
    const groove = grooves[(Math.floor(stage / 3) + (bar % 2)) % grooves.length];
    const pos = groove.indexOf(step);
    if (pos >= 0) this.bass(t,freq(root + degrees[pos]),step % 8 === 0);
    if ((step === 2 || step === 11) && (!demo || bar % 2)) {
      for (const interval of [0,7,10,14]) this.mallet(t,root + 12 + interval,.043,this.bus,.21);
    }
    if (!chapter || (stage >= 6 && (step === 7 || step === 15))) {
      if ([0,3,7,10,15].includes(step)) this.mallet(t, root + 24 + degrees[step % 5],.085,this.bus);
    }
  }

  respond(n: Note, perfect: boolean, streak: number) {
    const relative = n.t - this.anchor;
    const phrase = Math.floor(relative / 4) % 3;
    const key = roots[pattern(relative)] + 24 + lines[phrase][Math.floor(relative) % 4] + (n.hand === 'R' ? 7 : 0);
    const now = this.ctx.currentTime + .003;
    const target = this.origin + n.t;
    // 物件声立即响。轻微抢拍时主音落在正拍，迟到时立即响应，尾音回到网格。
    const t = target > now && target - now < .09 ? target : now;
    const pitch = freq(key);
    // 长动作留尾韵，短促动作留出下一下的空间。
    if (n.action === 'open' || n.action === 'clap') {
      for (const offset of [-12,0,7]) this.mallet(t,key+offset,.115,this.lead,n.action==='open' ? .75 : .23);
    } else if (n.action === 'punch' || n.action === 'tap') {
      this.oscillator(t,pitch*.75,.29,this.envelope(t,.29,.29,this.lead,.026),'sine',pitch*.25);
      this.mallet(t,key,.14,this.lead,.22);
    } else if (n.action === 'wave' || n.action === 'lift') {
      this.oscillator(t,pitch*.75,.53,this.envelope(t,.22,.53,this.lead,.08),'sine',pitch);
      this.mallet(t+.055,key+12,.096,this.lead,.51);
    } else {
      this.mallet(t,key,.21,this.lead,.44);
    }
    if (streak >= 4) this.mallet(t,key - 12,.135,this.lead,.38);
    if (perfect) {
      const echo = target + Math.max(2,Math.ceil((t - target + .085) / tick)) * tick;
      this.mallet(echo,key + 12,.075,this.lead,.24);
      if (streak % 4 === 0) this.mallet(echo + tick,key + 7,.09,this.lead,.26);
    }
  }
}
