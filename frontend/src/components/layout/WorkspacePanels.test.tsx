import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { editedTime, PageTitle } from '../notebook/NotebookStudioSection';
import {
  layoutKey, PanelFocusControls, PanelTabs, readLayout, splitBounds, WorkspacePanels,
} from './WorkspacePanels';

afterEach(() => vi.unstubAllGlobals());

describe('Workspace panel persistence', () => {
  it('scopes the split ratio, collapsed panels and focus by user, page and view', () => {
    const key = layoutKey('notebook', 'alice', 'lab');
    const saved = { focus: 'chat', mobileTab: 'studio', splitPdfOpen: true,
      pdfWidthPct: 57, sourcesCollapsed: true, studioCollapsed: false };
    vi.stubGlobal('window', {
      localStorage: { getItem: (k: string) => k === key ? JSON.stringify(saved) : null },
    });
    expect(readLayout(key, 'notebook')).toEqual(saved);
    expect(readLayout(layoutKey('notebook', 'bob', 'lab'), 'notebook').focus).toEqual('split');
    expect(readLayout(layoutKey('notebook', 'alice', 'new'), 'notebook').splitPdfOpen).toBe(false);
    expect(readLayout(layoutKey('workspace', 'alice', 'lab'), 'workspace')).toMatchObject({
      focus: 'split', mobileTab: 'chat', splitPdfOpen: true, sourcesCollapsed: false,
    });
    expect(layoutKey('workspace', 'a:b', 'c')).not.toEqual(layoutKey('workspace', 'a', 'b:c'));
  });

  it('recovers from malformed, blocked and out-of-range browser storage', () => {
    const getItem = vi.fn()
      .mockReturnValueOnce('not-json')
      .mockImplementationOnce(() => { throw new Error('blocked'); })
      .mockReturnValueOnce(JSON.stringify({ focus: 'gone', mobileTab: 'studio',
        pdfWidthPct: 400, splitPdfOpen: false, sourcesCollapsed: 'true' }));
    vi.stubGlobal('window', { localStorage: { getItem } });
    expect(readLayout('page', 'notebook').pdfWidthPct).toEqual(48);
    expect(readLayout('page', 'notebook').splitPdfOpen).toEqual(false);
    expect(readLayout('page', 'workspace')).toMatchObject({
      focus: 'split', mobileTab: 'chat', pdfWidthPct: 68, splitPdfOpen: true, sourcesCollapsed: false,
    });
  });

  it('clamps the divider to usable panel widths', () => {
    expect(splitBounds(1500)).toEqual({ min: 30, max: 68 });
    expect(splitBounds(800)).toEqual({ min: 37, max: 60 });
    expect(splitBounds(560)).toEqual({ min: 48, max: 48 });
  });

  it('shows a keyboard-accessible separator only when both panes are visible', () => {
    const layout = readLayout('test', 'workspace');
    const render = (focus: typeof layout.focus) => renderToStaticMarkup(
      <WorkspacePanels
        layout={{ ...layout, focus }}
        onResize={() => {}}
        pdf={<span>PDF pane</span>}
        chat={<span>Chat pane</span>}
      />
    );
    expect(render('split')).toContain('aria-valuetext="PDF 48%, chat 52%"');
    expect(render('split')).toContain('role="separator"');
    expect(render('pdf')).not.toContain('Chat pane');
    expect(render('chat')).not.toContain('PDF pane');
    expect(render('chat')).not.toContain('role="separator"');
    expect(renderToStaticMarkup(<PanelFocusControls focus="chat" onFocus={() => {}} />))
      .toContain('aria-label="Restore layout"');
  });

  it('places only the selected tab in the tab order', () => {
    const tabs = renderToStaticMarkup(
      <PanelTabs view="notebook" active="pdf" onChange={() => {}} sourceCount={2} />
    );
    expect(tabs.match(/role="tab"/g)).toHaveLength(4);
    expect(tabs.match(/tabindex="0"/gi)).toHaveLength(1);
    expect(tabs.match(/aria-selected="true"/g)).toHaveLength(1);
    expect(tabs).toContain('aria-controls="active-mobile-panel"');
  });
});

describe('Notebook page title', () => {
  it('shows edit time in compact units and handles malformed or future timestamps', () => {
    const now = Date.parse('2026-12-22T13:00:00Z');
    expect(editedTime('2026-12-22T13:01:00Z', now)).toBe('Edited just now');
    expect(editedTime('2026-12-22T12:57:00Z', now)).toBe('Edited 3m ago');
    expect(editedTime('2026-12-22T10:00:00Z', now)).toBe('Edited 3h ago');
    expect(editedTime('2026-12-19T13:00:00Z', now)).toBe('Edited 3d ago');
    expect(editedTime('bad', now)).toBe('');
  });

  it('shows a locked page and breadcrumb without an editable control', () => {
    const updated = '2026-12-22T12:00:00Z';
    const html = renderToStaticMarkup(
      <PageTitle
        page={{
          id: 'lab', user_id: 'alice', name: 'Lab', subject_code: 'CS', description: '',
          doc_count: 0, max_docs: 5, is_locked: true, updated_at: updated, created_at: updated,
        }}
        breadcrumb="Biology / Year 2"
        onError={() => {}}
        onRename={async () => {}}
      />
    );
    expect(html).toContain('Biology / Year 2');
    expect(html).toContain('aria-label="Locked page Lab"');
    expect(html).toContain('disabled=""');
    expect(html).not.toContain('<input');
  });
});
