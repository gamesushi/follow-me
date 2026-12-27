import type { ActionId, Chart, Chapter, Note, Scene } from './types';
import type { SfxId } from './sfx';

type Move = [ActionId, string, string, [string, SfxId][]];
export const moves: Move[] = [
  ['chop', 'Chop', '抬起一只手，向下劈', [['切黄瓜','slice'], ['撒胡椒','pepper'], ['打地鼠','bonk']]],
  ['clap', 'Clap', '双手在胸前拍合', [['打板开机','staple'], ['合上汉堡','squish'], ['敲铜镲','crackle']]],
  ['lift', 'Lift', '单手从胸前举过头顶', [['火箭升空','gas'], ['面包出炉','pop'], ['放飞气球','swipe']]],
  ['flick', 'Swipe', '单手在胸前左右横扫', [['搓唱片','rewind'], ['打冰球','pingpong'], ['移动滑块','switch']]],
  ['open', 'Open', '从胸前向两侧张开双臂', [['拉开幕布','paper'], ['电梯开门','bell'], ['拉手风琴','blind']]],
  ['wave', 'Wave', '举高手，左右挥动', [['摇摆节拍器','chime'], ['挥动指挥棒','sparkle'], ['摇铃铛','rattle']]],
  ['shake', 'Shake', '单手上下摇，到点换向', [['摇沙锤','sugar'], ['摇汽水','spray'], ['掷骰子','rub']]],
  ['tap', 'Tap', '先左后右，每拍向下敲', [['打字机','hammer'], ['弹琴键','chime'], ['踩踏板','thud']]],
  ['punch', 'Punch', '从肩膀向侧面出拳', [['拳击沙袋','taiko'], ['打飞棒球','dart'], ['推倒砖墙','crackle']]],
  ['cross', 'Cross', '双臂在胸前交叉成 X', [['剪彩','staple'], ['击剑','sparkle'], ['交叉鼓槌','hammer']]],
];
export const beat = 0.5;
export const lengthOf = (chart: Chart) => chart.segments.at(-1)!.end;
export const chapterAt = (chart: Chart, t: number) => chart.chapters.find(c => t >= c.cardStart && t < c.playEnd);
export const sceneAt = (c: Chapter, t: number) => c.scenes[Math.floor((t - c.playStart) / 4)];

function shuffle<T>(items: T[], random: () => number) {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

const spots: Partial<Record<SfxId, number[][]>> = {
  bonk: [[.49,.48],[.66,.47],[.45,.62],[.39,.58]],
  slice: [[.58,.47],[.56,.47],[.54,.47],[.52,.47]],
  pepper: [[.56,.47]],
};

// 以整数拍组织每段。完整一局 34 + 10×32 + 3×16 + 18 = 420 拍。
export function makeSet(mode: 'full' | 'quick' | ActionId, random = Math.random): Chart {
  const full = mode === 'full';
  const order = full || mode === 'quick' ? shuffle(moves, random).slice(0, full ? 10 : 3)
    : moves.filter(m => m[0] === mode);
  const segments: Chart['segments'] = [], chapters: Chapter[] = [], notes: Note[] = [];
  let t = 0;
  function section(kind: Chart['segments'][number]['kind'], seconds: number, text: string) {
    segments.push({ kind, start: t, end: t + seconds, text });
    t += seconds;
  }
  if (full) {
    section('intro', 5, 'follow me!');
    section('intro', 4, '看示范');
    section('intro', 4, '跟节奏做动作');
  }
  section('intro', 2, '准备好了吗？');
  section('count', 2, '1 / 2 / 3 / GO!');
  order.forEach(([action, name, zh, clips], index) => {
    if (index && index % 3 === 0) section('interlude', 8, ['','保持节奏','再来一组','最后一组'][index / 3]);
    const scenes: Scene[] = shuffle(clips, random).map(([desc,sfx], i) => ({ start: t + 4 + i * 4, desc, sfx }));
    chapters.push({ action, name, zh, cardStart: t, playStart: t + 4, playEnd: t + 16, scenes });
    const fast = action === 'tap';
    for (const scene of scenes) {
      for (let i = 0; i < (fast ? 8 : 4); i++) {
        const point = spots[scene.sfx]?.[i] ?? spots[scene.sfx]?.[0];
        notes.push({
          t: scene.start + (fast ? i * beat : i + beat), action, sfx: scene.sfx,
          hand: fast ? (i % 2 ? 'R' : 'L') : undefined,
          fx: point ? { x: point[0], y: point[1] } : undefined,
        });
      }
    }
    t += 16;
  });
  section('outro', full ? 9 : 4, '完成！');
  return { id: 'live', title: 'Follow Me!', video: '', bpm: 120, offset: 0, segments, chapters, notes };
}
