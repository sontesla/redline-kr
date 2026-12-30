import type { DiffRow } from './diff';

export type RiskCategory = 'amount' | 'date' | 'clause';
export type RiskSeverity = 'critical' | 'high' | 'medium';

export interface RiskFinding {
  id: string;
  rowId: string;
  rowIndex: number;
  changeIndex: number;
  categories: RiskCategory[];
  severity: RiskSeverity;
  labels: string[];
  summary: string;
  oldText: string;
  newText: string;
  matchedTerms: string[];
}

export interface RowRiskMap {
  byRowId: Record<string, RiskFinding>;
  findings: RiskFinding[];
  counts: {
    total: number;
    amount: number;
    date: number;
    clause: number;
  };
}

const AMOUNT_PATTERN =
  /(?:\d[\d,.]*\s*(?:억\s*원|억원|만\s*원|만원|천\s*원|천원|원|%)|부가가치세|부가세|VAT|별도|포함|₩\s*[\d,]+)/gi;

const DATE_PATTERN =
  /(?:\d{4}\s*[.\-/년]\s*\d{1,2}\s*[.\-/월]\s*\d{1,2}\s*일?|\d+\s*(?:영업일|일|개월|년|주|시간)|익월\s*\d+\s*일|익월\s*말일|말일|자동\s*연장)/g;

const TOXIC_KEYWORDS: Array<{ keyword: string; label: string; severity: RiskSeverity }> = [
  { keyword: '손해배상', label: '손해배상 조항', severity: 'critical' },
  { keyword: '위약금', label: '위약금 조항', severity: 'critical' },
  { keyword: '지체상금', label: '지체상금 조항', severity: 'critical' },
  { keyword: '저작권', label: '저작권/귀속 조항', severity: 'critical' },
  { keyword: '지식재산권', label: '지식재산권 조항', severity: 'critical' },
  { keyword: '자동연장', label: '자동연장 조항', severity: 'critical' },
  { keyword: '자동 연장', label: '자동연장 조항', severity: 'critical' },
  { keyword: '해지', label: '계약 해지 조항', severity: 'high' },
  { keyword: '비밀유지', label: '비밀유지 조항', severity: 'high' },
  { keyword: '관할법원', label: '관할법원 변경', severity: 'high' },
  { keyword: '전속관할', label: '전속관할 변경', severity: 'high' },
  { keyword: '면책', label: '면책 조항', severity: 'high' },
  { keyword: '원상복구', label: '원상복구 의무', severity: 'high' },
  { keyword: '일방적', label: '일방적 권한 조항', severity: 'critical' },
];

const SEVERITY_RANK: Record<RiskSeverity, number> = {
  critical: 3,
  high: 2,
  medium: 1,
};

function uniqueMatches(text: string, regex: RegExp): string[] {
  const matches = text.match(regex) ?? [];
  return Array.from(new Set(matches.map((m) => m.trim()).filter(Boolean)));
}

function normalizeForCompare(str: string): string {
  return str.replace(/\s+/g, '');
}

function hasDeltaMatches(oldText: string, newText: string, regex: RegExp): string[] {
  const oldSet = new Set(uniqueMatches(oldText, regex).map(normalizeForCompare));
  const newSet = new Set(uniqueMatches(newText, regex).map(normalizeForCompare));
  const allMatches = uniqueMatches(`${oldText} ${newText}`, regex);

  return allMatches.filter((term) => {
    const key = normalizeForCompare(term);
    return oldSet.has(key) !== newSet.has(key);
  });
}

