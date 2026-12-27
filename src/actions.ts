import type { ActionId, MotionEvent } from './types';

export interface ActionDef {
  id: ActionId;
  label: string;
  /** 这个事件算不算这个动作 */
  match: (e: MotionEvent) => boolean;
}

const down = (e: MotionEvent) => e.axis === 'y' && e.dir === 1 && e.hand !== 'both';
const vertical = (e: MotionEvent) => e.axis === 'y' && e.hand !== 'both';
const sideways = (e: MotionEvent) => e.axis === 'x' && e.hand !== 'both';

/**
 * M0 版判定规则。只用身体骨架（没有手指），所以"握""指"这类手部动作
 * 先用手臂动作近似，后面接 Hand Landmarker 再细化。
 */
export const ACTIONS: Record<ActionId, ActionDef> = {
  clap:    { id: 'clap',    label: '拍手', match: e => e.axis === 'd' && e.dir === -1 && e.handsDist < 0.65 },
  open:    { id: 'open',    label: '双手张开', match: e => e.axis === 'd' && e.dir === 1 && e.handsDist > 1.5 },
  cross:   { id: 'cross',   label: '交叉双臂', match: e => sideways(e) && (e.hand === 'L' ? -e.pos.x : e.pos.x) > 0.18 },
  lift:    { id: 'lift',    label: '向上举', match: e => vertical(e) && e.dir === -1 && e.pos.y < -0.2 },
  punch:   { id: 'punch',   label: '侧出拳', match: e => e.axis === 'r' && e.dir === 1 && Math.abs(e.pos.x) > 1 && Math.abs(e.pos.y) < 0.85 },
  chop:    { id: 'chop',    label: '劈下',     match: down },
  pull:    { id: 'pull',    label: '往下拉',   match: down },
  flick:   { id: 'flick',   label: '横扫',     match: sideways },
  andback: { id: 'andback', label: '拧回来',   match: sideways },
  squeeze: { id: 'squeeze', label: '握',       match: (e) => e.hand !== 'both' },
  point:   { id: 'point',   label: '指',       match: (e) => e.axis === 'r' && e.dir === 1 },
  tap:     { id: 'tap',     label: '左右交替敲', match: down },
  shake:   { id: 'shake',   label: '摇',       match: vertical },
  rub:     { id: 'rub',     label: '搓手',     match: (e) => vertical(e) && e.handsDist < 0.9 },
  wave:    { id: 'wave',    label: '挥手',     match: (e) => sideways(e) && e.pos.y < -0.2 },
};

export function matches(action: ActionId, e: MotionEvent): boolean {
  return !!e.synthetic || ACTIONS[action].match(e);
}
