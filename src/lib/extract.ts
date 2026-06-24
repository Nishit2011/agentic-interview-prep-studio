// ────────────────────────────────────────────────────────────────────────────
// Client-side file text extraction. Runs entirely in the browser so the cache
// server stays unchanged. Supports: PDF (pdfjs-dist), Word .docx (mammoth),
// and plain text (.txt/.md/.markdown/.json).
//
// The heavy parsers (pdfjs ~1.3MB, mammoth) are loaded lazily via dynamic
// import() the first time a matching file is uploaded — so the app boots fast.
//
// Note: legacy .doc (binary Word 97-2003) is NOT supported — only .docx.
// ────────────────────────────────────────────────────────────────────────────

export const ACCEPT = '.txt,.md,.markdown,.json,.pdf,.docx';

function ext(name: string): string {
  const m = name.toLowerCase().match(/\.([a-z0-9]+)$/);
  return m ? m[1] : '';
}

async function extractPdf(file: File): Promise<string> {
  const pdfjsLib = await import('pdfjs-dist');
  const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

  const buf = await file.arrayBuffer();
  const doc = await pdfjsLib.getDocument({ data: buf }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const text = content.items
      .map((it) => ('str' in it ? (it as { str: string }).str : ''))
      .join(' ');
    pages.push(text);
  }
  await doc.destroy();
  return pages.join('\n\n').replace(/[ \t]{2,}/g, ' ').trim();
}

async function extractDocx(file: File): Promise<string> {
  const mammoth = (await import('mammoth')).default;
  const buf = await file.arrayBuffer();
  const { value } = await mammoth.extractRawText({ arrayBuffer: buf });
  return value.trim();
}

/** Extract plain text from a supported file. Throws on unsupported types. */
export async function extractText(file: File): Promise<string> {
  const e = ext(file.name);
  if (e === 'pdf') return extractPdf(file);
  if (e === 'docx') return extractDocx(file);
  if (e === 'doc') throw new Error('Legacy .doc isn’t supported — save it as .docx or PDF.');
  if (['txt', 'md', 'markdown', 'json'].includes(e)) return (await file.text()).trim();
  // Best-effort fallback: try reading as text.
  return (await file.text()).trim();
}

/** Strip the extension to use a filename as a project title. */
export function baseName(name: string): string {
  return name.replace(/\.[^.]+$/, '');
}
