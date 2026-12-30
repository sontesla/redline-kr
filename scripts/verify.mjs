/**
 * 레드라인(RedlineKR) 실화면 검증 — Playwright + vercel.json 보안 헤더 재현 서버
 * 실행: RE_BASE=http://127.0.0.1:4185/ node scripts/verify.mjs
 * 결과: verify/verify-report.json, verify/dl/*
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..');
const BASE = process.env.RE_BASE || 'http://127.0.0.1:4185/';
const ORIGIN = new URL(BASE).origin;
const VERIFY = path.join(ROOT, 'verify');
const DL_DIR = path.join(VERIFY, 'dl');
fs.mkdirSync(DL_DIR, { recursive: true });

let failures = 0;
const checks = [];
function check(name, cond, detail = '') {
  const ok = Boolean(cond);
  if (!ok) failures += 1;
  checks.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}
const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
const waitUntil = async (fn, timeout = 10000, interval = 100) => {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try {
      if (await fn()) return true;
    } catch {
      /* polling */
    }
    await new Promise((r) => setTimeout(r, interval));
  }
  return false;
};

const browser = await chromium.launch({ args: ['--no-sandbox', '--font-render-hinting=none'] });
const ctx = await browser.newContext({
  viewport: { width: 1280, height: 1000 },
  deviceScaleFactor: 1,
  locale: 'ko-KR',
  timezoneId: 'Asia/Seoul',
  acceptDownloads: true,
});
const page = await ctx.newPage();

const consoleErrors = [];
const consoleWarnings = [];
const pageErrors = [];
const failedRequests = [];
const requests = [];
const docResponses = [];

page.on('console', (m) => {
  if (m.type() === 'error') consoleErrors.push(m.text());
  else if (m.type() === 'warning') consoleWarnings.push(m.text());
});
page.on('pageerror', (e) => pageErrors.push(String(e)));
page.on('requestfailed', (r) => failedRequests.push(`${r.method()} ${r.url()} ${r.failure()?.errorText ?? ''}`));
page.on('request', (r) => requests.push({ url: r.url(), type: r.resourceType() }));
page.on('response', (r) => {
  if (r.url() === BASE) docResponses.push({ url: r.url(), status: r.status(), headers: r.headers() });
});

const resp = await page.goto(BASE, { waitUntil: 'networkidle' });
const headers = resp.headers();
const h = (k) => headers[k.toLowerCase()] || '';

/* 1) 보안 헤더 (vercel.json 재현 서버) */
check('HTTP 200', resp.status() === 200, `status=${resp.status()}`);
check('CSP present', /default-src 'self'/.test(h('content-security-policy')), h('content-security-policy'));
const csp = h('content-security-policy');
check('CSP no unsafe-eval', !/unsafe-eval/.test(csp.replace("'wasm-unsafe-eval'", '')));
check('CSP connect-src self only', /connect-src 'self'/.test(csp));
check('CSP frame-ancestors none', /frame-ancestors 'none'/.test(csp));
check('CSP worker-src self blob', /worker-src 'self' blob:/.test(csp));
check('X-Content-Type-Options nosniff', h('x-content-type-options') === 'nosniff', h('x-content-type-options'));
check('Referrer-Policy no-referrer', h('referrer-policy') === 'no-referrer', h('referrer-policy'));
check('X-Frame-Options DENY', h('x-frame-options') === 'DENY', h('x-frame-options'));
check('Permissions-Policy present', /camera=\(\)/.test(h('permissions-policy')) && /microphone=\(\)/.test(h('permissions-policy')), h('permissions-policy'));
check('Strict-Transport-Security present', /max-age=63072000/.test(h('strict-transport-security')), h('strict-transport-security'));
check('Cross-Origin-Opener-Policy same-origin', h('cross-origin-opener-policy') === 'same-origin', h('cross-origin-opener-policy'));

