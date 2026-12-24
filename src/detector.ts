import type { MotionEvent } from './types';

/** MediaPipe Pose 的 33 点里用到的几个 */
const L_SHOULDER = 11, R_SHOULDER = 12;
const L_WRIST = 15, R_WRIST = 16, L_INDEX = 19, R_INDEX = 20;

export interface Landmark { x: number; y: number; z?: number; visibility?: number }

export interface DetectorOptions {
  /** 速度超过它（肩宽/秒）才算开始一次挥动 */
  vOn: number;
  /** 速度降到它以下（或反向）算挥动结束 */
  vOff: number;
  /** 一次挥动最少移动多少肩宽 */
  minTravel: number;
  /** 同一只手同一个轴，两次事件最短间隔（毫秒） */
  refractoryMs: number;
  /** 位置平滑系数 0-1，越大越跟手 */
  smoothing: number;
}

export const DEFAULT_OPTIONS: DetectorOptions = {
  vOn: 2.2,
  vOff: 0.6,
  minTravel: 0.35,
  refractoryMs: 160,
  smoothing: 0.6,
};

interface Stroke { dir: 1 | -1; start: number; peak: number; extreme: number; extremeT: number }

class AxisTracker {
  private stroke: Stroke | null = null;
  private lastEmit = -Infinity;
  constructor(private o: DetectorOptions) {}

  /**
   * value/vel 是平滑后的值和速度（用来判断开始和结束，抗抖），
   * raw 是这一帧的原始值（用来找"到位"那一帧，平滑会让时间晚 2-3 帧）。
   * 若一次挥动在此刻结束，返回 {dir, travel, t}，t 为到位那一帧的时刻。
   */
  update(value: number, vel: number, raw: number, t: number): { dir: 1 | -1; travel: number; t: number } | null {
    const o = this.o;
    const s = this.stroke;
    if (!s) {
      if (Math.abs(vel) > o.vOn) {
        this.stroke = { dir: vel > 0 ? 1 : -1, start: value - vel * 0.033, peak: Math.abs(vel), extreme: raw, extremeT: t };
      }
      return null;
    }
    const along = vel * s.dir;
    s.peak = Math.max(s.peak, along);
    if ((raw - s.extreme) * s.dir > 0) { s.extreme = raw; s.extremeT = t; }
    if (along < o.vOff) {
      this.stroke = null;
      const travel = Math.abs(s.extreme - s.start);
      // 反向很快时直接开始下一次挥动（例如来回摇）
      if (-along > o.vOn) this.stroke = { dir: (-s.dir) as 1 | -1, start: value, peak: -along, extreme: raw, extremeT: t };
      if (travel >= o.minTravel && s.extremeT - this.lastEmit >= o.refractoryMs) {
        this.lastEmit = s.extremeT;
        return { dir: s.dir, travel, t: s.extremeT };
      }
    }
    return null;
  }

  reset() { this.stroke = null; }
}

interface Vec { x: number; y: number }

class HandState {
  pos: Vec | null = null;
  r = 0;
  vel: Vec = { x: 0, y: 0 };
  vr = 0;
  lastT = 0;
  x: AxisTracker; y: AxisTracker; rr: AxisTracker;
  constructor(o: DetectorOptions) {
    this.x = new AxisTracker(o); this.y = new AxisTracker(o); this.rr = new AxisTracker(o);
  }
  lose() { this.pos = null; this.x.reset(); this.y.reset(); this.rr.reset(); }
}

/**
 * 把逐帧的身体关键点变成"动作到位"事件。
 * 坐标统一换算成"以两肩中点为原点、以肩宽为单位"，消掉身高和站位差异。
 */
export class MotionDetector {
  private o: DetectorOptions;
  private hands: Record<'L' | 'R', HandState>;
  private pair: AxisTracker;
  private pairDist: number | null = null;
  private pairVel = 0;
  private pairT = 0;

  constructor(opts: Partial<DetectorOptions> = {}) {
    this.o = { ...DEFAULT_OPTIONS, ...opts };
    this.hands = { L: new HandState(this.o), R: new HandState(this.o) };
    this.pair = new AxisTracker({ ...this.o, minTravel: this.o.minTravel * 0.8 });
  }

