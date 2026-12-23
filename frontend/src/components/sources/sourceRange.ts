import type { DocumentItem, SourceRange } from '../../types/api';

export function timestamp(seconds: number) {
  const whole = Math.floor(seconds);
  const hours = Math.floor(whole / 3600);
  const minutes = String(Math.floor(whole / 60) % 60).padStart(2, '0');
  const secs = String(whole % 60).padStart(2, '0');
  return (hours ? hours + ':' : '') + minutes + ':' + secs;
}

export function rangeTime(value: number) {
  return Number.isInteger(value) ? timestamp(value) : String(value);
}

export function rangeLabel(doc: DocumentItem) {
  const scope = doc.scope_range_json;
  if (doc.source_type === 'youtube') {
    if (scope?.start_sec != null && scope.end_sec != null) {
      return rangeTime(scope.start_sec) + '–' + rangeTime(scope.end_sec);
    }
    return doc.duration_seconds ? timestamp(doc.duration_seconds) : 'Video';
  }
  if (scope?.page_start && scope.page_end) return `pp. ${scope.page_start}–${scope.page_end}`;
  return `${doc.page_count} ${doc.page_count === 1 ? 'page' : 'pages'}`;
}

// Accept raw seconds as well as the timestamps shown beside each transcript line.
function seconds(value: string) {
  if (!/^\d+(?::[0-5]\d){0,2}(?:\.\d+)?$/.test(value)) return NaN;
  return value.split(':').reduce((sum, part) => sum * 60 + Number(part), 0);
}

export function parseRange(doc: DocumentItem, from: string, to: string): SourceRange {
  if (doc.source_type === 'youtube') {
    const start = seconds(from.trim());
    const end = seconds(to.trim());
    if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end) {
      throw new Error('Use seconds, MM:SS or H:MM:SS. The end must be later than the start.');
    }
    if (doc.duration_seconds && end > doc.duration_seconds) {
      throw new Error(`The video ends at ${timestamp(doc.duration_seconds)}.`);
    }
    return { start_sec: start, end_sec: end };
  }
  const start = Number(from);
  const end = Number(to);
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < start || end > doc.page_count) {
    throw new Error(`Choose a page range from 1 to ${doc.page_count} in reading order.`);
  }
  return { page_start: start, page_end: end };
}
