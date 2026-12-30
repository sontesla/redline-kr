import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  FileCode2,
  FileSpreadsheet,
  GitCompare,
  Lock,
  Printer,
  ShieldCheck,
  WifiOff,
  Zap,
} from 'lucide-react';
import { SAMPLE_DOCUMENTS } from './data/samples';
import { compareDocuments } from './lib/diff';
import { analyzeRisks } from './lib/risk';
import {
  downloadCsvReport,
  downloadMarkdownReport,
  downloadPrintableHtmlReport,
} from './lib/export';
import { DropZoneCard } from './components/DropZoneCard';
import { RiskSummaryCard } from './components/RiskSummaryCard';
import { DiffViewer, type ViewMode } from './components/DiffViewer';
import { PricingSection } from './components/PricingSection';

type FilterMode = 'all' | 'changed' | 'risk';

export default function App() {
  const initialSample = SAMPLE_DOCUMENTS[0];

  const [activeSampleId, setActiveSampleId] = useState<string | null>(initialSample.id);
  const [docTitle, setDocTitle] = useState<string>(initialSample.title);
  const [oldLabel, setOldLabel] = useState<string>(initialSample.oldLabel);
  const [newLabel, setNewLabel] = useState<string>(initialSample.newLabel);
  const [oldText, setOldText] = useState<string>(initialSample.oldText);
  const [newText, setNewText] = useState<string>(initialSample.newText);

  const [viewMode, setViewMode] = useState<ViewMode>('inline');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [currentChangeIdx, setCurrentChangeIdx] = useState<number>(0);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const diffResult = useMemo(() => compareDocuments(oldText, newText), [oldText, newText]);
  const riskMap = useMemo(() => analyzeRisks(diffResult.rows), [diffResult.rows]);

  const changedRows = useMemo(
    () => diffResult.rows.filter((r) => r.isChanged),
    [diffResult.rows]
  );

  const visibleRows = useMemo(() => {
    if (filterMode === 'changed') return changedRows;
    if (filterMode === 'risk') return diffResult.rows.filter((r) => Boolean(riskMap.byRowId[r.id]));
    return diffResult.rows;
  }, [diffResult.rows, changedRows, filterMode, riskMap.byRowId]);

  const activeRow =
    changedRows.length > 0
      ? changedRows[Math.min(currentChangeIdx, changedRows.length - 1)]
      : null;

  const scrollToRow = useCallback((rowId: string) => {
    requestAnimationFrame(() => {
      const el = document.getElementById(`diff-${rowId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
  }, []);

  const jumpToChange = useCallback(
    (delta: number) => {
      if (changedRows.length === 0) return;
      setCurrentChangeIdx((prev) => {
        const next = (prev + delta + changedRows.length) % changedRows.length;
        const target = changedRows[next];
        if (target) scrollToRow(target.id);
        return next;
      });
    },
    [changedRows, scrollToRow]
  );

  const handleLoadSample = (sampleId: string) => {
    const sample = SAMPLE_DOCUMENTS.find((s) => s.id === sampleId);
    if (!sample) return;
    setActiveSampleId(sample.id);
    setDocTitle(sample.title);
    setOldLabel(sample.oldLabel);
    setNewLabel(sample.newLabel);
    setOldText(sample.oldText);
    setNewText(sample.newText);
    setCurrentChangeIdx(0);
    setFilterMode('all');
    setExportNotice(null);
  };

  // Keyboard shortcuts: J / ArrowDown = next change, K / ArrowUp = previous change
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        target?.isContentEditable
      ) {
        return;
      }

      if (e.key === 'j' || e.key === 'J' || e.key === 'ArrowDown') {
        e.preventDefault();
        jumpToChange(1);
      } else if (e.key === 'k' || e.key === 'K' || e.key === 'ArrowUp') {
        e.preventDefault();
        jumpToChange(-1);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [jumpToChange]);

  const showNotice = (msg: string) => {
    setExportNotice(msg);
    setTimeout(() => setExportNotice(null), 2500);
  };

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="container header-inner">
          <a href="#top" className="brand">
            <img src="/logo.svg" alt="레드라인(RedlineKR) 로고" width={34} height={34} />
            <div>
              <div className="brand-title">레드라인(RedlineKR)</div>
              <div className="brand-sub">Zero-Upload PDF Diff</div>
            </div>
          </a>

          <div className="header-trust" aria-label="보안 안내">
            <ShieldCheck size={14} aria-hidden="true" />
            외부 서버 전송 0바이트 · 오프라인 동작 · 브라우저 메모리에서만 처리
          </div>

          <nav className="header-nav" aria-label="주요 메뉴">
            <a href="#security" className="nav-link">
              보안
            </a>
            <a href="#pricing" className="nav-link">
              요금제
            </a>
          </nav>
        </div>
      </header>

      <main id="top" className="main-content">
        <div className="container">
          <section className="hero">
            <div className="trust-pill-mobile">
              <ShieldCheck size={13} aria-hidden="true" />
              외부 서버 전송 0바이트 · 브라우저 메모리에서만 처리
            </div>
            <h1>계약서·견적서 PDF 변경점, 서버 업로드 없이 1초 만에 비교</h1>
            <p>
              구버전과 수정본의 삭제(빨강 취소선)·추가(초록 밑줄) 내용은 물론, 금액·부가세·지급기한·독소조항
              변경을 브라우저 안에서 즉시 탐지합니다.
            </p>

            <div className="sample-bar" aria-label="샘플 계약서 빠른 실행">
              <span className="sample-label">샘플 바로 비교:</span>
              {SAMPLE_DOCUMENTS.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  className={`sample-btn ${activeSampleId === sample.id ? 'active' : ''}`}
                  onClick={() => handleLoadSample(sample.id)}
                >
                  {sample.title}
                </button>
              ))}
            </div>
          </section>

          <section className="input-grid" aria-label="문서 업로드 영역">
            <DropZoneCard
              side="old"
              title="원본 (구버전 PDF 또는 텍스트)"
              label={oldLabel}
              value={oldText}
              onChangeText={(text, label) => {
                setActiveSampleId(null);
                setDocTitle('사용자 비교 문서');
                setOldText(text);
                setOldLabel(label);
                setCurrentChangeIdx(0);
              }}
            />
            <DropZoneCard
              side="new"
              title="수정본 (신버전 PDF 또는 텍스트)"
              label={newLabel}
              value={newText}
              onChangeText={(text, label) => {
                setActiveSampleId(null);
                setDocTitle('사용자 비교 문서');
                setNewText(text);
                setNewLabel(label);
                setCurrentChangeIdx(0);
              }}
            />
          </section>

          <div className="compare-action-row">
            <div className="perf-badge tabular-nums">
              <GitCompare size={15} aria-hidden="true" />
              <span>
                현재 문서: <strong>{docTitle}</strong> · 비교 소요 시간{' '}
                <strong>{diffResult.durationMs}ms</strong>
              </span>
            </div>
            <span className="shortcut-hint">
              단축키: <kbd>J</kbd>/<kbd>↓</kbd> 다음 변경 · <kbd>K</kbd>/<kbd>↑</kbd> 이전 변경
            </span>
          </div>

          <RiskSummaryCard
            riskMap={riskMap}
            onJumpToRow={(rowId, changeIndex) => {
              setCurrentChangeIdx(changeIndex);
              if (filterMode === 'risk' && !riskMap.byRowId[rowId]) {
                setFilterMode('all');
              }
              scrollToRow(rowId);
            }}
          />

          <section className="kpi-grid" aria-label="비교 요약 지표">
            <div className="kpi-card">
              <div className="kpi-label">총 변경 건수</div>
              <div className="kpi-value tabular-nums">{diffResult.stats.totalChanges}건</div>
              <div className="kpi-sub tabular-nums">유지 {diffResult.stats.unchangedLines}줄</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">추가 (+단어)</div>
              <div className="kpi-value add tabular-nums">+{diffResult.stats.addedWords}</div>
              <div className="kpi-sub">신규·수정 추가</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">삭제 (-단어)</div>
              <div className="kpi-value del tabular-nums">-{diffResult.stats.removedWords}</div>
              <div className="kpi-sub">원본 삭제·대체</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">고위험 변경(금액/날짜/조항)</div>
              <div className="kpi-value risk tabular-nums">{riskMap.counts.total}건</div>
              <div className="kpi-sub tabular-nums">
                금액 {riskMap.counts.amount} · 날짜 {riskMap.counts.date} · 조항{' '}
                {riskMap.counts.clause}
              </div>
            </div>
          </section>

          <section className="toolbar" aria-label="비교 도구 모음">
            <div className="toolbar-group">
              <div className="segmented" role="group" aria-label="보기 모드 전환">
                <button
                  type="button"
                  className={`seg-btn ${viewMode === 'inline' ? 'active' : ''}`}
                  onClick={() => setViewMode('inline')}
                >
                  통합 보기
                </button>
                <button
                  type="button"
                  className={`seg-btn ${viewMode === 'side-by-side' ? 'active' : ''}`}
                  onClick={() => setViewMode('side-by-side')}
                >
                  나란히 보기
                </button>
              </div>

              <div className="segmented" role="group" aria-label="필터 전환">
                <button
                  type="button"
                  className={`seg-btn ${filterMode === 'all' ? 'active' : ''}`}
                  onClick={() => setFilterMode('all')}
                >
                  전체 보기
                </button>
                <button
                  type="button"
                  className={`seg-btn ${filterMode === 'changed' ? 'active' : ''}`}
                  onClick={() => setFilterMode('changed')}
                >
                  변경된 문장만 보기
                </button>
                <button
                  type="button"
                  className={`seg-btn ${filterMode === 'risk' ? 'active' : ''}`}
                  onClick={() => setFilterMode('risk')}
                >
                  금액·날짜·독소조항만 보기
                </button>
              </div>
            </div>

            <div className="toolbar-group">
              <button
                type="button"
                className="btn-secondary"
                disabled={changedRows.length === 0}
                onClick={() => jumpToChange(-1)}
              >
                <ChevronUp size={14} aria-hidden="true" />
                이전 변경
              </button>
              <span className="nav-counter tabular-nums">
                {changedRows.length === 0
                  ? '0 / 0'
                  : `${Math.min(currentChangeIdx + 1, changedRows.length)} / ${changedRows.length}`}
              </span>
              <button
                type="button"
                className="btn-secondary"
                disabled={changedRows.length === 0}
                onClick={() => jumpToChange(1)}
              >
                다음 변경
                <ChevronDown size={14} aria-hidden="true" />
              </button>

              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  downloadPrintableHtmlReport(docTitle, oldLabel, newLabel, diffResult, riskMap);
                  showNotice('HTML 인쇄용 리포트를 다운로드했습니다.');
                }}
              >
                <Printer size={14} aria-hidden="true" />
                HTML/PDF
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  downloadCsvReport(diffResult, riskMap);
                  showNotice('CSV 파일을 다운로드했습니다.');
                }}
              >
                <FileSpreadsheet size={14} aria-hidden="true" />
                CSV
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  downloadMarkdownReport(docTitle, oldLabel, newLabel, diffResult, riskMap);
                  showNotice('Markdown 요약을 다운로드했습니다.');
                }}
              >
                <FileCode2 size={14} aria-hidden="true" />
                MD
              </button>
            </div>
          </section>

          {exportNotice && (
            <div
              role="status"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                marginBottom: 12,
                padding: '7px 12px',
                borderRadius: 8,
                background: '#ecfdf5',
                border: '1px solid #a7f3d0',
                color: '#047857',
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              <Download size={14} aria-hidden="true" />
              {exportNotice}
            </div>
          )}

          <DiffViewer
            rows={visibleRows}
            viewMode={viewMode}
            riskMap={riskMap}
            activeRowId={activeRow?.id ?? null}
            oldLabel={oldLabel}
            newLabel={newLabel}
          />

          <section id="security" className="section-block" aria-label="보안 및 아키텍처">
            <h2 className="section-heading">왜 기업·법무 담당자가 안심하고 쓸 수 있을까요?</h2>
            <p className="section-sub">
              외부 서버 전송 0바이트 · 오프라인 동작 · 브라우저 메모리에서만 처리
            </p>

            <div className="trust-grid">
              <div className="trust-card">
                <Lock size={20} color="#059669" aria-hidden="true" />
                <h3>Zero-Upload 로컬 엔진</h3>
                <p>
                  PDF 텍스트 추출(pdf.js 로컬 워커)과 diff 계산이 전부 브라우저 메모리에서 실행되어
                  계약서 내용이 외부로 전송되지 않습니다.
                </p>
              </div>
              <div className="trust-card">
                <WifiOff size={20} color="#0f172a" aria-hidden="true" />
                <h3>오프라인·CSP 보안 헤더</h3>
                <p>
                  엄격한 Content-Security-Policy로 외부 API·CDN 호출을 차단하여 사내 보안 환경에서도
                  안전하게 동작합니다.
                </p>
              </div>
              <div className="trust-card">
                <Zap size={20} color="#d97706" aria-hidden="true" />
                <h3>1초 미만 즉시 분석</h3>
                <p>
                  서버 대기 시간 없이 업로드 즉시 한국어 어절·숫자 단위로 변경점을 추출하고 독소조항을
                  분류합니다.
                </p>
              </div>
            </div>
          </section>

          <PricingSection />
        </div>
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <span className="footer-brand">
            <img src="/logo.svg" alt="" aria-hidden="true" width={22} height={22} />
            <span>© 2026 레드라인(RedlineKR) — Zero-Upload PDF Diff</span>
          </span>
          <span>외부 서버 전송 0바이트 · 브라우저 메모리에서만 처리</span>
        </div>
      </footer>
    </div>
  );
}
