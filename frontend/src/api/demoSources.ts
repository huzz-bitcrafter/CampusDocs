import { CampusDocsApiError, type DocumentItem, type SourceSegment } from '../types/api';
import { parsePageLink } from '../components/home/quickPages';

export function demoImport(workspaceId: string, url: string, transcript?: string) {
  const link = parsePageLink(url);
  if (!link) throw new CampusDocsApiError({ code: 'INVALID_URL', message: 'Enter a website or video URL.' });
  if (link.video && !transcript?.trim()) {
    throw new CampusDocsApiError({ code: 'TRANSCRIPT_UNAVAILABLE', message: 'Paste a transcript to use this video in demo mode.' });
  }
  const parsed = new URL(url);
  const videoId = link.video ? parsed.searchParams.get('v') || parsed.pathname.split('/').filter(Boolean).at(-1) : null;
  const title = link.video ? 'YouTube transcript' : link.host;
  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const lines = transcript?.split(/\r?\n/).map(s => s.trim()).filter(Boolean) ?? [];
  const segments: SourceSegment[] = [];
  for (const line of lines) {
    const match = line.match(/^\[?((?:\d+:)?\d+:\d+(?:\.\d+)?)\]?\s+(.+)$/);
    const last = segments.at(-1);
    const start = match ? match[1].split(':').reduce((t, s) => t * 60 + Number(s), 0) : last?.end_sec ?? 0;
    if (last && start > last.start_sec) last.end_sec = start;
    segments.push({ id: crypto.randomUUID(), workspace_id: workspaceId, document_id: id, segment_kind: 'transcript',
      start_sec: start, end_sec: start + 6, title: null, text: match?.[2] ?? line, summary: null, sort_order: segments.length });
  }
  const doc: DocumentItem = {
    id, workspace_id: workspaceId, original_filename: title + '.txt', display_name: title, source_url: link.url,
    source_type: link.video ? 'youtube' : 'web', external_id: videoId, duration_seconds: segments.at(-1)?.end_sec,
    file_size_bytes: new Blob([transcript || '']).size, page_count: segments.length || 1, is_selected: true,
    chunk_count: segments.length || 1, error_code: null, error_message: null, status: 'ready',
    created_at: now, indexed_at: now, indexing_progress: 100,
  };
  return { doc, segments };
}