function buildHumanSummary(
  categories: RiskCategory[],
  kind: DiffRow['kind'],
  matchedTerms: string[]
): string {
  const termHint = matchedTerms.slice(0, 3).join(', ');
  if (kind === 'removed') {
    if (categories.includes('clause')) return `조항 삭제 감지 (${termHint})`;
    if (categories.includes('amount')) return `금액 조건 삭제 (${termHint})`;
    return `일정/기간 조건 삭제 (${termHint})`;
  }
  if (kind === 'added') {
    if (categories.includes('clause')) return `신규 독소/핵심 조항 추가 (${termHint})`;
    if (categories.includes('amount')) return `신규 금액 조건 추가 (${termHint})`;
    return `신규 일정/기간 조건 추가 (${termHint})`;
  }

  const tags: string[] = [];
  if (categories.includes('amount')) tags.push('금액/VAT');
  if (categories.includes('date')) tags.push('날짜/기간');
  if (categories.includes('clause')) tags.push('핵심/독소조항');
  return `${tags.join(' · ')} 변경 (${termHint})`;
}

export function analyzeRisks(rows: DiffRow[]): RowRiskMap {
  const byRowId: Record<string, RiskFinding> = {};
  const findings: RiskFinding[] = [];
  let amountCount = 0;
  let dateCount = 0;
  let clauseCount = 0;

  for (const row of rows) {
    if (!row.isChanged || row.changeIndex === null) continue;

    const categories: RiskCategory[] = [];
    const labels: string[] = [];
    const matchedTerms: string[] = [];
    let severity: RiskSeverity = 'medium';

    const promote = (next: RiskSeverity) => {
      if (SEVERITY_RANK[next] > SEVERITY_RANK[severity]) {
        severity = next;
      }
    };

    // 1. Amount / percentage / VAT changes
    const amountDeltas = hasDeltaMatches(row.oldText, row.newText, AMOUNT_PATTERN);
    const amountAny =
      row.kind !== 'modified'
        ? uniqueMatches(`${row.oldText} ${row.newText}`, AMOUNT_PATTERN)
        : amountDeltas;

    if (amountAny.length > 0) {
      categories.push('amount');
      labels.push('금액·세율');
      matchedTerms.push(...amountAny);
      amountCount += 1;
      promote('critical');
    }

    // 2. Date / duration changes
    const dateDeltas = hasDeltaMatches(row.oldText, row.newText, DATE_PATTERN);
    const dateAny =
      row.kind !== 'modified'
        ? uniqueMatches(`${row.oldText} ${row.newText}`, DATE_PATTERN)
        : dateDeltas;

    if (dateAny.length > 0) {
      categories.push('date');
      labels.push('날짜·기간');
      matchedTerms.push(...dateAny);
      dateCount += 1;
      promote('high');
    }

    // 3. Toxic / critical legal clause keywords
    const combinedText = `${row.oldText} ${row.newText}`;
    const matchedKeywords: string[] = [];
    for (const item of TOXIC_KEYWORDS) {
      if (combinedText.includes(item.keyword)) {
        matchedKeywords.push(item.keyword);
        if (!labels.includes(item.label)) {
          labels.push(item.label);
        }
        promote(item.severity);
      }
    }

    if (matchedKeywords.length > 0) {
      categories.push('clause');
      matchedTerms.push(...matchedKeywords);
      clauseCount += 1;
    }

    if (categories.length === 0) continue;

    const dedupTerms = Array.from(new Set(matchedTerms));
    const finding: RiskFinding = {
      id: `risk-${row.id}`,
      rowId: row.id,
      rowIndex: row.index,
      changeIndex: row.changeIndex,
      categories,
      severity,
      labels: Array.from(new Set(labels)),
      summary: buildHumanSummary(categories, row.kind, dedupTerms),
      oldText: row.oldText,
      newText: row.newText,
      matchedTerms: dedupTerms,
    };

    byRowId[row.id] = finding;
    findings.push(finding);
  }

  findings.sort((a, b) => {
    const rankDiff = SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity];
    if (rankDiff !== 0) return rankDiff;
    return a.rowIndex - b.rowIndex;
  });

  return {
    byRowId,
    findings,
    counts: {
      total: findings.length,
      amount: amountCount,
      date: dateCount,
      clause: clauseCount,
    },
  };
}
