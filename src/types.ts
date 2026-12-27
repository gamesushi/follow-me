export type ActionId =
  | 'clap' | 'lift' | 'open' | 'cross' | 'punch' | 'chop' | 'pull' | 'flick' | 'andback' | 'squeeze'
  | 'point' | 'tap' | 'shake' | 'rub' | 'wave';

import type { SfxId } from './sfx';

/** fx：命中特效在视频画面里的位置（0–1），没有就放在画面中间 */
export interface Note { t: number; action: ActionId; hand?: 'L' | 'R'; sfx?: SfxId; fx?: { x: number; y: number } }

export interface Scene { start: number; desc: string; sfx: SfxId }

export interface Segment { kind: 'intro' | 'count' | 'interlude' | 'outro'; start: number; end: number; text: string }

export interface Chapter {
  action: ActionId; name: string; zh: string;
  cardStart: number; playStart: number; playEnd: number;
  scenes: Scene[];
}

export interface Chart {
  id: string; title: string; video: string;
  bpm: number; offset: number;
  segments: Segment[]; chapters: Chapter[]; notes: Note[];
}

/** 一次"动作到位"的瞬间。t 为 performance.now() 毫秒。 */
export interface MotionEvent {
  t: number;
  hand: 'L' | 'R' | 'both';
  /** x 横向，y 纵向，r 伸臂，d 双手合拢 */
  axis: 'x' | 'y' | 'r' | 'd';
  /** 运动方向：x/y 为 +1(右/下) 或 -1；r/d 为 +1 伸出/-1 合拢 */
  dir: 1 | -1;
  /** 这一下动了多远（单位：肩宽） */
  travel: number;
  /** 结束时手相对两肩中点的位置（单位：肩宽，y 向下为正） */
  pos: { x: number; y: number };
  /** 结束时两手距离（单位：肩宽），看不到另一只手时为 Infinity */
  handsDist: number;
  /** 键盘测试模式产生的事件，可匹配任何动作 */
  synthetic?: boolean;
}

export type Grade = 'perfect' | 'good' | 'miss';
