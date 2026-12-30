import { useRef, useState } from 'react';
import type { DragEvent, ChangeEvent } from 'react';
import { FileText, Upload, X } from 'lucide-react';
import { extractTextFromPdf } from '../lib/pdf';

interface DropZoneCardProps {
  side: 'old' | 'new';
  title: string;
  label: string;
  value: string;
  onChangeText: (text: string, label: string) => void;
}

export function DropZoneCard({ side, title, label, value, onChangeText }: DropZoneCardProps) {
  const [inputMode, setInputMode] = useState<'pdf' | 'text'>('pdf');
  const [isDragging, setIsDragging] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [metaText, setMetaText] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File) => {
    setError(null);
    const lowerName = file.name.toLowerCase();
    const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');
    const isText = file.type.startsWith('text/') || lowerName.endsWith('.txt') || lowerName.endsWith('.md');

    if (!isPdf && !isText) {
      setError('PDF 또는 텍스트(.txt/.md) 파일만 업로드할 수 있습니다.');
      return;
    }

    setIsExtracting(true);
    try {
      if (isPdf) {
        const result = await extractTextFromPdf(file);
        if (!result.text.trim()) {
          setError('텍스트를 추출할 수 없습니다. 스캔 이미지 PDF인 경우 텍스트 붙여넣기 탭을 이용해 주세요.');
        } else {
          onChangeText(result.text, result.fileName);
          setMetaText(`${result.pageCount}페이지 · ${result.elapsedMs}ms 로컬 추출 완료`);
        }
      } else {
        const text = await file.text();
        onChangeText(text, file.name);
        setMetaText(`${text.length.toLocaleString()}자 로컬 로드 완료`);
      }
    } catch {
      setError('파일을 읽는 중 오류가 발생했습니다. 암호화된 PDF인지 확인해 주세요.');
    } finally {
      setIsExtracting(false);
    }
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleFile(file);
    }
  };

  const onFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleFile(file);
    }
    e.target.value = '';
  };

  return (
    <section
      className={`drop-card ${isDragging ? 'dragging' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={onDrop}
      aria-label={title}
    >
      <div className="drop-header">
        <div className="drop-title-wrap">
          <span className={`version-dot ${side}`} aria-hidden="true" />
          <h2 className="drop-title">{title}</h2>
        </div>
        <div className="mode-tabs" role="tablist" aria-label={`${title} 입력 방식`}>
          <button
            type="button"
            role="tab"
            aria-selected={inputMode === 'pdf'}
            className={`mode-tab ${inputMode === 'pdf' ? 'active' : ''}`}
            onClick={() => setInputMode('pdf')}
          >
            PDF 업로드
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={inputMode === 'text'}
            className={`mode-tab ${inputMode === 'text' ? 'active' : ''}`}
            onClick={() => setInputMode('text')}
          >
            텍스트 직접 입력
          </button>
        </div>
      </div>

      {inputMode === 'pdf' ? (
        <>
          <div
            className="drop-zone"
            role="button"
            tabIndex={0}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
          >
            <Upload size={22} color="#475569" aria-hidden="true" />
            <p className="drop-zone-title">
              {isExtracting
                ? '브라우저 메모리에서 텍스트 추출 중...'
                : 'PDF 파일을 끌어다 놓거나 클릭하여 선택'}
            </p>
            <p className="drop-zone-sub">외부 서버 전송 없음 · 로컬에서만 즉시 처리</p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.txt,.md,application/pdf,text/plain"
              className="sr-only"
              onChange={onFileInputChange}
            />
          </div>

          {(label || value) && (
            <div className="file-meta">
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                <FileText size={14} aria-hidden="true" />
                <span className="file-meta-name">{label || '입력된 문서'}</span>
                {metaText && <span>· {metaText}</span>}
              </div>
              <button
                type="button"
                aria-label={`${title} 내용 비우기`}
                onClick={() => {
                  onChangeText('', side === 'old' ? '원본 문서' : '수정본 문서');
                  setMetaText(null);
                  setError(null);
                }}
                style={{
                  border: 'none',
                  background: 'transparent',
                  cursor: 'pointer',
                  color: '#64748b',
                  display: 'inline-flex',
                  padding: 2,
                }}
              >
                <X size={14} />
              </button>
            </div>
          )}
        </>
      ) : (
        <textarea
          className="text-input-area"
          value={value}
          onChange={(e) => onChangeText(e.target.value, side === 'old' ? '직접 입력(원본)' : '직접 입력(수정본)')}
          placeholder={
            side === 'old'
              ? '구버전 계약서·견적서 텍스트를 붙여넣으세요.'
              : '신버전 계약서·견적서 텍스트를 붙여넣으세요.'
          }
          aria-label={`${title} 텍스트 입력`}
        />
      )}

      {error && (
        <p className="drop-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
