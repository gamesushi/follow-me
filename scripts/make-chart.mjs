// 根据参考视频的结构表生成谱面。运行：node scripts/make-chart.mjs
// 结构来自对 assets/ref/doit.mp4 的逐帧查看和镜头切换检测；
// 节拍来自音频起音分析：120 BPM，第一拍在 0.038s。结构说明见 docs/视频结构.md。
import fs from 'node:fs';

const BPM = 120;
const OFFSET = 0.038;
const beat = 60 / BPM;

/** 开场、过场、结尾（不判定） */
const segments = [
  { kind: 'intro', start: 0, end: 3, text: '片名与制作名单' },
  { kind: 'intro', start: 3, end: 5, text: '（黑场）' },
  { kind: 'intro', start: 5, end: 9, text: 'DO IT!' },
  { kind: 'intro', start: 9, end: 13, text: '映像にあわせて、うごいてみよう！' },
  { kind: 'intro', start: 13, end: 15, text: 'ARE YOU READY?' },
  { kind: 'count', start: 15, end: 17, text: 'ONE! TWO! THREE! FOUR!' },
  { kind: 'interlude', start: 65, end: 73, text: 'GREAT! / なかなかいいんじゃなーい？ / もういっかいいくよー？' },
  { kind: 'interlude', start: 121, end: 129, text: 'すーばらしいじゃーん！ / レベルアップしていくぜー？' },
  { kind: 'interlude', start: 177, end: 185, text: 'みんな、おつかれー！ / 最後はこれで、締めくくろう！' },
  { kind: 'outro', start: 201, end: 210.1, text: '收尾、署名' },
];

// [动作 id, 日文, 英文, 示范卡开始, 实拍开始, 实拍结束, 三个镜头 [开始, 画面, 音效]]
const chapters = [
  ['chop', 'おろす', 'CHOP IT', 17, 21, 33, [
    [21, '菜刀切黄瓜', 'slice'], [25, '煎蛋撒胡椒', 'pepper'], [29, '锤钉子进木板', 'hammer']]],
  ['pull', 'ひっぱる', 'PULL IT', 33, 37, 49, [
    [37, '拉起百叶窗', 'blind'], [41, '拉卷纸', 'paper'], [45, '拉床头灯绳开关', 'switch']]],
  ['flick', 'はらう', 'FLICK IT', 49, 53, 65, [
    [53, '乒乓球回球', 'pingpong'], [57, '拂动树叶甩水', 'splash'], [61, '把桌面图标扫走', 'swipe']]],
  ['andback', 'まわす・もどす', 'TURN IT / AND BACK', 73, 77, 89, [
    [77, '燃气灶旋钮点火', 'gas'], [81, '拧花洒开关', 'shower'], [85, '视频进度条倒回', 'rewind']]],
  ['squeeze', 'にぎる', 'SQUEEZE IT', 89, 93, 105, [
    [93, '握喷壶喷水雾', 'spray'], [97, '订书机订纸', 'staple'], [101, '挤牙膏', 'squish']]],
  ['point', 'ゆびさす', 'POINT IT', 105, 109, 121, [
    [109, '按公交"下车"按钮', 'bell'], [113, '教室里举手', 'pop'], [117, '投飞镖', 'dart']]],
  ['tap', '交互におろす', 'TAP IT', 129, 132.87, 145, [
    [132.87, '给老人捶肩', 'thud'], [136.87, '敲太鼓', 'taiko'], [140.83, '演唱会挥荧光棒', 'sparkle']]],
  ['shake', 'ふる', 'SHAKE IT', 145, 149, 161, [
    [149, '蛋糕上筛糖粉', 'sugar'], [153, '扇炭火', 'fan'], [157, '摇拨浪鼓逗婴儿', 'rattle']]],
  ['rub', 'こする', 'RUB IT', 161, 165, 177, [
    [165, '钻木取火', 'crackle'], [169, '雪地里搓手取暖', 'rub'], [173, '搓手后打喷嚏', 'achoo']]],
  ['wave', '大きく手を振る', 'WAVE IT', 185, 189, 201, [
    [189, '擦黑板', 'erase'], [193, '孩子们从窗口挥手', 'chime'], [197, '全景挥手告别', 'chime']]],
];

// 每段多少拍一个动作、从段内第几拍开始。
// 看画面：示范卡和实拍都是每 2 拍（1 秒）一次，前半拍抬手，后半拍（x.5 秒）做下去、出结果。
// 太鼓（交互におろす）左右手交替，每拍一下。
const RHYTHM = { tap: { every: 1, from: 0 } };
const DEFAULT_RHYTHM = { every: 2, from: 1 };

const notes = [];
for (const [action, , , , start, end, scenes] of chapters) {
  const { every, from } = RHYTHM[action] ?? DEFAULT_RHYTHM;
  const k0 = Math.round((start - OFFSET) / beat) + from;
  for (let k = k0; OFFSET + k * beat < end - 0.2; k += every) {
    const t = +(OFFSET + k * beat).toFixed(3);
    const scene = [...scenes].reverse().find(([s]) => t >= s - 0.2);
    notes.push({ t, action, sfx: scene?.[2] });
  }
}

const chart = {
  id: 'doit-ref',
  title: 'DO IT!（参考片段，仅本地开发用）',
  video: '/ref/doit.mp4',
  bpm: BPM,
  offset: OFFSET,
  segments,
  chapters: chapters.map(([action, ja, en, cardStart, playStart, playEnd, scenes]) => ({
    action, ja, en, cardStart, playStart, playEnd,
    scenes: scenes.map(([start, desc, sfx]) => ({ start, desc, sfx })),
  })),
  notes,
};

fs.mkdirSync('public/charts', { recursive: true });
fs.writeFileSync('public/charts/doit-ref.json', JSON.stringify(chart, null, 1));
console.log(`chapters=${chapters.length} notes=${notes.length}`);
