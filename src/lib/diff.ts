import { diffArrays, diffLines } from 'diff';

export type RowKind = 'unchanged' | 'modified' | 'added' | 'removed';

export interface InlineToken {
  value: string;
  added?: boolean;
  removed?: boolean;
}

export interface DiffRow {
  id: string;
  index: number;
  changeIndex: number | null;
  oldLineNum: number | null;
  newLineNum: number | null;
  oldText: string;
  newText: string;
  kind: RowKind;
  isChanged: boolean;
  inlineParts: InlineToken[];
  oldParts: InlineToken[];
  newParts: InlineToken[];
}

export interface DiffStats {
  totalChanges: number;
  addedWords: number;
  removedWords: number;
  changedLines: number;
  unchangedLines: number;
}

export interface DiffResult {
  rows: DiffRow[];
  stats: DiffStats;
  durationMs: number;
}

/**
 * Korean-aware tokenizer that preserves:
 * - comma-formatted numbers with units (e.g., `10,000,000원`, `30일`, `10%`)
 * - Hangul/English/number words (어절)
 * - whitespace runs and punctuation cleanly
 */
export function tokenizeKoreanText(text: string): string[] {
  if (!text) return [];
  const regex =
    /\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?|[가-힣A-Za-z]+|\s+|[^\s\d가-힣A-Za-z]+/g;
  return text.match(regex) ?? [text];
}

function countMeaningfulTokens(tokens: InlineToken[], field: 'added' | 'removed'): number {
  let count = 0;
  for (const token of tokens) {
    if (!token[field]) continue;
    const trimmed = token.value.trim();
    if (!trimmed) continue;
    // Count word-like or numeric segments; ignore isolated punctuation unless it's % or ₩
    if (/[가-힣A-Za-z0-9%₩]/.test(trimmed)) {
      count += 1;
    }
  }
  return count;
}

function normalizeLineEndings(text: string): string {
  return text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
}

function splitLinesPreserve(text: string): string[] {
  if (!text) return [];
  const normalized = normalizeLineEndings(text);
  const lines = normalized.split('\n');
  if (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop();
  }
  return lines;
}

function buildTokenDiff(oldText: string, newText: string): {
  inlineParts: InlineToken[];
  oldParts: InlineToken[];
  newParts: InlineToken[];
} {
  const oldTokens = tokenizeKoreanText(oldText);
  const newTokens = tokenizeKoreanText(newText);
  const changes = diffArrays(oldTokens, newTokens);

  const inlineParts: InlineToken[] = [];
  const oldParts: InlineToken[] = [];
  const newParts: InlineToken[] = [];

  for (const part of changes) {
    const joined = part.value.join('');
    if (!joined) continue;
    if (part.added) {
      inlineParts.push({ value: joined, added: true });
      newParts.push({ value: joined, added: true });
    } else if (part.removed) {
      inlineParts.push({ value: joined, removed: true });
      oldParts.push({ value: joined, removed: true });
    } else {
      inlineParts.push({ value: joined });
      oldParts.push({ value: joined });
      newParts.push({ value: joined });
    }
  }

  return { inlineParts, oldParts, newParts };
}