/* 2) 로고·파비콘·OG 반영 */
await page.waitForSelector('.risk-card');
const brandInfo = await page.evaluate(() => {
  const imgs = Array.from(document.querySelectorAll('.brand img, .footer-brand img'));
  return {
    count: imgs.length,
    loaded: imgs.map((i) => ({ src: i.getAttribute('src'), complete: i.complete, nw: i.naturalWidth, nh: i.naturalHeight })),
    icon: document.querySelector('link[rel="icon"]')?.getAttribute('href'),
    apple: document.querySelector('link[rel="apple-touch-icon"]')?.getAttribute('href'),
    ogTitle: document.querySelector('meta[property="og:title"]')?.getAttribute('content'),
    ogImage: document.querySelector('meta[property="og:image"]')?.getAttribute('content'),
    ogDesc: document.querySelector('meta[property="og:description"]')?.getAttribute('content'),
    twitterCard: document.querySelector('meta[name="twitter:card"]')?.getAttribute('content'),
    theme: document.querySelector('meta[name="theme-color"]')?.getAttribute('content'),
    brandLogoSrc: document.querySelector('.brand img')?.getAttribute('src'),
    footerLogoSrc: document.querySelector('.footer-brand img')?.getAttribute('src'),
  };
});
check('header+footer logo imgs present', brandInfo.count === 2, JSON.stringify(brandInfo.loaded));
check('logos loaded (naturalWidth>0)', brandInfo.loaded.every((l) => l.complete && l.nw > 0), JSON.stringify(brandInfo.loaded));
check('header uses /logo.svg', brandInfo.brandLogoSrc === '/logo.svg', brandInfo.brandLogoSrc);
check('footer uses /logo.svg', brandInfo.footerLogoSrc === '/logo.svg', brandInfo.footerLogoSrc);
check('favicon link /favicon.svg', brandInfo.icon === '/favicon.svg', brandInfo.icon);
check('apple-touch-icon /logo.svg', brandInfo.apple === '/logo.svg', brandInfo.apple);
check('OG meta present', Boolean(brandInfo.ogTitle && brandInfo.ogImage && brandInfo.ogDesc && brandInfo.twitterCard), JSON.stringify({ t: brandInfo.ogTitle, img: brandInfo.ogImage }));
check('theme-color slate', brandInfo.theme === '#0F172A', brandInfo.theme);
const ogResp = await page.request.get(`${ORIGIN}${brandInfo.ogImage}`);
check('og-image 200', ogResp.status() === 200, `status=${ogResp.status()}`);
const favResp = await page.request.get(`${ORIGIN}/favicon.svg`);
check('favicon 200', favResp.status() === 200, `status=${favResp.status()}`);

/* 3) 샘플 3종 비교 동작 */
const samples = ['프리랜서 용역 계약서', '웹 개발 견적서', '사무실 임대차 계약서'];
const sampleChecks = {};
for (const name of samples) {
  await page.getByRole('button', { name }).click();
  await page.waitForTimeout(120);
  const perf = norm(await page.locator('.perf-badge').innerText());
  const riskTitle = norm(await page.locator('.risk-card-title').innerText());
  const changed = await page.locator('.inline-row [class*="changed"], .inline-row.row-changed, .diff-del, .diff-add').count();
  const kpi = norm(await page.locator('.kpi-grid').innerText());
  sampleChecks[name] = { perf, riskTitle, kpi: kpi.slice(0, 80) };
  check(`sample: ${name} active`, perf.includes(name) && /\d+ms/.test(perf), perf);
  check(`sample: ${name} risk detected`, /\d+건/.test(riskTitle) && !/0건/.test(riskTitle), riskTitle);
  check(`sample: ${name} diff tokens rendered`, changed > 0, `tokens=${changed}`);
}

/* 4) 필터·이동·나란히 보기 */
await page.getByRole('button', { name: '전체 보기' }).click();
const allCount = await page.locator('.inline-row').count();
await page.getByRole('button', { name: '변경된 문장만 보기' }).click();
const changedCount = await page.locator('.inline-row').count();
await page.getByRole('button', { name: '금액·날짜·독소조항만 보기' }).click();
const riskCount = await page.locator('.inline-row').count();
await page.getByRole('button', { name: '전체 보기' }).click();
check('filters narrow rows', allCount > changedCount && changedCount >= riskCount && riskCount > 0, `all=${allCount} changed=${changedCount} risk=${riskCount}`);
const beforeCounter = norm(await page.locator('.nav-counter').innerText());
await page.getByRole('button', { name: '다음 변경' }).click();
const afterNextBtn = norm(await page.locator('.nav-counter').innerText());
await page.keyboard.press('j');
const afterJKey = norm(await page.locator('.nav-counter').innerText());
await page.keyboard.press('k');
const afterKKey = norm(await page.locator('.nav-counter').innerText());
check('change navigation + J/K shortcuts', beforeCounter !== afterNextBtn && afterNextBtn !== afterJKey && afterJKey !== afterKKey, `${beforeCounter} → ${afterNextBtn} → ${afterJKey} → ${afterKKey}`);
await page.getByRole('button', { name: '나란히 보기' }).click();
await page.waitForSelector('.sbs-grid');
check('side-by-side panes', (await page.locator('.sbs-pane').count()) === 2);
await page.getByRole('button', { name: '통합 보기' }).click();

