// 用本机 Chrome（无界面）打开回放检验页，等视频放完，打印每段的命中情况。
// 先运行 npm run dev。用法：node scripts/replay-check.mjs [model] [rate]
import { chromium } from 'playwright-core';
const model = process.argv[2] ?? 'pose_landmarker_lite';
const rate = process.argv[3] ?? '1';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--enable-gpu', '--use-angle=metal'] });
const page = await browser.newPage();
page.on('console', (m) => { if (m.type() === 'error') console.error('[page]', m.text()); });
await page.goto(`http://127.0.0.1:5190/replay.html?model=${model}&rate=${rate}`);
await page.waitForFunction(() => window.__replay, null, { timeout: 600000, polling: 2000 });
const r = await page.evaluate(() => window.__replay);
await page.screenshot({ path: process.env.SHOT ?? 'replay.png' });
await browser.close();
console.log(JSON.stringify(r, null, 1));
