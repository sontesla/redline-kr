/**
 * OG 이미지(1200×630) 생성 — public/og-image.png
 * 실행: PATH=/workspace/tools/node/bin:$PATH LD_LIBRARY_PATH=... node scripts/og.mjs
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(here, '..', 'public', 'og-image.png');

const browser = await chromium.launch({ args: ['--no-sandbox', '--font-render-hinting=none'] });
const ctx = await browser.newContext({
  viewport: { width: 1200, height: 630 },
  deviceScaleFactor: 1,
  locale: 'ko-KR',
});
const page = await ctx.newPage();
await page.goto(pathToFileURL(path.join(here, 'og.html')).href, { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(250);
await page.screenshot({ path: out });
await ctx.close();
await browser.close();
console.log('og-image saved:', out);
