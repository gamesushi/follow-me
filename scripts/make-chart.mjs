// 根据参考视频的章节表生成谱面。运行：node scripts/make-chart.mjs
// 章节时间来自对 assets/ref/doit.mp4 的画面亮度分析（说明卡=全黑底白线，play=实拍画面），
// 节拍来自音频起音分析：120 BPM，第一拍在 0.038s。
import fs from 'node:fs';

const BPM = 120;
const OFFSET = 0.038;
const beat = 60 / BPM;

// [动作 id, 日文, 英文, 说明卡开始, play 开始, play 结束]（秒）
const chapters = [
  ['chop', 'おろす', 'CHOP IT', 17, 21, 33],
  ['pull', 'ひっぱる', 'PULL IT', 33, 37, 49],
  ['flick', 'はらう', 'FLICK IT', 49, 53, 65],
  ['andback', 'もどす', 'AND BACK', 73, 77, 89],
  ['squeeze', 'にぎる', 'SQUEEZE IT', 89, 93, 105],
  ['point', 'ゆびさす', 'POINT IT', 105, 109, 121],
  ['tap', '交互におろす', 'TAP IT', 129, 133, 145],
  ['shake', 'ふる', 'SHAKE IT', 145, 149, 161],
  ['rub', 'こする', 'RUB IT', 161, 165, 177],
  ['wave', '大きく手を振る', 'WAVE IT', 185, 189, 201],
];

const notes = [];
for (const [action, , , , start, end] of chapters) {
  const k0 = Math.ceil((start - OFFSET) / beat - 1e-6);
  for (let k = k0; OFFSET + k * beat < end - 1e-6; k++) {
    notes.push({ t: +(OFFSET + k * beat).toFixed(3), action });
  }
}

const chart = {
  id: 'doit-ref',
  title: 'DO IT!（参考片段，仅本地开发用）',
  video: '/ref/doit.mp4',
  bpm: BPM,
  offset: OFFSET,
  chapters: chapters.map(([action, ja, en, cardStart, playStart, playEnd]) => ({
    action, ja, en, cardStart, playStart, playEnd,
  })),
  notes,
};

fs.mkdirSync('public/charts', { recursive: true });
fs.writeFileSync('public/charts/doit-ref.json', JSON.stringify(chart, null, 1));
console.log(`chapters=${chapters.length} notes=${notes.length}`);
