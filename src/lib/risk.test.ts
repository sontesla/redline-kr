import { describe, expect, it } from 'vitest';
import { compareDocuments } from './diff';
import { analyzeRisks } from './risk';
import { SAMPLE_DOCUMENTS } from '../data/samples';

describe('analyzeRisks', () => {
  it('flags amount and VAT changes as critical amount risk', () => {
    const diff = compareDocuments(
      '총 견적 금액: 28,000,000원 (부가가치세 포함)',
      '총 견적 금액: 34,000,000원 (부가가치세 별도)'
    );
    const risk = analyzeRisks(diff.rows);

    expect(risk.counts.amount).toBe(1);
    expect(risk.findings[0].severity).toBe('critical');
    expect(risk.findings[0].categories).toContain('amount');
  });

  it('flags payment deadline extension (15일 -> 60일) as date risk', () => {
    const diff = compareDocuments(
      '검수 완료 후 15일 이내에 현금 지급한다.',
      '검수 완료 후 60일 이내에 현금 지급한다.'
    );
    const risk = analyzeRisks(diff.rows);

    expect(risk.counts.date).toBe(1);
    expect(risk.findings[0].categories).toContain('date');
    expect(risk.findings[0].matchedTerms).toContain('60일');
  });

  it('flags deleted late penalty / interest clause as risk', () => {
    const diff = compareDocuments(
      '지체상금 및 지연이자: 연 12% 부담\n유지 항목',
      '유지 항목'
    );
    const risk = analyzeRisks(diff.rows);

    expect(risk.counts.total).toBe(1);
    expect(risk.findings[0].categories).toContain('clause');
    expect(risk.findings[0].summary).toContain('삭제');
  });

  it('flags toxic legal keywords (저작권, 손해배상, 위약금, 비밀유지, 자동연장, 관할법원)', () => {
    const diff = compareDocuments(
      '일반 조항 내용입니다.',
      '저작권은 발주자에게 귀속되며 자동연장 및 위약금, 손해배상, 비밀유지, 관할법원 전속관할이 적용된다.'
    );
    const risk = analyzeRisks(diff.rows);

    expect(risk.counts.clause).toBe(1);
    const finding = risk.findings[0];
    expect(finding.matchedTerms).toEqual(
      expect.arrayContaining(['저작권', '자동연장', '위약금', '손해배상', '비밀유지', '관할법원'])
    );
    expect(finding.severity).toBe('critical');
  });

  it('does not flag benign wording edits without amounts, dates, or toxic terms', () => {
    const diff = compareDocuments(
      '본 문서는 초안 버전입니다.',
      '본 문서는 검토용 버전입니다.'
    );
    const risk = analyzeRisks(diff.rows);

    expect(risk.counts.total).toBe(0);
    expect(risk.findings).toHaveLength(0);
  });

  it('ignores unchanged rows even when they contain sensitive keywords', () => {
    const same = '손해배상 한도는 금 10,000,000원이며 계약 기간은 12개월이다.';
    const diff = compareDocuments(same, same);
    const risk = analyzeRisks(diff.rows);

    expect(risk.counts.total).toBe(0);
  });

  it('detects realistic trap changes in all 3 Korean sample documents', () => {
    for (const sample of SAMPLE_DOCUMENTS) {
      const diff = compareDocuments(sample.oldText, sample.newText);
      const risk = analyzeRisks(diff.rows);

      expect(diff.stats.totalChanges).toBeGreaterThanOrEqual(4);
      expect(risk.counts.total).toBeGreaterThanOrEqual(4);
      expect(risk.counts.amount).toBeGreaterThanOrEqual(1);
      expect(risk.counts.date).toBeGreaterThanOrEqual(1);
      expect(risk.counts.clause).toBeGreaterThanOrEqual(1);
    }
  });

  it('sorts findings by severity descending (critical before high)', () => {
    const diff = compareDocuments(
      '계약 기간은 1년으로 한다.\n지체상금 0.1% 부담한다.',
      '계약 기간은 2년으로 한다.\n지체상금 0.5% 부담한다.'
    );
    const risk = analyzeRisks(diff.rows);

    expect(risk.findings.length).toBe(2);
    expect(risk.findings[0].severity).toBe('critical');
  });
});