export function compareDocuments(oldRaw: string, newRaw: string): DiffResult {
  const start = typeof performance !== 'undefined' ? performance.now() : Date.now();

  const oldNormalized = normalizeLineEndings(oldRaw);
  const newNormalized = normalizeLineEndings(newRaw);

  if (!oldNormalized.trim() && !newNormalized.trim()) {
    return {
      rows: [],
      stats: {
        totalChanges: 0,
        addedWords: 0,
        removedWords: 0,
        changedLines: 0,
        unchangedLines: 0,
      },
      durationMs: 0,
    };
  }

  const lineDiffs = diffLines(
    oldNormalized.endsWith('\n') || !oldNormalized ? oldNormalized : `${oldNormalized}\n`,
    newNormalized.endsWith('\n') || !newNormalized ? newNormalized : `${newNormalized}\n`,
    { newlineIsToken: false }
  );

  const rows: DiffRow[] = [];
  let oldLineNum = 1;
  let newLineNum = 1;
  let changeCounter = 0;
  let addedWords = 0;
  let removedWords = 0;
  let unchangedLines = 0;

  let i = 0;
  while (i < lineDiffs.length) {
    const current = lineDiffs[i];
    const next = lineDiffs[i + 1];

    // Pair removed block immediately followed by added block as modified rows
    if (current.removed && next && next.added) {
      const removedLines = splitLinesPreserve(current.value);
      const addedLines = splitLinesPreserve(next.value);
      const maxLen = Math.max(removedLines.length, addedLines.length);

      for (let j = 0; j < maxLen; j++) {
        const hasOld = j < removedLines.length;
        const hasNew = j < addedLines.length;
        const oldLine = hasOld ? removedLines[j] : '';
        const newLine = hasNew ? addedLines[j] : '';

        if (hasOld && hasNew) {
          const { inlineParts, oldParts, newParts } = buildTokenDiff(oldLine, newLine);
          addedWords += countMeaningfulTokens(inlineParts, 'added');
          removedWords += countMeaningfulTokens(inlineParts, 'removed');

          rows.push({
            id: `row-${rows.length}`,
            index: rows.length,
            changeIndex: changeCounter++,
            oldLineNum: oldLineNum++,
            newLineNum: newLineNum++,
            oldText: oldLine,
            newText: newLine,
            kind: 'modified',
            isChanged: true,
            inlineParts,
            oldParts,
            newParts,
          });
        } else if (hasOld) {
          const oldTokens = tokenizeKoreanText(oldLine).map((v) => ({ value: v, removed: true }));
          removedWords += countMeaningfulTokens(oldTokens, 'removed');

          rows.push({
            id: `row-${rows.length}`,
            index: rows.length,
            changeIndex: changeCounter++,
            oldLineNum: oldLineNum++,
            newLineNum: null,
            oldText: oldLine,
            newText: '',
            kind: 'removed',
            isChanged: true,
            inlineParts: [{ value: oldLine, removed: true }],
            oldParts: [{ value: oldLine, removed: true }],
            newParts: [],
          });
        } else if (hasNew) {
          const newTokens = tokenizeKoreanText(newLine).map((v) => ({ value: v, added: true }));
          addedWords += countMeaningfulTokens(newTokens, 'added');

          rows.push({
            id: `row-${rows.length}`,
            index: rows.length,
            changeIndex: changeCounter++,
            oldLineNum: null,
            newLineNum: newLineNum++,
            oldText: '',
            newText: newLine,
            kind: 'added',
            isChanged: true,
            inlineParts: [{ value: newLine, added: true }],
            oldParts: [],
            newParts: [{ value: newLine, added: true }],
          });
        }
      }

      i += 2;
      continue;
    }

    const lines = splitLinesPreserve(current.value);

    if (current.removed) {
      for (const line of lines) {
        const oldTokens = tokenizeKoreanText(line).map((v) => ({ value: v, removed: true }));
        removedWords += countMeaningfulTokens(oldTokens, 'removed');

        rows.push({
          id: `row-${rows.length}`,
          index: rows.length,
          changeIndex: changeCounter++,
          oldLineNum: oldLineNum++,
          newLineNum: null,
          oldText: line,
          newText: '',
          kind: 'removed',
          isChanged: true,
          inlineParts: [{ value: line, removed: true }],
          oldParts: [{ value: line, removed: true }],
          newParts: [],
        });
      }
    } else if (current.added) {
      for (const line of lines) {
        const newTokens = tokenizeKoreanText(line).map((v) => ({ value: v, added: true }));
        addedWords += countMeaningfulTokens(newTokens, 'added');

        rows.push({
          id: `row-${rows.length}`,
          index: rows.length,
          changeIndex: changeCounter++,
          oldLineNum: null,
          newLineNum: newLineNum++,
          oldText: '',
          newText: line,
          kind: 'added',
          isChanged: true,
          inlineParts: [{ value: line, added: true }],
          oldParts: [],
          newParts: [{ value: line, added: true }],
        });
      }
    } else {
      for (const line of lines) {
        unchangedLines += 1;
        rows.push({
          id: `row-${rows.length}`,
          index: rows.length,
          changeIndex: null,
          oldLineNum: oldLineNum++,
          newLineNum: newLineNum++,
          oldText: line,
          newText: line,
          kind: 'unchanged',
          isChanged: false,
          inlineParts: [{ value: line }],
          oldParts: [{ value: line }],
          newParts: [{ value: line }],
        });
      }
    }

    i += 1;
  }

  const end = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const durationMs = Math.max(0, Math.round((end - start) * 10) / 10);

  return {
    rows,
    stats: {
      totalChanges: changeCounter,
      addedWords,
      removedWords,
      changedLines: changeCounter,
      unchangedLines,
    },
    durationMs,
  };
}
