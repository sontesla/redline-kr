import type { DiffResult } from './diff';
import type { RowRiskMap } from './risk';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeCsvCell(text: string): string {
  const safe = text.replace(/"/g, '""');
  return `"${safe}"`;
}

function triggerDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildMarkdownReport(
  title: string,
  oldLabel: string,
  newLabel: string,
  diffResult: DiffResult,
  riskMap: RowRiskMap
): string {
  const now = new Date().toLocaleString('ko-KR');
  const lines: string[] = [
    `# 레드라인(RedlineKR) 비교 리포트`,
    ``,
    `- **문서명**: ${title}`,
    `- **원본(구버전)**: ${oldLabel}`,
    `- **수정본(신버전)**: ${newLabel}`,
    `- **생성 일시**: ${now}`,
    `- **처리 방식**: 외부 서버 전송 0바이트 (브라우저 메모리 로컬 처리)`,
    ``,
    `## 요약 지표`,
    ``,
    `| 항목 | 수치 |`,
    `| --- | --- |`,
    `| 총 변경 건수 | ${diffResult.stats.totalChanges}건 |`,
    `| 추가 단어 | +${diffResult.stats.addedWords} |`,
    `| 삭제 단어 | -${diffResult.stats.removedWords} |`,
    `| 고위험 변경 | ${riskMap.counts.total}건 (금액 ${riskMap.counts.amount} · 날짜 ${riskMap.counts.date} · 조항 ${riskMap.counts.clause}) |`,
    ``,
  ];

  if (riskMap.findings.length > 0) {
    lines.push(`## 고위험 변경 요약`, ``);
    for (const f of riskMap.findings) {
      lines.push(`- **[${f.labels.join(', ')}]** ${f.summary}`);
      if (f.oldText) lines.push(`  - 원본: ~~${f.oldText}~~`);
      if (f.newText) lines.push(`  - 수정: **${f.newText}**`);
    }
    lines.push(``);
  }

  lines.push(`## 전체 변경 내역`, ``);
  const changedRows = diffResult.rows.filter((r) => r.isChanged);
  if (changedRows.length === 0) {
    lines.push(`변경된 내용이 없습니다.`);
  } else {
    for (const row of changedRows) {
      const risk = riskMap.byRowId[row.id];
      const badge = risk ? ` [고위험: ${risk.labels.join('/')}]` : '';
      lines.push(`### 변경 #${(row.changeIndex ?? 0) + 1}${badge}`);
      if (row.oldText) lines.push(`- 원본(L${row.oldLineNum ?? '-'}): ${row.oldText}`);
      if (row.newText) lines.push(`- 수정(L${row.newLineNum ?? '-'}): ${row.newText}`);
      lines.push(``);
    }
  }

  return lines.join('\n');
}

export function downloadMarkdownReport(
  title: string,
  oldLabel: string,
  newLabel: string,
  diffResult: DiffResult,
  riskMap: RowRiskMap
): void {
  const md = buildMarkdownReport(title, oldLabel, newLabel, diffResult, riskMap);
  triggerDownload(md, `redline-report-${Date.now()}.md`, 'text/markdown;charset=utf-8');
}

export function downloadCsvReport(diffResult: DiffResult, riskMap: RowRiskMap): void {
  const header = ['변경번호', '유형', '원본줄', '수정줄', '위험등급', '위험분류', '원본내용', '수정내용'];
  const rows = [header.map(escapeCsvCell).join(',')];

  for (const row of diffResult.rows) {
    if (!row.isChanged) continue;
    const risk = riskMap.byRowId[row.id];
    const kindLabel =
      row.kind === 'modified' ? '수정' : row.kind === 'added' ? '추가' : '삭제';
    rows.push(
      [
        String((row.changeIndex ?? 0) + 1),
        kindLabel,
        row.oldLineNum ? String(row.oldLineNum) : '-',
        row.newLineNum ? String(row.newLineNum) : '-',
        risk ? risk.severity.toUpperCase() : '일반',
        risk ? risk.labels.join(' / ') : '-',
        row.oldText,
        row.newText,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  // Add UTF-8 BOM for proper Korean rendering in Excel
  const csvContent = `\uFEFF${rows.join('\n')}`;
  triggerDownload(csvContent, `redline-diff-${Date.now()}.csv`, 'text/csv;charset=utf-8');
}

export function downloadPrintableHtmlReport(
  title: string,
  oldLabel: string,
  newLabel: string,
  diffResult: DiffResult,
  riskMap: RowRiskMap
): void {
  const now = new Date().toLocaleString('ko-KR');

  const riskItemsHtml = riskMap.findings
    .map(
      (f) => `
      <div class="risk-item">
        <div class="risk-badge">${escapeHtml(f.labels.join(' · '))}</div>
        <div class="risk-summary">${escapeHtml(f.summary)}</div>
        ${f.oldText ? `<div class="old-line">원본: ${escapeHtml(f.oldText)}</div>` : ''}
        ${f.newText ? `<div class="new-line">수정: ${escapeHtml(f.newText)}</div>` : ''}
      </div>`
    )
    .join('');

  const diffRowsHtml = diffResult.rows
    .map((row) => {
      const inlineHtml = row.inlineParts
        .map((part) => {
          const text = escapeHtml(part.value);
          if (part.removed) return `<del>${text}</del>`;
          if (part.added) return `<ins>${text}</ins>`;
          return text;
        })
        .join('');
      const risk = riskMap.byRowId[row.id];
      const rowClass = row.isChanged ? `row-changed ${risk ? 'row-risk' : ''}` : 'row-same';
      return `<tr class="${rowClass}">
        <td class="ln">${row.oldLineNum ?? ''}</td>
        <td class="ln">${row.newLineNum ?? ''}</td>
        <td class="content">${inlineHtml || '&nbsp;'}</td>
        <td class="tag">${risk ? escapeHtml(risk.labels.join(', ')) : row.isChanged ? '변경' : ''}</td>
      </tr>`;
    })
    .join('');

  const html = `<!doctype html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <title>레드라인(RedlineKR) 리포트 — ${escapeHtml(title)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif; color: #0f172a; max-width: 960px; margin: 32px auto; padding: 0 20px; line-height: 1.6; }
    header { border-bottom: 2px solid #0f172a; padding-bottom: 16px; margin-bottom: 24px; }
    h1 { margin: 0 0 8px; font-size: 24px; }
    .meta { font-size: 13px; color: #475569; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 24px; }
    .kpi { border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px; }
    .kpi-label { font-size: 12px; color: #64748b; }
    .kpi-value { font-size: 22px; font-weight: 700; font-variant-numeric: tabular-nums; }
    .risk-box { border: 1px solid #fcd34d; background: #fffbeb; border-radius: 8px; padding: 16px; margin-bottom: 24px; }
    .risk-item { border-top: 1px solid #fde68a; padding-top: 10px; margin-top: 10px; font-size: 13px; }
    .risk-item:first-child { border-top: none; padding-top: 0; margin-top: 0; }
    .risk-badge { display: inline-block; background: #d97706; color: #fff; padding: 2px 8px; border-radius: 99px; font-size: 11px; font-weight: 600; margin-bottom: 4px; }
    .old-line { color: #b91c1c; text-decoration: line-through; }
    .new-line { color: #047857; font-weight: 600; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { border-bottom: 1px solid #e2e8f0; padding: 8px; text-align: left; vertical-align: top; }
    th { background: #f8fafc; font-weight: 600; }
    .ln { width: 42px; color: #94a3b8; text-align: right; font-variant-numeric: tabular-nums; }
    .tag { width: 120px; font-size: 11px; color: #b45309; font-weight: 600; }
    .row-changed { background: #f8fafc; }
    .row-risk { background: #fffbeb; }
    del { background: #fee2e2; color: #b91c1c; text-decoration: line-through; padding: 0 2px; border-radius: 2px; }
    ins { background: #d1fae5; color: #047857; text-decoration: underline; padding: 0 2px; border-radius: 2px; }
    @media print { body { margin: 0; } }
  </style>
</head>
<body>
  <header>
    <h1>레드라인(RedlineKR) 비교 리포트</h1>
    <div class="meta">문서: ${escapeHtml(title)} · 원본: ${escapeHtml(oldLabel)} · 수정본: ${escapeHtml(newLabel)} · 생성: ${escapeHtml(now)}</div>
    <div class="meta">보안 안내: 외부 서버 전송 0바이트 · 브라우저 메모리에서만 처리</div>
  </header>
  <div class="kpis">
    <div class="kpi"><div class="kpi-label">총 변경 건수</div><div class="kpi-value">${diffResult.stats.totalChanges}건</div></div>
    <div class="kpi"><div class="kpi-label">추가 단어</div><div class="kpi-value" style="color:#059669">+${diffResult.stats.addedWords}</div></div>
    <div class="kpi"><div class="kpi-label">삭제 단어</div><div class="kpi-value" style="color:#dc2626">-${diffResult.stats.removedWords}</div></div>
    <div class="kpi"><div class="kpi-label">고위험 변경</div><div class="kpi-value" style="color:#d97706">${riskMap.counts.total}건</div></div>
  </div>
  ${
    riskMap.findings.length > 0
      ? `<section class="risk-box"><h2>고위험 변경 요약</h2>${riskItemsHtml}</section>`
      : ''
  }
  <table>
    <thead><tr><th>원본</th><th>수정</th><th>통합 비교 내용 (Redline)</th><th>비고</th></tr></thead>
    <tbody>${diffRowsHtml}</tbody>
  </table>
</body>
</html>`;

  triggerDownload(html, `redline-report-${Date.now()}.html`, 'text/html;charset=utf-8');
}
