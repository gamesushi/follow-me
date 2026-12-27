/**
 * 延迟校准：放 120 BPM 的"嗒"声，玩家跟着拍手。
 * 拍手事件时间 − 嗒声实际响起时间 的中位数，就是这台机器的总延迟。
 */
export class Metronome {
  private ctx = new AudioContext();
  /** 每个嗒声实际从扬声器出来的时刻（performance.now 毫秒） */
  readonly clicks: number[] = [];

  async play(count: number, bpm = 120, leadIn = 4): Promise<void> {
    await this.ctx.resume();
    const beat = 60 / bpm;
    const t0 = this.ctx.currentTime + 0.3;
    const ts = this.ctx.getOutputTimestamp?.();
    const outLat = (this.ctx.outputLatency || this.ctx.baseLatency || 0);
    // 音频时钟 → performance 时钟
    const toPerf = (audioT: number) => ts?.performanceTime && ts.contextTime
      ? ts.performanceTime + (audioT - ts.contextTime) * 1000
      : performance.now() + (audioT - this.ctx.currentTime + outLat) * 1000;
    for (let i = 0; i < leadIn + count; i++) {
      const at = t0 + i * beat;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.frequency.value = i < leadIn ? 880 : 1320;
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(0.6, at + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.08);
      o.connect(g).connect(this.ctx.destination);
      o.start(at);
      o.stop(at + 0.1);
      if (i >= leadIn) this.clicks.push(toPerf(at));
    }
    const endMs = (t0 + (leadIn + count) * beat - this.ctx.currentTime) * 1000;
    await new Promise((r) => setTimeout(r, endMs + 300));
  }

  close() { this.ctx.close(); }
}

/** 返回毫秒偏差（正数 = 玩家/识别比声音晚）。有效样本少于 4 个返回 null */
export function estimateOffset(clicks: number[], hits: number[], maxAbs = 500): number | null {
  const ds: number[] = [];
  for (const h of hits) {
    let best = Infinity;
    for (const c of clicks) if (Math.abs(h - c) < Math.abs(best)) best = h - c;
    if (Math.abs(best) <= maxAbs) ds.push(best);
  }
  if (ds.length < 4) return null;
  ds.sort((a, b) => a - b);
  const m = ds.length >> 1;
  return ds.length % 2 ? ds[m] : (ds[m - 1] + ds[m]) / 2;
}
