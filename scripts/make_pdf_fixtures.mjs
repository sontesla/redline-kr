/**
 * PDF 업로드 검증용 샘플 계약서 2종(구버전/수정본)을 브라우저 인쇄 PDF로 생성.
 * 결과: verify/fixtures/contract-old.pdf, contract-new.pdf
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(here, '..', 'verify', 'fixtures');
fs.mkdirSync(outDir, { recursive: true });

const PAGE = (lines) => `<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>
body{font-family:-apple-system,'Apple SD Gothic Neo','Noto Sans CJK KR',sans-serif;padding:48px;font-size:15px;line-height:2;color:#0f172a}
h1{font-size:22px;margin:0 0 24px}
p{margin:0 0 14px}
</style></head><body><h1>프리랜서 소프트웨어 개발 용역 계약서</h1>${lines.map((l) => `<p>${l}</p>`).join('')}</body></html>`;

const OLD = [
  '제1조 (목적) 본 계약은 프리랜서 소프트웨어 개발 용역에 관한 조건을 정한다.',
  '제2조 (용역 대금) 총 용역 대금은 금 12,000,000원(부가세 포함)으로 한다.',
  '제3조 (지급 기한) 검수 완료 후 15일 이내 지급한다.',
  '제4조 (비밀유지) 계약 종료 후 60일 이내 비밀유지를 준수한다.',
];
const NEW = [
  '제1조 (목적) 본 계약은 프리랜서 소프트웨어 개발 용역에 관한 조건을 정한다.',
  '제2조 (용역 대금) 총 용역 대금은 금 11,000,000원(부가세 별도)으로 한다.',
  '제3조 (지급 기한) 검수 완료 후 45일 이내 지급한다.',
  '제4조 (비밀유지) 계약 종료 후 180일 이내 비밀유지를 준수한다.',
];

const browser = await chromium.launch({ args: ['--no-sandbox'] });
const ctx = await browser.newContext({ locale: 'ko-KR' });
const page = await ctx.newPage();
for (const [name, lines] of [
  ['contract-old.pdf', OLD],
  ['contract-new.pdf', NEW],
]) {
  await page.setContent(PAGE(lines), { waitUntil: 'load' });
  await page.pdf({
    path: path.join(outDir, name),
    format: 'A4',
    printBackground: true,
    margin: { top: '20mm', bottom: '20mm', left: '18mm', right: '18mm' },
  });
  console.log('wrote', path.join(outDir, name));
}
await browser.close();
