import type { Citation, Conversation, DocumentErrorCode, DocumentItem } from '../types/api';

export const MAX_PDF_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB
export const MAX_WORKSPACE_DOCS = 50;

export interface ParsedSegment {
  type: 'text' | 'citation';
  value: string;
  citationIndex?: number;
}

/**
 * Splits assistant answer copy into plain text runs and validated [n] citation tokens.
 * Never uses HTML injection; components render tokens directly as safe React elements.
 */
export function parseCitationSegments(content: string, citations: Citation[]): ParsedSegment[] {
  const validIndexes = new Set(citations.map((c) => c.index));
  const blockedRanges: [number, number][] = [];
  const arrayAssignRegex = /=\s*(?:\[\d+\]){2,}/g;
  let arrMatch: RegExpExecArray | null;
  while ((arrMatch = arrayAssignRegex.exec(content)) !== null) {
    blockedRanges.push([arrMatch.index, arrayAssignRegex.lastIndex]);
  }
  const dupMarkerRegex = /(\[\d+\])\1+/g;
  let dupMatch: RegExpExecArray | null;
  while ((dupMatch = dupMarkerRegex.exec(content)) !== null) {
    blockedRanges.push([dupMatch.index, dupMarkerRegex.lastIndex]);
  }

  const isBlocked = (start: number, end: number) =>
    blockedRanges.some(([bStart, bEnd]) => start >= bStart && end <= bEnd);

  const regex = /\[(\d+(?:\s*,\s*\d+)*)\]/g;
  const segments: ParsedSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(content)) !== null) {
    const start = match.index;
    const end = regex.lastIndex;
    const inner = match[1];

    if (start > lastIndex) {
      segments.push({ type: 'text', value: content.slice(lastIndex, start) });
    }

    if (inner.includes(',') || isBlocked(start, end)) {
      segments.push({ type: 'text', value: match[0] });
    } else {
      const num = Number(inner);
      if (validIndexes.has(num)) {
        segments.push({ type: 'citation', value: match[0], citationIndex: num });
      } else {
        // Unverified marker stays plain text rather than creating a broken citation chip
        segments.push({ type: 'text', value: match[0] });
      }
    }
    lastIndex = end;
  }

  if (lastIndex < content.length) {
    segments.push({ type: 'text', value: content.slice(lastIndex) });
  }

  return segments;
}

export interface FileValidationResult {
  valid: boolean;
  errorCode?: DocumentErrorCode;
  errorMessage?: string;
}

type UploadCandidate = { name: string; size: number; type?: string };

export function sourceFormat(document: Pick<DocumentItem, 'source_type'> | null): 'PDF' | 'TXT' | 'MD' | 'Web' | 'YouTube' {
  if (document?.source_type === 'web') return 'Web';
  if (document?.source_type === 'youtube') return 'YouTube';
  if (document?.source_type === 'text') return 'TXT';
  if (document?.source_type === 'markdown') return 'MD';
  return 'PDF';
}

export function validatePdfUploadCandidate(
  file: UploadCandidate,
  currentWorkspaceDocCount: number
): FileValidationResult {
  return validateFile(file, currentWorkspaceDocCount, true);
}

// Browser MIME hints vary by platform. The upload endpoint also validates the bytes and encoding.
export function validateUploadCandidate(
  file: UploadCandidate,
  currentWorkspaceDocCount: number
): FileValidationResult {
  return validateFile(file, currentWorkspaceDocCount, false);
}

