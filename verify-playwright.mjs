import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const DIST_DIR = path.resolve('dist');
const SCREENSHOT_DIR = path.resolve('screenshots');
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
};

const CSP =
  "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'";

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      let filePath = path.join(DIST_DIR, urlPath === '/' ? 'index.html' : urlPath);
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(DIST_DIR, 'index.html');
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Content-Security-Policy': CSP,
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'no-referrer',
      });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

const results = {
  consoleErrors: [],
  pageErrors: [],
  externalRequests: [],
  checks: {},
  screenshots: [],
};

const { server, url } = await startServer();
let browser;

try {
  browser = await chromium.launch({
    
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  });

  // 1. Desktop 1280x800
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    acceptDownloads: true,
  });
  const page = await context.newPage();

  page.on('console', (msg) => {
    if (msg.type() === 'error') results.consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => {
    results.pageErrors.push(String(err));
  });
  page.on('request', (req) => {
    const rUrl = req.url();
    if (!rUrl.startsWith(url) && !rUrl.startsWith('blob:') && !rUrl.startsWith('data:')) {
      results.externalRequests.push(rUrl);
    }
  });

  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForSelector('.risk-card');

  const desktopOverflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  results.checks.desktopOverflow = desktopOverflow;

  // Capture desktop inline fullPage screenshot
  const desktopInlinePath = path.join(SCREENSHOT_DIR, 'desktop-inline.png');
  await page.screenshot({ path: desktopInlinePath, fullPage: true });
  results.screenshots.push(desktopInlinePath);

  // Test all 3 samples
  const sampleNames = ['프리랜서 용역 계약서', '웹 개발 견적서', '사무실 임대차 계약서'];
  results.checks.samples = {};
  for (const name of sampleNames) {
    await page.getByRole('button', { name }).click();
    await page.waitForTimeout(100);
    const activeDocText = await page.locator('.perf-badge').innerText();
    const riskHeader = await page.locator('.risk-card-title').innerText();
    results.checks.samples[name] = { activeDocText, riskHeader };
  }

  // Test filter toggles
  await page.getByRole('button', { name: '전체 보기' }).click();
  const allCount = await page.locator('.inline-row').count();
  await page.getByRole('button', { name: '변경된 문장만 보기' }).click();
  const changedCount = await page.locator('.inline-row').count();
  await page.getByRole('button', { name: '금액·날짜·독소조항만 보기' }).click();
  const riskCount = await page.locator('.inline-row').count();
  await page.getByRole('button', { name: '전체 보기' }).click();
  results.checks.filters = { allCount, changedCount, riskCount };

  // Test navigation buttons & keyboard shortcuts
  const beforeCounter = await page.locator('.nav-counter').innerText();
  await page.getByRole('button', { name: '다음 변경' }).click();
  const afterNextBtn = await page.locator('.nav-counter').innerText();
  await page.keyboard.press('j');
  const afterJKey = await page.locator('.nav-counter').innerText();
  await page.keyboard.press('k');
  const afterKKey = await page.locator('.nav-counter').innerText();
  results.checks.navigation = { beforeCounter, afterNextBtn, afterJKey, afterKKey };

  // Test Side-by-Side view
  await page.getByRole('button', { name: '나란히 보기' }).click();
  await page.waitForSelector('.sbs-grid');
  const sbsPanes = await page.locator('.sbs-pane').count();
  results.checks.sideBySidePanes = sbsPanes;

  // Scroll to diff viewer and capture Side-by-Side screenshot
  await page.locator('.diff-shell').scrollIntoViewIfNeeded();
  const desktopSbsPath = path.join(SCREENSHOT_DIR, 'desktop-side-by-side.png');
  await page.screenshot({ path: desktopSbsPath, fullPage: false });
  results.screenshots.push(desktopSbsPath);

  // Switch back to Inline for exports
  await page.getByRole('button', { name: '통합 보기' }).click();

  // Test export buttons (HTML/PDF, CSV, MD)
  const downloads = [];
  for (const btnName of ['HTML/PDF', 'CSV', 'MD']) {
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: btnName }).click(),
    ]);
    downloads.push(download.suggestedFilename());
  }
  results.checks.exports = downloads;

  await context.close();

  // 2. Mobile 390x844
  const mobileContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  const mobilePage = await mobileContext.newPage();
  mobilePage.on('console', (msg) => {
    if (msg.type() === 'error') results.consoleErrors.push(`[mobile] ${msg.text()}`);
  });
  mobilePage.on('pageerror', (err) => {
    results.pageErrors.push(`[mobile] ${String(err)}`);
  });

  await mobilePage.goto(url, { waitUntil: 'networkidle' });
  await mobilePage.waitForSelector('.risk-card');

  const mobileOverflow = await mobilePage.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  results.checks.mobileOverflow = mobileOverflow;

  const mobileInlinePath = path.join(SCREENSHOT_DIR, 'mobile-inline.png');
  await mobilePage.screenshot({ path: mobileInlinePath, fullPage: true });
  results.screenshots.push(mobileInlinePath);

  await mobileContext.close();
} finally {
  if (browser) await browser.close();
  server.close();
}

console.log(JSON.stringify(results, null, 2));

const hasFailure =
  results.consoleErrors.length > 0 ||
  results.pageErrors.length > 0 ||
  results.externalRequests.length > 0 ||
  results.checks.desktopOverflow.scrollWidth > results.checks.desktopOverflow.clientWidth ||
  results.checks.mobileOverflow.scrollWidth > results.checks.mobileOverflow.clientWidth ||
  results.checks.exports.length !== 3;

process.exit(hasFailure ? 1 : 0);
