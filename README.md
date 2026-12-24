# Follow Me · M0 技术验证

跟着视频的拍子做动作，摄像头识别打分。计划见 `计划书.md`。

## 运行

```
npm install
npm run chart     # 生成 public/charts/doit-ref.json
npm run dev       # http://127.0.0.1:5190
npm test
```

需要 `assets/ref/doit.mp4`（参考视频，仅本地，不进 git）。
`public/mediapipe/wasm` 从 `node_modules/@mediapipe/tasks-vision/wasm` 复制。

## 页面

- `/`：游戏。摄像头模式、键盘测试模式（空格）、延迟校准。D 键看调试信息。
- `/replay.html`：回放检验，把参考视频里示范者的动作当输入跑判定。
  `node scripts/replay-check.mjs` 无界面跑完并打印结果。

## 代码

| 文件 | 作用 |
|---|---|
| `src/pose.ts` | 摄像头 + MediaPipe 姿态识别 |
| `src/detector.ts` | 关键点 → "动作到位"事件（取到位那一帧的拍摄时间） |
| `src/actions.ts` | 10 个动作的判定规则 |
| `src/judge.ts` | 节拍判定 Perfect ±150ms / Good ±300ms |
| `src/clock.ts` | 用视频帧回调做歌曲时钟 |
| `src/calibrate.ts` | 嗒声拍手校准延迟 |
| `scripts/make-chart.mjs` | 参考视频的谱面（120 BPM，10 段，240 个动作点） |
