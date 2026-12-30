import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

// Bundle worker locally via Vite — zero external CDN dependency
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfTextItem {
  str: string;
  transform: number[];
}

export interface PdfExtractResult {
  text: string;
  pageCount: number;
  fileName: string;
  elapsedMs: number;
}

/**
 * Extracts readable line-ordered text from a local PDF File object
 * 100% inside browser memory. Zero bytes leave the device.
 */
export async function extractTextFromPdf(file: File): Promise<PdfExtractResult> {
  const start = performance.now();
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;

  const pageTexts: string[] = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();

    const linesMap = new Map<number, Array<{ x: number; text: string }>>();

    for (const rawItem of content.items) {
      if (!('str' in rawItem) || !('transform' in rawItem)) continue;
      const item = rawItem as PdfTextItem;
      const str = item.str;
      if (!str || !str.trim()) continue;

      const x = item.transform[4] ?? 0;
      const y = Math.round((item.transform[5] ?? 0) / 3) * 3;
      const bucket = linesMap.get(y) ?? [];
      bucket.push({ x, text: str });
      linesMap.set(y, bucket);
    }

    const sortedYs = Array.from(linesMap.keys()).sort((a, b) => b - a);
    const lines = sortedYs.map((y) => {
      const items = linesMap.get(y) ?? [];
      items.sort((a, b) => a.x - b.x);
      return items
        .map((i) => i.text)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
    });

    const filteredLines = lines.filter(Boolean);
    if (filteredLines.length > 0) {
      pageTexts.push(filteredLines.join('\n'));
    }
  }

  await pdf.destroy();
  const elapsedMs = Math.max(0, Math.round(performance.now() - start));

  return {
    text: pageTexts.join('\n\n'),
    pageCount: pdf.numPages,
    fileName: file.name,
    elapsedMs,
  };
}
