import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { DocumentItem, SourceSegment, Workspace } from '../../types/api';
import { activeSegment } from '../../hooks/useYouTubeSync';
import { NotebookSourcesPanel } from '../notebook/NotebookSourcesPanel';
import { SourceActions } from '../sources/SourceActions';
import { parseRange, rangeLabel, timestamp } from '../sources/sourceRange';
import { PdfViewerPane } from './PdfViewerPane';
import { SegmentList } from './SegmentList';
import { citationSegment, segmentText, subtitles } from './videoTranscript';

const video: DocumentItem = {
  id: 'd1', workspace_id: 'w1', original_filename: 'Lecture 1', display_name: 'Renamed lecture',
  file_size_bytes: 0, page_count: 2, status: 'ready', is_selected: true, error_code: null,
  error_message: null, chunk_count: 2, created_at: '2026-12-22', indexed_at: null,
  source_type: 'youtube', duration_seconds: 4250, external_id: 'a_bc-d12345',
  source_url: 'https://www.youtube.com/watch?v=a_bc-d12345',
};
const web: DocumentItem = {
  ...video, id: 'd2', source_type: 'web', display_name: 'A web article',
  source_url: 'https://example.org/news', external_id: null, duration_seconds: null,
};
const line: SourceSegment = {
  id: 'l1', document_id: video.id, workspace_id: video.workspace_id, sort_order: 0,
  segment_kind: 'transcript', start_sec: 1.25, end_sec: 6.125, title: null, summary: null, text: 'Lecture begins.',
};
const line2: SourceSegment = { ...line, id: 'l2', sort_order: 1, start_sec: 5, end_sec: 9, text: 'Second line.' };
const chapter: SourceSegment = {
  ...line, id: 'ch', segment_kind: 'chapter', end_sec: 9, title: 'Introduction', summary: 'Two lines.',
};

function renderReader(document: DocumentItem) {
  return renderToStaticMarkup(<PdfViewerPane workspaceId="w1" document={document} pageNumber={1}
    highlightedCitation={null} onClearHighlightedCitation={vi.fn()} onChangePage={vi.fn()}
    onSelectionAction={vi.fn()} onOpenUpload={vi.fn()} />);
}

describe('Source actions', () => {
  it('accepts fractional timestamps and enforces the duration and order of a video range', () => {
    const scope = parseRange(video, '0:02.75', '1:10:50');
    expect(scope).toEqual({ start_sec: 2.75, end_sec: 4250 });
    expect(rangeLabel({ ...video, scope_range_json: scope })).toBe('2.75–1:10:50');
    expect(parseRange(video, '0', '30')).toEqual({ start_sec: 0, end_sec: 30 });
    for (const invalid of ['-1', '1:60', '0:00', '09:61:00', '4251', 'Infinity', '1e3', '']) {
      expect(() => parseRange(video, '0', invalid)).toThrow();
    }
    expect(() => parseRange(video, '12', '8')).toThrow();
  });

  it('scopes documents to inclusive integer pages, including a single page', () => {
    expect(parseRange(web, '2', '2')).toEqual({ page_start: 2, page_end: 2 });
    expect(rangeLabel({ ...web, scope_range_json: parseRange(web, '1', '2') })).toBe('pp. 1–2');
    for (const [from, to] of [['0', '1'], ['2', '1'], ['1', '3'], ['1.1', '2'], ['1', '01:00']]) {
      expect(() => parseRange(web, from, to)).toThrow();
    }
  });

  it('labels actions and existing selection controls with the display name', () => {
    const markup = renderToStaticMarkup(<NotebookSourcesPanel
      workspace={{ id: 'w1', max_docs: 50 } as Workspace} documents={[video, web]} activeDocumentId={video.id}
      collapsed={false} onOpenDocumentInPdf={vi.fn()} onToggleSource={vi.fn()} onBulkToggleSources={vi.fn()}
      onDeleteSource={vi.fn()} onOpenUpload={vi.fn()} onOpenDocumentsManager={vi.fn()} onToggleCollapse={vi.fn()} />);
    expect(markup).toContain('Source actions for Renamed lecture');
    expect(markup).toContain('Include A web article in RAG answers');
    expect(markup).toContain('Select all sources');
    expect(markup).toContain('Ready · 1:10:50');
    expect(markup).not.toContain(video.original_filename);
  });

  it('offers the right range, retry and download controls and respects locked pages', () => {
    const renderMenu = (doc: DocumentItem, locked = false) => renderToStaticMarkup(
      <SourceActions doc={doc} anchor={{} as DOMRect} locked={locked} onDeleteSource={vi.fn()} onDismiss={vi.fn()} />
    );
    const menu = renderMenu(video);
    for (const action of ['Rename source', 'Time range', 'Reprocess source', 'Delete source']) {
      expect(menu).toContain(action);
    }
    expect(menu).not.toContain('Download');
    expect(renderMenu({ ...web, status: 'failed' })).toContain('Retry extraction');
    expect(renderMenu({ ...web, source_type: 'text', source_url: null })).toContain('Download');
    expect(renderMenu(web)).toContain('Page range');
    expect(renderMenu(video, true).match(/disabled=""/g)).toHaveLength(4);
  });
});

