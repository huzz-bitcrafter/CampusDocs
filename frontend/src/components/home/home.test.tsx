import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HomeOverview } from './HomeOverview';
import { greeting, parsePageLink, quickPage, visitedAt } from './quickPages';
import { SourceText } from '../viewer/PdfViewerPane';
import { validateUploadCandidate, sourceFormat } from '../../utils/ragLogic';
import { textPages } from '../../api/mockText';
import type { Workspace } from '../../types/api';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('Home and creation', () => {
  it('uses local hours and a first name without assuming a display name exists', () => {
    expect(greeting('  Alex Smith', 11)).toBe('Good morning, Alex');
    expect(greeting('Alex', 12)).toBe('Good afternoon, Alex');
    expect(greeting('Alex', 18)).toBe('Good evening, Alex');
    expect(greeting('', 12)).toBe('Welcome back');
    expect(visitedAt('2026-01-01T00:00:00Z', Date.parse('2026-01-01T02:00:00Z'))).toBe('Visited 2h ago');
  });

  it('renders six entry points before the summary resolves', () => {
    const html = renderToStaticMarkup(<HomeOverview name="Alex" workspaces={[]} spaces={[]} activeSpaceId={null}
      onQuickCreate={vi.fn()} onOpenWorkspace={vi.fn()} onUpdatePage={vi.fn()} onRename={vi.fn()} onDelete={vi.fn()} />);
    for (const title of ['New page', 'Upload a file', 'Paste a link', 'Flashcards', 'Quiz', 'Canvas']) {
      expect(html).toContain('aria-label="' + title + '"');
    }
    expect(html).toContain('Recently visited');
    expect(html).toContain('Most popular');
    expect(html).toContain('Map ideas on a canvas');
  });

  it('creates typed pages in the chosen space and names repeated pages distinctly', () => {
    const existing = [{ space_id: 'space', name: 'Untitled page' }] as Workspace[];
    expect(quickPage('notes', 'space', existing)).toMatchObject({ name: 'Untitled page 2', space_id: 'space' });
    expect(quickPage('notes', null, existing)).toMatchObject({ name: 'Untitled page', space_id: null });
    for (const kind of ['quiz', 'canvas', 'flashcards', 'notes', 'upload'] as const) {
      expect(quickPage(kind, null, [])?.page_type).toBe(kind === 'upload' ? 'document' : kind);
    }
    expect(quickPage('link', null, [], 'https://youtu.be/abcdefghijk')?.page_type).toBe('video');
    expect(quickPage('link', null, [], 'https://example.edu/study')).toMatchObject({
      page_type: 'document', properties_json: { pending_source_url: 'https://example.edu/study' },
    });
    for (const url of ['javascript:alert(1)', 'file:///unsafe', '//example.edu', 'https://user:key@example.edu', 'https://youtu.be/bad']) {
      expect(parsePageLink(url)).toBeNull();
    }
  });

  it('reads the authenticated live summary and preserves the visit order', async () => {
    vi.stubEnv('VITE_USE_MOCK_API', 'false');
    vi.stubGlobal('window', { localStorage: { getItem: () => 'home-token' } });
    const data = { recent: [{ id: 'b' }, { id: 'a' }], counts: { pages: 3, spaces: 1, files: 2 } };
    const get = vi.fn().mockResolvedValue(Response.json(data));
    vi.stubGlobal('fetch', get);
    const { apiClient } = await import('../../api/client');
    expect((await apiClient.getHomeSummary()).recent.map(w => w.id)).toEqual(['b', 'a']);
    expect(get.mock.calls[0][0]).toMatch(/\/home\/summary$/);
    expect(get.mock.calls[0][1].headers.get('Authorization')).toBe('Bearer home-token');
  });
});

describe('Text sources', () => {
  it('validates file type, size and count without treating text files as PDFs', () => {
    const text = { name: 'examples.MD', type: 'text/markdown; charset=utf-8', size: 100 };
    expect(validateUploadCandidate(text, 49).valid).toBe(true);
    expect(validateUploadCandidate(text, 50).errorCode).toBe('WORKSPACE_LIMIT_REACHED');
    expect(validateUploadCandidate({ ...text, size: 0 }, 1).errorCode).toBe('TEXT_EMPTY');
    expect(validateUploadCandidate({ ...text, type: 'application/pdf' }, 1).valid).toBe(false);
    expect(validateUploadCandidate({ ...text, size: 26 * 1024 * 1024 }, 1).errorCode).toBe('FILE_TOO_LARGE');
    expect(sourceFormat({ source_type: 'text' })).toBe('TXT');
    expect(sourceFormat({ source_type: 'markdown' })).toBe('MD');
    expect(sourceFormat({})).toBe('PDF');
  });

  it('splits UTF-8 into stable logical pages and escapes HTML without activating it', () => {
    const value = '\ufeff# Biology\r\n\r\n<img src=x onerror=alert(1)>\f' + '🧬'.repeat(4001);
    const pages = textPages(new TextEncoder().encode(value).buffer, 'd1', 'demo.md');
    expect(pages.map(p => p.page_number)).toEqual([1, 2, 3]);
    expect(pages[2].cleaned_text).toBe('🧬');
    const html = renderToStaticMarkup(<SourceText text={pages[0].cleaned_text} query="Biology" plain />);
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img');
    expect(() => textPages(new Uint8Array([255]).buffer, 'd', 'bad.txt')).toThrow();
    expect(() => textPages(new Uint8Array([0]).buffer, 'd', 'binary.txt')).toThrow();
  });

  it('supports text uploads, real pages, downloads and file filters in mock mode', async () => {
    const { mockAdapter } = await import('../../api/mockAdapter');
    const page = await mockAdapter.createWorkspace({ name: 'Text lab', subject_code: 'READ' });
    const source = new File(['Olá\fTwo'], 'lab.md', { type: 'text/markdown' });
    const result = await mockAdapter.uploadDocuments(page.id, [
      source, new File([' '], 'blank.txt'), new File([new Uint8Array([255])], 'binary.md'),
    ]);
    expect(result.rejected.map(f => f.error_code)).toEqual(['TEXT_EMPTY', 'INVALID_TEXT']);
    const [file] = await mockAdapter.getFiles({ source_type: 'markdown', q: 'Text lab' });
    expect(file.page_count).toBe(2);
    expect((await mockAdapter.getDocumentPage(page.id, file.id, 2)).cleaned_text).toBe('Two');
    expect(await (await mockAdapter.downloadDocument(page.id, file.id)).text()).toBe('Olá\fTwo');
    await mockAdapter.touchWorkspace(page.id);
    expect((await mockAdapter.getHomeSummary()).recent[0].id).toBe(page.id);
  });
});