/* 5) 내보내기 3종 */
const downloads = [];
for (const btnName of ['HTML/PDF', 'CSV', 'MD']) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: btnName }).click(),
  ]);
  const fn = download.suggestedFilename();
  await download.saveAs(path.join(DL_DIR, fn));
  downloads.push(fn);
}
check('exports HTML/CSV/MD downloads', downloads.length === 3, downloads.join(', '));

/* 6) PDF 업로드(pdf.js 로컬 워커) — CSP 아래에서 실제 계약서 2종 */
const fixtureOld = path.join(VERIFY, 'fixtures', 'contract-old.pdf');
const fixtureNew = path.join(VERIFY, 'fixtures', 'contract-new.pdf');
if (fs.existsSync(fixtureOld) && fs.existsSync(fixtureNew)) {
  const inputs = page.locator('.drop-card input[type="file"]');
  await inputs.nth(0).setInputFiles(fixtureOld);
  await inputs.nth(1).setInputFiles(fixtureNew);
  const ok = await waitUntil(async () => {
    const metaTexts = await page.locator('.drop-card .file-meta').allInnerTexts();
    return metaTexts.length === 2 && metaTexts.every((t) => t.includes('로컬 추출 완료'));
  }, 15000);
  const metaTexts = await page.locator('.drop-card .file-meta').allInnerTexts();
  check('PDF extraction completed in browser', ok, metaTexts.map(norm).join(' | '));
  const perf = norm(await page.locator('.perf-badge').innerText());
  check('PDF upload switches to user document', perf.includes('사용자 비교 문서'), perf);
  const diffText = norm(await page.locator('.diff-shell').innerText());
  check('PDF text diff shows new amount', diffText.includes('11,000,000') && diffText.includes('12,000,000'), diffText.slice(0, 120));
  const riskTitle = norm(await page.locator('.risk-card-title').innerText());
  check('PDF diff risk detected', /건/.test(riskTitle) && !/0건/.test(riskTitle), riskTitle);
  const workerReq = requests.find((r) => r.url.includes('pdf.worker'));
  check('pdf.worker loaded same-origin', Boolean(workerReq) && workerReq.url.startsWith(ORIGIN), workerReq?.url || 'no worker request');
} else {
  check('PDF fixtures present', false, 'verify/fixtures/*.pdf missing');
}

/* 7) 네트워크: 외부 요청 0, 실패 요청 0 */
const external = requests.filter((r) => !r.url.startsWith(ORIGIN) && !r.url.startsWith('blob:') && !r.url.startsWith('data:'));
check('external network requests = 0', external.length === 0, external.map((r) => r.url).join(', '));
check('failed requests = 0', failedRequests.length === 0, failedRequests.join(', '));
check('console errors = 0', consoleErrors.length === 0, consoleErrors.join(' | '));
check('page errors = 0', pageErrors.length === 0, pageErrors.join(' | '));

const overflow = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
check('desktop no horizontal overflow', overflow.sw <= overflow.cw, JSON.stringify(overflow));

const report = {
  base: BASE,
  time: new Date().toISOString(),
  failures,
  passed: checks.filter((c) => c.ok).length,
  total: checks.length,
  checks,
  consoleErrors,
  consoleWarnings,
  pageErrors,
  failedRequests,
  externalRequests: external.map((r) => r.url),
  requestCount: requests.length,
  requestHosts: [...new Set(requests.map((r) => { try { return new URL(r.url).origin; } catch { return r.url; } }))],
  headers,
  sampleChecks,
  exports: downloads,
};
fs.writeFileSync(path.join(VERIFY, 'verify-report.json'), JSON.stringify(report, null, 2));

await ctx.close();
await browser.close();
console.log(`\n${report.passed}/${report.total} passed, failures=${failures}`);
process.exit(failures > 0 ? 1 : 0);