describe('Video and web readers', () => {
  it('embeds only a validated ID in the owning workspace and exposes a canonical link and tabs', () => {
    const markup = renderReader({ ...video, source_url: 'javascript:alert(1)' });
    expect(markup).toContain('https://www.youtube-nocookie.com/embed/a_bc-d12345?enablejsapi=1');
    expect(markup).toContain(video.source_url);
    expect(markup).not.toContain('javascript:');
    expect(markup).toContain('Copy link');
    expect(markup).toContain('Transcript');
    expect(markup).toContain('Chapters');
    expect(renderReader({ ...video, workspace_id: 'other' })).not.toContain('<iframe');
    expect(renderReader({ ...video, external_id: 'a/bc-d12345' })).not.toContain('<iframe');
  });

  it('keeps the article in the paginated text reader with a safe external link', () => {
    const markup = renderReader(web);
    expect(markup).toContain('Search inside Web page');
    expect(markup).toContain('href="https://example.org/news"');
    expect(markup).toContain('Open article');
    expect(markup).not.toContain('Raw PDF');
    expect(renderReader({ ...web, source_url: 'javascript:alert(1)' })).not.toContain('Open article');
  });

  it('uses sort_order for one-based citation pages and follows overlapping timed captions', () => {
    expect(citationSegment([chapter, line2, line], 1)).toBe(line);
    expect(citationSegment([chapter, line2], 2)).toBe(line2);
    expect(citationSegment([chapter, line2], 1)).toBeUndefined();
    const rows = [line, line2];
    expect(activeSegment(rows, 1)).toBeNull();
    expect(activeSegment(rows, 1.25)).toBe(line.id);
    expect(activeSegment(rows, 5)).toBe(line2.id);
    expect(activeSegment(rows, 9)).toBeNull();
  });

  it('renders the active timestamp and escapes transcript text, including editor contents', () => {
    const unsafe = { ...line, text: '<img src=x onerror=alert(1)>' };
    for (const editing of [null, line.id]) {
      const markup = renderToStaticMarkup(<SegmentList rows={[unsafe]} activeId={line.id} follow={true}
        onPause={vi.fn()} seek={vi.fn()} busy={false} editing={editing} onEdit={vi.fn()} onSave={vi.fn()} />);
      expect(markup).toContain('aria-current="time"');
      expect(markup).not.toContain('<img');
      expect(markup).toContain('&lt;img');
      expect(markup).toContain(editing ? 'Edit transcript at 00:01' : 'Edit line at 00:01');
    }
  });

  it('exports timestamps, chapter summaries and SRT text across hour and millisecond boundaries', () => {
    expect(timestamp(3661.125)).toBe('1:01:01');
    expect(segmentText([line])).toBe('00:01 Lecture begins.');
    expect(segmentText([chapter])).toBe('00:01–00:09 Introduction\nTwo lines.');
    expect(subtitles([line, { ...line2, start_sec: 3599.9999, end_sec: 3602.25 }])).toBe(
      '1\n00:00:01,250 --> 00:00:06,125\nLecture begins.\n\n2\n01:00:00,000 --> 01:00:02,250\nSecond line.\n'
    );
  });
});
