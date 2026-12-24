import { matches } from './actions';
import type { Grade, MotionEvent, Note } from './types';
export type { Grade };

export const WINDOWS = { perfect: 0.15, good: 0.3 };
export const SCORE = { perfect: 100, good: 50, miss: 0 };

export interface Judgement { index: number; grade: Grade; delta: number }

/**
 * 节拍判定。时间单位都是"歌曲秒"。
 * 一个事件最多吃掉一个音符；一个音符最多被判一次。
 */
export class Judge {
  readonly results: (Judgement | null)[];
  score = 0;
  combo = 0;
  maxCombo = 0;
  counts = { perfect: 0, good: 0, miss: 0 };
  private nextMiss = 0;

  constructor(readonly notes: Note[]) {
    this.results = notes.map(() => null);
  }

  /** songT: 事件换算到歌曲时间后的秒数 */
  hit(songT: number, e: MotionEvent): Judgement | null {
    let best = -1, bestAbs = Infinity;
    // 音符按时间排好序，从最早没过期的开始找
    for (let i = this.nextMiss; i < this.notes.length; i++) {
      const n = this.notes[i];
      const d = songT - n.t;
      if (d < -WINDOWS.good) break;
      if (this.results[i] || Math.abs(d) > WINDOWS.good) continue;
      if (!matches(n.action, e)) continue;
      if (Math.abs(d) < bestAbs) { best = i; bestAbs = Math.abs(d); }
    }
    if (best < 0) return null;
    const delta = songT - this.notes[best].t;
    const grade: Grade = Math.abs(delta) <= WINDOWS.perfect ? 'perfect' : 'good';
    return this.record({ index: best, grade, delta });
  }

  /** 把已经过了判定时间还没打到的音符记为 Miss */
  sweep(songT: number): Judgement[] {
    const out: Judgement[] = [];
    while (this.nextMiss < this.notes.length && this.notes[this.nextMiss].t + WINDOWS.good < songT) {
      const i = this.nextMiss++;
      if (!this.results[i]) out.push(this.record({ index: i, grade: 'miss', delta: NaN }));
    }
    return out;
  }

  /** 第一个还没判过的音符下标，全判完返回 -1 */
  firstPending(): number {
    return this.results.findIndex((r) => r === null);
  }

  /** 跟做模式：视频停住等玩家，做对了直接记这个音符 */
  force(index: number, grade: Grade, delta: number): Judgement {
    return this.record({ index, grade, delta });
  }

  get total() { return this.notes.length; }
  get judged() { return this.counts.perfect + this.counts.good + this.counts.miss; }

  rank(): string {
    const max = this.total * SCORE.perfect;
    const r = max ? this.score / max : 0;
    if (r >= 0.9) return 'S';
    if (r >= 0.75) return 'A';
    if (r >= 0.6) return 'B';
    if (r >= 0.4) return 'C';
    return 'D';
  }

  private record(j: Judgement): Judgement {
    this.results[j.index] = j;
    this.counts[j.grade]++;
    this.score += SCORE[j.grade];
    if (j.grade === 'miss') this.combo = 0;
    else { this.combo++; this.maxCombo = Math.max(this.maxCombo, this.combo); }
    return j;
  }
}