  /** t: 这帧画面的拍摄时刻（performance.now 毫秒）。lm: 一个人的 33 个点，或 null（画面里没人） */
  push(t: number, lm: Landmark[] | null): MotionEvent[] {
    if (!lm) { this.hands.L.lose(); this.hands.R.lose(); this.pairDist = null; return []; }
    const ls = lm[L_SHOULDER], rs = lm[R_SHOULDER];
    if (!vis(ls) || !vis(rs)) return [];
    const cx = (ls.x + rs.x) / 2, cy = (ls.y + rs.y) / 2;
    const sw = Math.max(0.04, Math.hypot(ls.x - rs.x, ls.y - rs.y));
    const toBody = (p: Landmark): Vec => ({ x: (p.x - cx) / sw, y: (p.y - cy) / sw });

    const events: MotionEvent[] = [];
    const cur: Partial<Record<'L' | 'R', Vec>> = {};
    for (const side of ['L', 'R'] as const) {
      const w = lm[side === 'L' ? L_WRIST : R_WRIST];
      const i = lm[side === 'L' ? L_INDEX : R_INDEX];
      const sh = side === 'L' ? ls : rs;
      const h = this.hands[side];
      if (!vis(w)) { h.lose(); continue; }
      const raw = vis(i) ? { x: (w.x + i.x) / 2, y: (w.y + i.y) / 2 } : { x: w.x, y: w.y };
      const p = toBody(raw);
      const shb = toBody(sh);
      const r = Math.hypot(p.x - shb.x, p.y - shb.y);
      if (!h.pos || t - h.lastT > 250) {
        h.pos = p; h.r = r; h.vel = { x: 0, y: 0 }; h.vr = 0; h.lastT = t;
        h.x.reset(); h.y.reset(); h.rr.reset();
        cur[side] = p;
        continue;
      }
      const dt = Math.max(1, t - h.lastT) / 1000;
      const a = this.o.smoothing;
      const np = { x: h.pos.x + a * (p.x - h.pos.x), y: h.pos.y + a * (p.y - h.pos.y) };
      const nr = h.r + a * (r - h.r);
      h.vel = { x: (np.x - h.pos.x) / dt, y: (np.y - h.pos.y) / dt };
      h.vr = (nr - h.r) / dt;
      h.pos = np; h.r = nr; h.lastT = t;
      cur[side] = np;

      for (const [axis, tr, val, vel, rawV] of [
        ['x', h.x, np.x, h.vel.x, p.x],
        ['y', h.y, np.y, h.vel.y, p.y],
        ['r', h.rr, nr, h.vr, r],
      ] as const) {
        const hit = tr.update(val, vel, rawV, t);
        if (hit) events.push({ t: hit.t, hand: side, axis, dir: hit.dir, travel: hit.travel, pos: { ...np }, handsDist: Infinity });
      }
    }

    // 双手距离（拍手、搓手）
    if (cur.L && cur.R) {
      const d = Math.hypot(cur.L.x - cur.R.x, cur.L.y - cur.R.y);
      if (this.pairDist === null || t - this.pairT > 250) {
        this.pairDist = d; this.pairVel = 0; this.pair.reset();
      } else {
        const dt = Math.max(1, t - this.pairT) / 1000;
        this.pairVel = (d - this.pairDist) / dt;
        this.pairDist = d;
        const hit = this.pair.update(d, this.pairVel, d, t);
        if (hit) {
          const mid = { x: (cur.L.x + cur.R.x) / 2, y: (cur.L.y + cur.R.y) / 2 };
          events.push({ t: hit.t, hand: 'both', axis: 'd', dir: hit.dir, travel: hit.travel, pos: mid, handsDist: d });
        }
      }
      this.pairT = t;
      for (const e of events) if (e.hand !== 'both') e.handsDist = d;
    } else {
      this.pairDist = null;
    }
    return events;
  }
}

function vis(p: Landmark | undefined): p is Landmark {
  return !!p && (p.visibility === undefined || p.visibility > 0.5);
}
