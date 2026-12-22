import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Space, Workspace } from '../../types/api';
import { WorkspaceActions } from './WorkspaceActions';
import { WorkspaceNav } from './WorkspaceNav';
import { workspaceTree } from './workspaceTree';

const created_at = '2026-12-21T21:45:11Z';
const user = { id: 'u1', full_name: 'Test Student', email: 'student@example.com', created_at };
const space: Space = {
  id: 's1', name: 'Classes', created_at, updated_at: created_at, description: '', icon: null,
  is_default: true, sort_order: 0, user_id: user.id, is_open: true, home_workspace_id: null,
};
const first: Workspace = {
  id: 'p1', name: 'Physics', created_at, updated_at: created_at, subject_code: 'P1',
  doc_count: 0, max_docs: 50, description: '', user_id: user.id, space_id: space.id, sort_order: 0,
};
const second = { ...first, id: 'p2', name: 'Biology', sort_order: 2, is_starred: true };
const child = { ...first, id: 'child', name: 'Optics', parent_id: first.id };
const draft = { ...first, id: 'draft', name: 'Personal', space_id: null };
const locked = { ...first, id: 'p3', name: 'Chemistry', is_locked: true };
const pages = [draft, child, second, locked, first];
const tree = workspaceTree([space], pages);
const actions = {
  onCreatePage: vi.fn(), onCustomizeWorkspace: vi.fn(), onDeleteWorkspace: vi.fn(), onUpdatePage: vi.fn(),
  onMovePage: vi.fn(), onExportPage: vi.fn(), onSaveSpace: vi.fn(), onDeleteSpace: vi.fn(), onOpenSettings: vi.fn(),
};

describe('workspace tree', () => {
  it('orders siblings using server ties, includes private pages and preserves the original directory', () => {
    expect(tree.children(space.id)).toEqual([first, locked, second]);
    expect(tree.children(space.id, first.id)).toEqual([child]);
    expect(tree.children(null)).toEqual([draft]);
    expect(tree.starred).toEqual([second]);
    expect(pages[0]).toBe(draft);
  });

  it('excludes entire subtrees from the move menu and blocks invalid drops', () => {
    expect(tree.options(space.id, first.id).map(({ page }) => page)).toEqual([locked, second]);
    expect(tree.placement(first.id, space.id, child)).toBeUndefined();
    expect(tree.placement(first.id, space.id, child, 'after')).toBeUndefined();
    expect(tree.placement(first.id, space.id, first)).toBeUndefined();
    expect(tree.placement(locked.id, null)).toBeUndefined();
    expect(tree.placement('unknown', null)).toBeUndefined();
  });

  it('resolves drop positions after removing the moved page from the ordered list', () => {
    const root = { spaceId: space.id, parentId: null };
    expect(tree.placement(first.id, space.id, second, 'before')).toEqual({ ...root, index: 1 });
    expect(tree.placement(first.id, space.id, second, 'after')).toEqual({ ...root, index: 2 });
    expect(tree.placement(second.id, space.id, first, 'before')).toEqual({ ...root, index: 0 });
    expect(tree.placement(draft.id, space.id, first)).toEqual({ ...root, parentId: first.id, index: 1 });
    expect(tree.placement(child.id, null)).toEqual({ spaceId: null, parentId: null, index: 1 });
  });
});

describe('workspace navigation', () => {
  it('retains accessible study actions and separates Spaces, Starred and Private', () => {
    const html = renderToStaticMarkup(
      <WorkspaceNav {...actions} user={user} workspaces={pages} activeWorkspace={first} spaces={[space]}
        onChangeView={vi.fn()} onOpenWorkspace={vi.fn()} theme="dark" activeSourceCount={1} studioOpen={false}
        activeView="files" onToggleStudio={vi.fn()} onOpenUpload={vi.fn()} onToggleTheme={vi.fn()} onLogout={vi.fn()}
        onSearch={vi.fn()} onCalendar={vi.fn()} onNotifications={vi.fn()} />
    );
    for (const label of ['Primary navigation', 'Switch workspace', 'Files', 'Starred', 'Classes', 'Private',
      'Add a page to Private', 'Create space', 'Page actions for Optics', 'Open Physics', 'Workspaces Home',
      'Notebook 3-Pane Studio (1 active source)', 'Split PDF Workspace', 'Documents Manager', 'Upload files',
      'Explainer Video Studio', 'Help and Diagnostics', 'Settings', 'Sign out']) {
      expect(html).toContain(`aria-label="${label}"`);
    }
    expect(html).toMatch(/aria-label="Files"[^>]*aria-current="page"/);
  });

  it('renders direct header move and delete dialogs without requiring an anchor', () => {
    const common = { tree, actions, onDismiss: vi.fn(), onNavigate: vi.fn() };
    const move = renderToStaticMarkup(<WorkspaceActions {...common}
      target={{ kind: 'page', page: first }} initialMode="move" />);
    expect(move).toContain('Parent page');
    expect(move).not.toContain(child.name);
    expect(move).toContain(second.name);
    const remove = renderToStaticMarkup(<WorkspaceActions {...common}
      target={{ kind: 'page', page: first }} initialMode="delete" />);
    expect(remove).toContain('permanently?');
    expect(remove).toContain('Cancel');
    expect(actions.onDeleteWorkspace).not.toHaveBeenCalled();
  });

  it('keeps unlock and export available on a locked page while blocking move, edits and deletion', () => {
    const html = renderToStaticMarkup(<WorkspaceActions tree={tree} actions={actions} onDismiss={vi.fn()}
      onNavigate={vi.fn()} target={{ kind: 'page', page: locked }} />);
    expect(html).toContain('Unlock page');
    expect(html).toContain('Export Markdown');
    for (const name of ['Rename page', 'Move page', 'Delete page']) {
      const button = html.split('</button>').find((part) => part.includes(name));
      expect(button).toContain('disabled');
    }
  });
});
