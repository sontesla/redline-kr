import { useRef } from 'react';
import { AlertTriangle } from 'lucide-react';
import type { DiffRow, InlineToken } from '../lib/diff';
import type { RowRiskMap } from '../lib/risk';

export type ViewMode = 'inline' | 'side-by-side';

interface DiffViewerProps {
  rows: DiffRow[];
  viewMode: ViewMode;
  riskMap: RowRiskMap;
  activeRowId: string | null;
  oldLabel: string;
  newLabel: string;
}

function renderTokens(tokens: InlineToken[]) {
  return tokens.map((token, idx) => {
    if (token.removed) {
      return (
        <del key={idx} className="diff-del">
          {token.value}
        </del>
      );
    }
    if (token.added) {
      return (
        <ins key={idx} className="diff-add">
          {token.value}
        </ins>
      );
    }
    return <span key={idx}>{token.value}</span>;
  });
}

export function DiffViewer({
  rows,
  viewMode,
  riskMap,
  activeRowId,
  oldLabel,
  newLabel,
}: DiffViewerProps) {
  const leftPaneRef = useRef<HTMLDivElement>(null);
  const rightPaneRef = useRef<HTMLDivElement>(null);
  const syncingRef = useRef<'left' | 'right' | null>(null);

  const syncScroll = (source: 'left' | 'right') => {
    if (syncingRef.current && syncingRef.current !== source) return;
    const from = source === 'left' ? leftPaneRef.current : rightPaneRef.current;
    const to = source === 'left' ? rightPaneRef.current : leftPaneRef.current;
    if (!from || !to) return;

    syncingRef.current = source;
    to.scrollTop = from.scrollTop;
    to.scrollLeft = from.scrollLeft;
    requestAnimationFrame(() => {
      syncingRef.current = null;
    });
  };

  if (rows.length === 0) {
    return (
      <div className="diff-shell">
        <div className="diff-empty">
          현재 필터 조건에 해당하는 문장이 없습니다. 필터를 변경하거나 샘플 계약을 불러와 보세요.
        </div>
      </div>
    );
  }

  return (
    <div className="diff-shell">
      <div className="diff-shell-header">
        <span>
          {viewMode === 'inline'
            ? '통합 보기 (Inline Redline)'
            : '나란히 보기 (Side-by-Side · 스크롤 동기화)'}
        </span>
        <span className="tabular-nums">표시 문장 {rows.length}줄</span>
      </div>

      {viewMode === 'inline' ? (
        <div className="inline-diff-list" role="region" aria-label="통합 비교 결과">
          {rows.map((row) => {
            const risk = riskMap.byRowId[row.id];
            const isActive = activeRowId === row.id;
            return (
              <div
                key={row.id}
                id={`diff-${row.id}`}
                data-change-index={row.changeIndex ?? undefined}
                className={`inline-row ${row.isChanged ? 'changed' : ''} ${
                  risk ? 'risk-row' : ''
                } ${isActive ? 'active-change' : ''}`}
              >
                <span className="line-num tabular-nums">{row.oldLineNum ?? ''}</span>
                <span className="line-num tabular-nums">{row.newLineNum ?? ''}</span>
                <div className="diff-text">
                  {row.inlineParts.length > 0 ? renderTokens(row.inlineParts) : '\u00A0'}
                  {risk && (
                    <div>
                      <span className="row-risk-badge-mobile">
                        <AlertTriangle size={11} style={{ marginRight: 3 }} />
                        {risk.labels[0]}
                      </span>
                    </div>
                  )}
                </div>
                {risk ? (
                  <span className="row-risk-badge">
                    <AlertTriangle size={11} />
                    {risk.labels[0]}
                  </span>
                ) : (
                  <span aria-hidden="true" />
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="sbs-grid" role="region" aria-label="나란히 비교 결과">
          <div
            ref={leftPaneRef}
            className="sbs-pane"
            onScroll={() => syncScroll('left')}
          >
            <div className="sbs-pane-title" style={{ color: '#b91c1c' }}>
              원본 · {oldLabel}
            </div>
            {rows.map((row) => {
              const isActive = activeRowId === row.id;
              return (
                <div
                  key={`left-${row.id}`}
                  id={`diff-${row.id}`}
                  className={`sbs-row ${
                    row.kind === 'removed' || row.kind === 'modified' ? 'removed-side' : ''
                  } ${isActive ? 'active-change' : ''}`}
                >
                  <span className="line-num tabular-nums">{row.oldLineNum ?? ''}</span>
                  <div className="diff-text">
                    {row.oldParts.length > 0 ? renderTokens(row.oldParts) : '\u00A0'}
                  </div>
                </div>
              );
            })}
          </div>

          <div
            ref={rightPaneRef}
            className="sbs-pane"
            onScroll={() => syncScroll('right')}
          >
            <div className="sbs-pane-title" style={{ color: '#047857' }}>
              수정본 · {newLabel}
            </div>
            {rows.map((row) => {
              const isActive = activeRowId === row.id;
              return (
                <div
                  key={`right-${row.id}`}
                  className={`sbs-row ${
                    row.kind === 'added' || row.kind === 'modified' ? 'added-side' : ''
                  } ${isActive ? 'active-change' : ''}`}
                >
                  <span className="line-num tabular-nums">{row.newLineNum ?? ''}</span>
                  <div className="diff-text">
                    {row.newParts.length > 0 ? renderTokens(row.newParts) : '\u00A0'}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
