import { AlertTriangle, ArrowUpRight } from 'lucide-react';
import type { RowRiskMap } from '../lib/risk';

interface RiskSummaryCardProps {
  riskMap: RowRiskMap;
  onJumpToRow: (rowId: string, changeIndex: number) => void;
}

export function RiskSummaryCard({ riskMap, onJumpToRow }: RiskSummaryCardProps) {
  if (riskMap.counts.total === 0) return null;

  return (
    <section className="risk-card" aria-label="고위험 변경 요약">
      <div className="risk-card-header">
        <h2 className="risk-card-title">
          <AlertTriangle size={18} aria-hidden="true" />
          ⚠️ 고위험 변경 요약 ({riskMap.counts.total}건)
        </h2>
        <div className="risk-breakdown tabular-nums">
          <span className="risk-chip">금액·세율 {riskMap.counts.amount}</span>
          <span className="risk-chip">날짜·기간 {riskMap.counts.date}</span>
          <span className="risk-chip">독소·핵심조항 {riskMap.counts.clause}</span>
        </div>
      </div>

      <div className="risk-list">
        {riskMap.findings.slice(0, 8).map((finding) => (
          <button
            key={finding.id}
            type="button"
            className="risk-item-btn"
            onClick={() => onJumpToRow(finding.rowId, finding.changeIndex)}
          >
            <div className="risk-item-top">
              <span className="risk-item-labels">{finding.labels.join(' · ')}</span>
              <span className="risk-item-jump">
                이동 <ArrowUpRight size={12} style={{ verticalAlign: '-2px' }} />
              </span>
            </div>
            <div className="risk-item-summary">{finding.summary}</div>
            <div className="risk-item-snippet">
              {finding.newText || finding.oldText}
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}
