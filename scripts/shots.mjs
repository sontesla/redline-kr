/**
 * 레드라인(RedlineKR) 최종 스크린샷 2장 (vercel.json 헤더 서버 기준)
 * - downloads/redline_desktop.png (1280×1000)
 * - downloads/redline_mobile.png  (390×844)
 * 실행: RE_BASE=http://127.0.0.1:4185/ node scripts/shots.mjs
 */
import fs from 'node:fs';
import { chromium } from 'playwright-core';

const BASE = process.env.RE_BASE || 'http://127.0.0.1:4185/';
const OUT = '/workspace/downloads';
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ['--no-sandbox', '--font-render-hinting=none'] });
const errors = [];

async function open(ctx) {
  const page = await ctx.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForSelector('.risk-card');
  await page.waitForTimeout(300);
  return page;
}

/* Desktop 1280×1000 — 첫 화면(헤더 로고 + 히어로 + 샘플 + 입력 + 고위험 요약 + KPI) */
{
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 1000 },
    deviceScaleFactor: 1,
    locale: 'ko-KR',
    timezoneId: 'Asia/Seoul',
  });
  const page = await open(ctx);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${OUT}/redline_desktop.png` });
  const info = await page.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
    logoOk: [...document.querySelectorAll('.brand img, .footer-brand img')].every((i) => i.complete && i.naturalWidth > 0),
  }));
  console.log('desktop', JSON.stringify(info));
  await ctx.close();
}

/* Mobile 390×844 — 상단(로고 + 히어로 + 샘플 + PDF 입력 카드) */
{
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
    locale: 'ko-KR',
    timezoneId: 'Asia/Seoul',
  });
  const page = await open(ctx);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${OUT}/redline_mobile.png` });
  const info = await page.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
    logoOk: [...document.querySelectorAll('.brand img')].every((i) => i.complete && i.naturalWidth > 0),
  }));
  console.log('mobile', JSON.stringify(info));
  await ctx.close();
}

await browser.close();
console.log('console errors:', JSON.stringify(errors));
for (const f of ['redline_desktop.png', 'redline_mobile.png']) {
  console.log(f, fs.statSync(`${OUT}/${f}`).size, 'bytes');
}
if (errors.length) process.exit(1);
