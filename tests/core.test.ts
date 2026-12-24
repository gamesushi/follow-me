import { describe, expect, it } from 'vitest';
import { estimateOffset } from '../src/calibrate';
import { MotionDetector, type Landmark } from '../src/detector';
import { Judge } from '../src/judge';
import type { MotionEvent, Note } from '../src/types';

/** 造一个站着的人：肩宽 0.2，右手腕在 (rx, ry)，左手垂在身侧 */
function body(rx: number, ry: number, lx = 0.35, ly = 0.6): Landmark[] {
  const lm: Landmark[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0 }));
  lm[11] = { x: 0.6, y: 0.4, visibility: 1 }; // 左肩（画面右侧）
  lm[12] = { x: 0.4, y: 0.4, visibility: 1 }; // 右肩
  lm[16] = { x: rx, y: ry, visibility: 1 };
  lm[20] = { x: rx, y: ry, visibility: 1 };
  lm[15] = { x: lx, y: ly, visibility: 1 };
  lm[19] = { x: lx, y: ly, visibility: 1 };
  return lm;
}

/** 按 30fps 跑一段关键帧插值动作，返回所有事件 */
function run(keys: [number, number, number][], det = new MotionDetector(), fps = 30) {
  const out: MotionEvent[] = [];
  const end = keys.at(-1)![0];
  for (let t = 0; t <= end; t += 1000 / fps) {
    let k = 0;
    while (k < keys.length - 2 && keys[k + 1][0] <= t) k++;
    const [t0, x0, y0] = keys[k], [t1, x1, y1] = keys[k + 1];
    const u = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
    out.push(...det.push(t, body(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, 0.62, 0.62)));
  }
  return out;
}

describe('MotionDetector', () => {
  it('劈下：手从头顶快速落到胸前，在落到底时产生一次向下事件', () => {
    const ev = run([[0, 0.4, 0.2], [300, 0.4, 0.2], [450, 0.4, 0.55], [800, 0.4, 0.55]]);
    const down = ev.filter((e) => e.axis === 'y' && e.dir === 1 && e.hand === 'R');
    expect(down).toHaveLength(1);
    expect(down[0].t).toBeGreaterThanOrEqual(430);
    expect(down[0].t).toBeLessThan(500);
    expect(down[0].travel).toBeGreaterThan(1);
  });

  it('站着不动不产生事件', () => {
    expect(run([[0, 0.4, 0.5], [2000, 0.4, 0.5]])).toHaveLength(0);
  });

  it('小幅抖动（< 0.35 肩宽）不产生事件', () => {
    const keys: [number, number, number][] = [];
    for (let i = 0; i <= 20; i++) keys.push([i * 100, 0.4, 0.5 + (i % 2 ? 0.03 : 0)]);
    expect(run(keys)).toHaveLength(0);
  });

  it('左右挥手：每次换方向各产生一次横向事件', () => {
    const ev = run([[0, 0.3, 0.2], [250, 0.5, 0.2], [500, 0.3, 0.2], [750, 0.5, 0.2], [1100, 0.5, 0.2]]);
    const x = ev.filter((e) => e.axis === 'x' && e.hand === 'R');
    expect(x.length).toBeGreaterThanOrEqual(3);
    expect(x.every((e) => e.pos.y < -0.2)).toBe(true);
  });

  it('画面里没人时清空状态，不报错', () => {
    const d = new MotionDetector();
    expect(d.push(0, null)).toEqual([]);
  });
});

const ev = (over: Partial<MotionEvent> = {}): MotionEvent =>
  ({ t: 0, hand: 'R', axis: 'y', dir: 1, travel: 1, pos: { x: 0, y: 0 }, handsDist: 5, ...over });

describe('Judge', () => {
  const notes: Note[] = [{ t: 1, action: 'chop' }, { t: 1.5, action: 'chop' }, { t: 2, action: 'wave' }];

  it('按偏差给 Perfect / Good', () => {
    const j = new Judge(notes);
    expect(j.hit(1.1, ev())?.grade).toBe('perfect');
    expect(j.hit(1.75, ev())?.grade).toBe('good');
  });

  it('动作不对不算', () => {
    const j = new Judge(notes);
    expect(j.hit(2.0, ev())).toBeNull(); // 向下 ≠ 挥手
    expect(j.hit(2.0, ev({ axis: 'x', pos: { x: 0, y: -1 } }))?.grade).toBe('perfect');
  });

  it('一个音符只判一次，过期记 Miss，连击断开', () => {
    const j = new Judge(notes);
    j.hit(1.0, ev());
    expect(j.hit(1.25, ev())?.index).toBe(1); // 第二下落到下一个音符的 Good 窗
    expect(j.combo).toBe(2);
    const missed = j.sweep(3);
    expect(missed.map((m) => m.index)).toEqual([2]);
    expect(j.combo).toBe(0);
    expect(j.counts).toEqual({ perfect: 1, good: 1, miss: 1 });
  });

  it('窗外的动作被忽略', () => {
    const j = new Judge(notes);
    expect(j.hit(0.5, ev())).toBeNull();
  });
});

describe('estimateOffset', () => {
  it('取中位数并剔除离群值', () => {
    const clicks = [0, 500, 1000, 1500, 2000, 2500];
    const hits = [120, 610, 1130, 1600, 2125, 3200];
    expect(estimateOffset(clicks, hits)).toBe(120);
  });
  it('样本太少返回 null', () => {
    expect(estimateOffset([0, 500], [100])).toBeNull();
  });
});
