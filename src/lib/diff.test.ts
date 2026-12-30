import { describe, expect, it } from 'vitest';
import { compareDocuments, tokenizeKoreanText } from './diff';

describe('tokenizeKoreanText', () => {
  it('preserves comma-formatted Korean currency numbers and Hangul words', () => {
    const tokens = tokenizeKoreanText('총 금액은 12,000,000원(부가세 포함)입니다.');
    expect(tokens).toContain('12,000,000');
    expect(tokens).toContain('원');
    expect(tokens).toContain('부가세');
    expect(tokens).toContain('포함');
  });

  it('preserves Korean spacing runs and particles', () => {
    const tokens = tokenizeKoreanText('검수 완료 후 15일 이내 지급한다');
    expect(tokens.join('')).toBe('검수 완료 후 15일 이내 지급한다');
    expect(tokens).toContain('15');
    expect(tokens).toContain('일');
  });
});

describe('compareDocuments', () => {
  it('returns zero changes for empty inputs', () => {
    const res = compareDocuments('', '   ');
    expect(res.rows).toHaveLength(0);
    expect(res.stats.totalChanges).toBe(0);
    expect(res.stats.addedWords).toBe(0);
    expect(res.stats.removedWords).toBe(0);
  });

  it('returns zero changes when documents are identical', () => {
    const doc = '제1조 (목적)\n본 계약은 상호 협력을 목적으로 한다.';
    const res = compareDocuments(doc, doc);
    expect(res.stats.totalChanges).toBe(0);
    expect(res.stats.unchangedLines).toBe(2);
    expect(res.rows.every((r) => !r.isChanged)).toBe(true);
  });

  it('detects amount and VAT change as modified row with precise tokens', () => {
    const oldText = '총 용역 대금은 금 12,000,000원(부가세 포함)으로 한다.';
    const newText = '총 용역 대금은 금 11,000,000원(부가세 별도)으로 한다.';
    const res = compareDocuments(oldText, newText);

    expect(res.stats.totalChanges).toBe(1);
    expect(res.rows[0].kind).toBe('modified');
    expect(res.rows[0].inlineParts.some((p) => p.removed && p.value.includes('12,000,000'))).toBe(true);
    expect(res.rows[0].inlineParts.some((p) => p.added && p.value.includes('11,000,000'))).toBe(true);
    expect(res.rows[0].inlineParts.some((p) => p.removed && p.value.includes('포함'))).toBe(true);
    expect(res.rows[0].inlineParts.some((p) => p.added && p.value.includes('별도'))).toBe(true);
  });

  it('detects purely deleted clause line', () => {
    const oldText = '제5조 (지연이자)\n발주자는 연 12% 지연이자를 부담한다.\n수급인은 납품을 성실히 수행한다.';
    const newText = '제5조 (지연이자)\n수급인은 납품을 성실히 수행한다.';
    const res = compareDocuments(oldText, newText);

    expect(res.stats.totalChanges).toBe(1);
    const removedRow = res.rows.find((r) => r.kind === 'removed');
    expect(removedRow).toBeDefined();
    expect(removedRow?.oldText).toContain('연 12% 지연이자');
    expect(res.stats.removedWords).toBeGreaterThan(0);
  });

  it('detects purely added clause line', () => {
    const oldText = '제1조 (목적)\n기본 조항';
    const newText = '제1조 (목적)\n기본 조항\n제2조 (자동연장)\n만료 6개월 전 해지 통지가 없으면 자동연장 된다.';
    const res = compareDocuments(oldText, newText);

    expect(res.stats.totalChanges).toBe(2);
    expect(res.rows.some((r) => r.kind === 'added' && r.newText.includes('자동연장'))).toBe(true);
    expect(res.stats.addedWords).toBeGreaterThan(0);
  });

  it('completes Korean contract comparison well under 1 second', () => {
    const oldDoc = Array.from({ length: 120 }, (_, i) => `제${i + 1}조 계약 금액은 10,000,000원이다.`).join('\n');
    const newDoc = Array.from({ length: 120 }, (_, i) =>
      i % 5 === 0 ? `제${i + 1}조 계약 금액은 15,000,000원(부가세 별도)이다.` : `제${i + 1}조 계약 금액은 10,000,000원이다.`
    ).join('\n');
    const res = compareDocuments(oldDoc, newDoc);

    expect(res.durationMs).toBeLessThan(1000);
    expect(res.stats.totalChanges).toBe(24);
  });
});
