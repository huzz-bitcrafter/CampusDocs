import test from 'node:test';
import assert from 'node:assert/strict';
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

test('parseCitationSegments resolves valid citations and leaves unverified markers as text', () => {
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
  const segments = parseCitationSegments('TCP uses a 3-way handshake [1] and never invents [9].', citations);
  assert.deepEqual(segments, [
    { type: 'text', value: 'TCP uses a 3-way handshake ' },
    { type: 'citation', value: '[1]', citationIndex: 1 },
    { type: 'text', value: ' and never invents ' },
    { type: 'text', value: '[9]' },
    { type: 'text', value: '.' },
  ]);
});

test('validatePdfUploadCandidate enforces .pdf, <=25MB, non-empty, and <50 docs limits', () => {
  assert.equal(
    validatePdfUploadCandidate({ name: 'notes.pdf', size: 1024, type: 'application/pdf' }, 10).valid,
    true
  );
  assert.equal(
    validatePdfUploadCandidate({ name: 'slides.docx', size: 1024, type: 'application/msword' }, 10).errorCode,
    'UNSUPPORTED_FILE_TYPE'
  );
  assert.equal(
    validatePdfUploadCandidate({ name: 'empty.pdf', size: 0, type: 'application/pdf' }, 10).errorCode,
    'PDF_EMPTY'
  );
  assert.equal(
    validatePdfUploadCandidate(
      { name: 'huge.pdf', size: MAX_PDF_SIZE_BYTES + 1, type: 'application/pdf' },
      10
    ).errorCode,
    'FILE_TOO_LARGE'
  );
  assert.equal(
    validatePdfUploadCandidate({ name: 'extra.pdf', size: 2048, type: 'application/pdf' }, MAX_WORKSPACE_DOCS)
      .errorCode,
    'WORKSPACE_LIMIT_REACHED'
  );
});

test('countActiveSelectedSources counts only selected ready or low_quality_warning documents', () => {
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
  assert.equal(countActiveSelectedSources(docs), 2);
});

test('groupConversationsByDay partitions TODAY and YESTERDAY accurately', () => {
  const now = new Date('2026-12-11T14:00:00Z').getTime();
  const conversations: Conversation[] = [
    { id: 'c1', workspace_id: 'w1', title: 'Today thread', created_at: '2026-12-11T10:00:00Z', updated_at: '2026-12-11T12:00:00Z' },
    { id: 'c2', workspace_id: 'w1', title: 'Yesterday thread', created_at: '2026-12-10T10:00:00Z', updated_at: '2026-12-10T15:00:00Z' },
  ];
  const groups = groupConversationsByDay(conversations, now);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].group, 'TODAY');
  assert.equal(groups[1].group, 'YESTERDAY');
});

test('buildQueryCacheKey normalizes order and whitespace', () => {
  const k1 = buildQueryCacheKey('ws1', ['b', 'a'], '  Explain  TCP   Slow Start ');
  const k2 = buildQueryCacheKey('ws1', ['a', 'b'], 'explain tcp slow start');
  assert.equal(k1, k2);
});

test('format helpers and out-of-scope detection behave deterministically', () => {
  assert.equal(formatFileSize(420 * 1024), '420 KB');
  assert.equal(formatFileSize(2.4 * 1024 * 1024), '2.40 MB');
  assert.equal(formatDuration(78), '1:18');
  assert.equal(isLikelyOutOfScopeQuery('What is the weather in Tokyo today?'), true);
  assert.equal(isLikelyOutOfScopeQuery('Explain TCP three-way handshake'), false);
});

test('validateCoverImageFile enforces PNG/JPEG/WebP mime types and 5 MB limit', () => {
  assert.equal(
    validateCoverImageFile({ type: 'image/png', size: 120_000 }).valid,
    true
  );
  assert.equal(
    validateCoverImageFile({ type: 'image/webp', size: MAX_COVER_IMAGE_BYTES }).valid,
    true
  );
  assert.equal(
    validateCoverImageFile({ type: 'image/gif', size: 10_000 }).valid,
    false
  );
  assert.equal(
    validateCoverImageFile({ type: 'image/jpeg', size: MAX_COVER_IMAGE_BYTES + 1 }).valid,
    false
  );
});
