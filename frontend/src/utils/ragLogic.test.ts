import { describe, it, expect } from 'vitest';
import {
  buildQueryCacheKey,
  countActiveSelectedSources,
  formatDuration,
  formatFileSize,
  groupConversationsByDay,
  isLikelyOutOfScopeQuery,
  MAX_PDF_SIZE_BYTES,
  MAX_WORKSPACE_DOCS,
  parseCitationSegments,
  validatePdfUploadCandidate,
} from './ragLogic';
import type { Citation, Conversation, DocumentItem } from '../types/api';
import { MAX_COVER_IMAGE_BYTES, validateCoverImageFile } from '../types/workspace';

describe('ragLogic', () => {
  it('parseCitationSegments resolves valid citations and leaves unverified markers as text', () => {
    const citations: Citation[] = [
      {
        index: 1,
        document_id: 'doc-1',
        file_name: 'Unit3_TCP.pdf',
        page_number: 4,
        chunk_id: 'doc-1_p4_c0',
        excerpt: 'SYN, SYN-ACK, ACK',
        score: 0.91,
      },
    ];
    const segments = parseCitationSegments(
      'TCP uses a 3-way handshake [1] and never invents [9].',
      citations
    );
    expect(segments).toEqual([
      { type: 'text', value: 'TCP uses a 3-way handshake ' },
      { type: 'citation', value: '[1]', citationIndex: 1 },
      { type: 'text', value: ' and never invents ' },
      { type: 'text', value: '[9]' },
      { type: 'text', value: '.' },
    ]);
  });

  it('validatePdfUploadCandidate enforces .pdf, <=25MB, non-empty, and <50 docs limits', () => {
    expect(
      validatePdfUploadCandidate({ name: 'notes.pdf', size: 1024, type: 'application/pdf' }, 10)
        .valid
    ).toBe(true);
    expect(
      validatePdfUploadCandidate(
        { name: 'slides.docx', size: 1024, type: 'application/msword' },
        10
      ).errorCode
    ).toBe('UNSUPPORTED_FILE_TYPE');
    expect(
      validatePdfUploadCandidate({ name: 'empty.pdf', size: 0, type: 'application/pdf' }, 10)
        .errorCode
    ).toBe('PDF_EMPTY');
    expect(
      validatePdfUploadCandidate(
        { name: 'huge.pdf', size: MAX_PDF_SIZE_BYTES + 1, type: 'application/pdf' },
        10
      ).errorCode
    ).toBe('FILE_TOO_LARGE');
    expect(
      validatePdfUploadCandidate(
        { name: 'extra.pdf', size: 2048, type: 'application/pdf' },
        MAX_WORKSPACE_DOCS
      ).errorCode
    ).toBe('WORKSPACE_LIMIT_REACHED');
  });

  it('countActiveSelectedSources counts only selected ready or low_quality_warning documents', () => {
    const docs: DocumentItem[] = [
      {
        id: '1',
        workspace_id: 'w1',
        original_filename: 'a.pdf',
        file_size_bytes: 1000,
        page_count: 10,
        status: 'ready',
        is_selected: true,
        error_code: null,
        error_message: null,
        chunk_count: 20,
        created_at: '',
        indexed_at: '',
      },
      {
        id: '2',
        workspace_id: 'w1',
        original_filename: 'b.pdf',
        file_size_bytes: 1000,
        page_count: 5,
        status: 'low_quality_warning',
        is_selected: true,
        error_code: null,
        error_message: null,
        chunk_count: 4,
        created_at: '',
        indexed_at: '',
      },
      {
        id: '3',
        workspace_id: 'w1',
        original_filename: 'c.pdf',
        file_size_bytes: 1000,
        page_count: 10,
        status: 'failed',
        is_selected: true,
        error_code: 'PDF_SCANNED_NO_TEXT',
        error_message: 'Scanned',
        chunk_count: 0,
        created_at: '',
        indexed_at: null,
      },
      {
        id: '4',
        workspace_id: 'w1',
        original_filename: 'd.pdf',
        file_size_bytes: 1000,
        page_count: 10,
        status: 'ready',
        is_selected: false,
        error_code: null,
        error_message: null,
        chunk_count: 10,
        created_at: '',
        indexed_at: '',
      },
    ];
    expect(countActiveSelectedSources(docs)).toBe(2);
  });

  it('groupConversationsByDay partitions TODAY and YESTERDAY accurately', () => {
    const now = new Date('2026-12-11T14:00:00Z').getTime();
    const conversations: Conversation[] = [
      {
        id: 'c1',
        workspace_id: 'w1',
        title: 'Today thread',
        created_at: '2026-12-11T10:00:00Z',
        updated_at: '2026-12-11T12:00:00Z',
      },
      {
        id: 'c2',
        workspace_id: 'w1',
        title: 'Yesterday thread',
        created_at: '2026-12-10T10:00:00Z',
        updated_at: '2026-12-10T15:00:00Z',
      },
    ];
    const groups = groupConversationsByDay(conversations, now);
    expect(groups).toHaveLength(2);
    expect(groups[0].group).toBe('TODAY');
    expect(groups[1].group).toBe('YESTERDAY');
  });

  it('buildQueryCacheKey normalizes order and whitespace', () => {
    const k1 = buildQueryCacheKey('ws1', ['b', 'a'], '  Explain  TCP   Slow Start ');
    const k2 = buildQueryCacheKey('ws1', ['a', 'b'], 'explain tcp slow start');
    expect(k1).toBe(k2);
  });

  it('format helpers and out-of-scope detection behave deterministically', () => {
    expect(formatFileSize(420 * 1024)).toBe('420 KB');
    expect(formatFileSize(2.4 * 1024 * 1024)).toBe('2.40 MB');
    expect(formatDuration(78)).toBe('1:18');
    expect(isLikelyOutOfScopeQuery('What is the weather in Tokyo today?')).toBe(true);
    expect(isLikelyOutOfScopeQuery('Explain TCP three-way handshake')).toBe(false);
  });

  it('validateCoverImageFile enforces PNG/JPEG/WebP mime types and 5 MB limit', () => {
    expect(validateCoverImageFile({ type: 'image/png', size: 120_000 }).valid).toBe(true);
    expect(validateCoverImageFile({ type: 'image/webp', size: MAX_COVER_IMAGE_BYTES }).valid).toBe(
      true
    );
    expect(validateCoverImageFile({ type: 'image/gif', size: 10_000 }).valid).toBe(false);
    expect(
      validateCoverImageFile({ type: 'image/jpeg', size: MAX_COVER_IMAGE_BYTES + 1 }).valid
    ).toBe(false);
  });

  it('parseCitationSegments keeps numeric-array content like [3, 3, 2] as plain text while rendering valid [1][2] citations', () => {
    const citations: Citation[] = [
      {
        index: 1,
        document_id: 'doc-1',
        file_name: 'Unit4_Deadlocks_Bankers.pdf',
        page_number: 2,
        chunk_id: 'doc-1_p2_c0',
        excerpt: 'Available = [3, 3, 2]',
        score: 0.9,
      },
      {
        index: 2,
        document_id: 'doc-1',
        file_name: 'Unit4_Deadlocks_Bankers.pdf',
        page_number: 3,
        chunk_id: 'doc-1_p3_c0',
        excerpt: 'Safe sequence check',
        score: 0.87,
      },
      {
        index: 3,
        document_id: 'doc-1',
        file_name: 'Unit4_Deadlocks_Bankers.pdf',
        page_number: 4,
        chunk_id: 'doc-1_p4_c0',
        excerpt: 'Need matrix',
        score: 0.84,
      },
    ];

    const arraySegments = parseCitationSegments(
      'With Available = [3, 3, 2] and Need = [3][3][2], Banker checks safety [1][2].',
      citations
    );
    const chipIndices = arraySegments
      .filter((s) => s.type === 'citation')
      .map((s) => s.citationIndex);
    expect(chipIndices).toEqual([1, 2]);
    expect(arraySegments.some((s) => s.type === 'text' && s.value === '[3, 3, 2]')).toBe(true);
  });
});