function validateFile(
  file: UploadCandidate,
  currentWorkspaceDocCount: number,
  pdfOnly: boolean
): FileValidationResult {
  if (currentWorkspaceDocCount >= MAX_WORKSPACE_DOCS) {
    return {
      valid: false,
      errorCode: 'WORKSPACE_LIMIT_REACHED',
      errorMessage: `Workspace limit of ${MAX_WORKSPACE_DOCS} documents reached. Delete an unused document first.`,
    };
  }

  const name = file.name.toLowerCase();
  if (Array.from(name).length > 255 || /[\u0000-\u001f]/.test(name)) {
    return {
      valid: false,
      errorCode: 'UNSUPPORTED_FILE_TYPE',
      errorMessage: 'Choose a file name of up to 255 printable characters.',
    };
  }
  const mime = (file.type || '').split(';')[0].trim().toLowerCase();
  const pdf = name.endsWith('.pdf') && (!mime || mime === 'application/pdf' || mime === 'application/x-pdf');
  const markdown = name.endsWith('.md');
  const text = !pdfOnly && (name.endsWith('.txt') || markdown) && (
    ['', 'text/plain', 'application/octet-stream'].includes(mime) ||
    (markdown && ['text/markdown', 'text/x-markdown'].includes(mime))
  );

  if (!pdf && !text) {
    return {
      valid: false,
      errorCode: 'UNSUPPORTED_FILE_TYPE',
      errorMessage: pdfOnly ? 'Choose a PDF (.pdf).' : 'Choose a PDF, UTF-8 text (.txt) or Markdown (.md) file.',
    };
  }
  if (file.size <= 0) {
    return {
      valid: false,
      errorCode: pdf ? 'PDF_EMPTY' : 'TEXT_EMPTY',
      errorMessage: 'The uploaded file is empty (0 bytes).',
    };
  }
  if (file.size > MAX_PDF_SIZE_BYTES) {
    return {
      valid: false,
      errorCode: 'FILE_TOO_LARGE',
      errorMessage: 'File exceeds the 25 MB maximum upload size.',
    };
  }
  return { valid: true };
}

export function countActiveSelectedSources(documents: DocumentItem[]): number {
  return documents.filter(
    (doc) =>
      doc.is_selected && (doc.status === 'ready' || doc.status === 'low_quality_warning')
  ).length;
}

export function countUsableSources(documents: DocumentItem[]): number {
  return documents.filter(
    (doc) => doc.status === 'ready' || doc.status === 'low_quality_warning'
  ).length;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatRelativeDateGroup(
  isoDate: string,
  nowMs: number = Date.now()
): 'TODAY' | 'YESTERDAY' | 'EARLIER' {
  const date = new Date(isoDate);
  const now = new Date(nowMs);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000;
  const ts = date.getTime();

  if (ts >= startOfToday) return 'TODAY';
  if (ts >= startOfYesterday) return 'YESTERDAY';
  return 'EARLIER';
}

export function groupConversationsByDay(
  conversations: Conversation[],
  nowMs: number = Date.now()
): { group: 'TODAY' | 'YESTERDAY' | 'EARLIER'; items: Conversation[] }[] {
  const buckets: Record<'TODAY' | 'YESTERDAY' | 'EARLIER', Conversation[]> = {
    TODAY: [],
    YESTERDAY: [],
    EARLIER: [],
  };

  const sorted = [...conversations].sort(
    (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
  );

  for (const conv of sorted) {
    const label = formatRelativeDateGroup(conv.updated_at, nowMs);
    buckets[label].push(conv);
  }

  return (['TODAY', 'YESTERDAY', 'EARLIER'] as const)
    .filter((group) => buckets[group].length > 0)
    .map((group) => ({ group, items: buckets[group] }));
}

export function buildQueryCacheKey(
  workspaceId: string,
  selectedDocIds: string[],
  question: string
): string {
  const normalizedDocs = [...selectedDocIds].sort().join(',');
  const normalizedQ = question.trim().toLowerCase().replace(/\s+/g, ' ');
  return `${workspaceId}::${normalizedDocs}::${normalizedQ}`;
}

const OUT_OF_SCOPE_SIGNALS = [
  'weather',
  'cricket',
  'ipl',
  'recipe',
  'pasta',
  'bitcoin',
  'stock price',
  'president',
  'movie',
  'quantum gravity',
  'out-of-scope',
  'out of scope',
  'football',
  'world cup',
  'capital of france',
  'horoscope',
];

export function isLikelyOutOfScopeQuery(question: string): boolean {
  const q = question.toLowerCase();
  return OUT_OF_SCOPE_SIGNALS.some((term) => q.includes(term));
}

export interface MarkdownTextRun {
  bold: boolean;
  text: string;
}

/** Splits inline **bold** markdown tokens cleanly into structured runs without HTML injection. */
export function splitBoldMarkdownRuns(text: string): MarkdownTextRun[] {
  return text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean).map((part) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return { bold: true, text: part.slice(2, -2) };
    }
    return { bold: false, text: part };
  });
}

export function citationLocation(citation: Citation, long = false) {
  if (citation.start_sec == null) return (long ? 'page ' : 'p. ') + citation.page_number;
  const seconds = Math.floor(citation.start_sec);
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}
