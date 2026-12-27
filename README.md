# Follow Me! · 体感节奏游戏

通过摄像头跟着唱片小人做动作，或按空格体验节奏。默认模式在本机实时生成谱面与音乐，不依赖参考视频。

## 运行

使用 Node.js 24 和 npm，在项目目录执行以下命令。

```sh
npm ci --ignore-scripts
npm run dev
```

用 Chrome 或 Edge 打开 [本地游戏](http://127.0.0.1:5190/)。摄像头需要 localhost、127.0.0.1 或 HTTPS。若依赖已安装，也可直接执行 `node node_modules/vite/bin/vite.js --host 127.0.0.1`。

- 随机全曲 3 分 30 秒，10 组动作、30 个场景、132 个落点。每局独立打乱动作和各组的三个场景。
- 快速随机 56 秒，不重复抽取三组。单组练习 24 秒，第二个下拉框可选动作。
- 每组先看 4 秒示范，再做 12 秒。每 4 秒换一个场景。120 BPM，普通动作每两拍一次，Tap 从左手开始每拍交替。
- 体感模式让肩膀与双手完整入镜。若总是偏早或偏晚，进入设置，听完四下低音后跟着高音拍手八次。
- 键盘模式按空格、F 或 J。D 显示判定信息，Esc 结束。Perfect 在 ±150 ms 内，Good 在 ±300 ms 内。

## 音乐和内容

- `src/setlist.ts` 定义动作、场景与时间表，`src/actions.ts` 定义身体关键点规则。
- `src/music.ts` 负责 Web Audio 时钟、鼓和贝斯、口令及玩家旋律。`public/sfx/coach.wav` 为 Sound 生成的英文口令，经高通、单声道转换与重采样。附件的音视频未打包。
- `src/stage.ts` 管理实拍片段与画布，`src/actor.ts` 和 `src/objects.ts` 绘制示范和道具。背景随节拍运动，玩家命中才会触发物件音效、乐音和额外特效。
- `src/pose.ts` 在本机运行 MediaPipe。启动或构建时 Vite 自动复制所需的 WASM 文件。
- `npm test` 运行测试，`npm run build` 类型检查并构建到 dist。线上部署请使用站点根路径。

旧版三种速度的自制测试视频保留在模式列表。旧版参考片回放检查页 `/replay.html` 单独依赖本机提供的 `public/ref/doit.mp4`，`npm run chart` 只重建旧参考谱面。若要重新生成历史素材，需安装相应的 FFmpeg 工具和依赖脚本。
