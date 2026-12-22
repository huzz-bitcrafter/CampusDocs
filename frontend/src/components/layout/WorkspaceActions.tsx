import { useState, type FormEvent } from 'react';
import {
  ArrowDown, ArrowUp, Download, FilePlus2, FolderInput, Lock, LockOpen, Pencil, Settings,
  SlidersHorizontal, Star, Trash2, X, type LucideIcon,
} from 'lucide-react';
import type { Space, Workspace } from '../../types/api';
import { NavigationDialog, navigateMenu } from './NavigationDialog';
import type { WorkspaceTree } from './workspaceTree';

export interface WorkspaceActionsProps {
  onCreatePage: (spaceId: string | null, parentId: string | null) => void;
  onCustomizeWorkspace: (page: Workspace, focusTitle: boolean) => void;
  onDeleteWorkspace: (id: string) => Promise<void>;
  onUpdatePage: (id: string, changes: Partial<Workspace>) => Promise<void>;
  onMovePage: (id: string, spaceId: string | null, parentId: string | null, index: number) => Promise<void>;
  onExportPage: (id: string) => Promise<void>;
  onSaveSpace: (id: string | null, name: string, description: string) => Promise<void>;
  onDeleteSpace: (id: string) => Promise<void>;
  onOpenSettings: () => void;
}

export type ActionTarget =
  | { kind: 'page'; page: Workspace; anchor?: DOMRect }
  | { kind: 'space'; space: Space; anchor: DOMRect }
  | { kind: 'create' }
  | { kind: 'help'; anchor: DOMRect };

interface WorkspaceActionsDialogProps {
  target: ActionTarget;
  initialMode?: 'move' | 'delete';
  tree: WorkspaceTree;
  actions: WorkspaceActionsProps;
  onDismiss: () => void;
  onNavigate: (action: () => void) => void;
}

const fieldClass = 'block w-full mt-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-[var(--text-primary)] font-normal';

export function WorkspaceActions({ target, initialMode, tree, actions, onDismiss, onNavigate }: WorkspaceActionsDialogProps) {
  const page = target.kind === 'page' ? target.page : undefined;
  const space = target.kind === 'space' ? target.space : undefined;
  const [mode, setMode] = useState<'menu' | 'edit' | 'move' | 'delete'>(
    target.kind === 'create' ? 'edit' : initialMode ?? 'menu'
  );
  const [spaceId, setSpaceId] = useState(page?.space_id ?? null);
  const [parentId, setParentId] = useState(page?.parent_id ?? null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const siblings = tree.children(spaceId, parentId);
  const index = siblings.findIndex((item) => item.id === page?.id);

  const dismiss = () => { if (!pending) onDismiss(); };
  const run = async (action: () => Promise<void>) => {
    setPending(true);
    setError('');
    try {
      await action();
      onDismiss();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save changes. Please try again.');
    } finally {
      setPending(false);
    }
  };
  const open = (panel: typeof mode) => {
    setError('');
    setMode(panel);
  };

  const item = (Icon: LucideIcon, label: string, action: () => void, disabled = false) => (
    <button
      type="button"
      role="menuitem"
      disabled={pending || disabled}
      onClick={action}
      className={`flex w-full items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-[var(--bg-tile)] disabled:opacity-50 disabled:cursor-not-allowed ${Icon === Trash2 ? 'text-[var(--status-error)]' : ''}`}
    >
      <Icon size={15} aria-hidden="true" />
      {label}
    </button>
  );

  const notice = error
    ? <p role="alert" className="p-2 text-[var(--status-error)] break-words">{error}</p>
    : pending && <p role="status" className="px-2 py-1 text-[var(--text-secondary)]">Working…</p>;

  if (mode === 'menu' && target.kind !== 'create') {
    const title = page?.name ?? space?.name ?? 'CampusDocs help';
    return (
      <NavigationDialog key="menu" title={title} anchor={target.anchor} onDismiss={dismiss}>
        <div className="p-1.5">
          <h2 className="text-xs font-semibold px-2.5 py-2 truncate text-[var(--text-secondary)]">{title}</h2>
          {target.kind === 'help' ? (
            <div className="space-y-2 px-2.5 pb-2">
              <p>Use a space to group related pages. Pages outside spaces appear in Private.</p>
              <p>Open a page’s ⋯ menu to add a subpage, move it or export Markdown.</p>
              <p>Use the arrow keys in menus. Press Escape to close a menu or dialog.</p>
              <p>Find uploads across pages in Files. Check usage and diagnostics in Settings.</p>
              <a href="https://github.com/huzz-bitcrafter/CampusDocs#readme" target="_blank" rel="noopener noreferrer"
                className="block underline text-[var(--accent-sky)]">CampusDocs documentation</a>
              <button type="button" className="flex items-center gap-2 py-1 font-semibold text-[var(--accent-sky)]"
                onClick={() => onNavigate(actions.onOpenSettings)}>
                <Settings size={15} aria-hidden="true" /> Open settings
              </button>
            </div>
          ) : (
            <div role="menu" aria-label={title} onKeyDown={navigateMenu} aria-busy={pending}>
              {page && (
                <>
                  {item(Star, page.is_starred ? 'Unstar page' : 'Star page',
                    () => run(() => actions.onUpdatePage(page.id, { is_starred: !page.is_starred })))}
                  {item(page.is_locked ? LockOpen : Lock, page.is_locked ? 'Unlock page' : 'Lock page',
                    () => run(() => actions.onUpdatePage(page.id, { is_locked: !page.is_locked })))}
                  {item(Pencil, 'Rename page', () => onNavigate(() => actions.onCustomizeWorkspace(page, true)), page.is_locked)}
                  {item(SlidersHorizontal, 'Customize page', () => onNavigate(() => actions.onCustomizeWorkspace(page, false)), page.is_locked)}
                  {item(FilePlus2, 'Add a subpage', () => onNavigate(() => actions.onCreatePage(spaceId, page.id)))}
                  {item(FolderInput, 'Move page…', () => open('move'), page.is_locked)}
                  {item(ArrowUp, 'Move up', () => run(() => actions.onMovePage(page.id, spaceId, parentId, index - 1)), page.is_locked || index < 1)}
                  {item(ArrowDown, 'Move down', () => run(() => actions.onMovePage(page.id, spaceId, parentId, index + 1)), page.is_locked || index === siblings.length - 1)}
                  {item(Download, 'Export Markdown', () => run(() => actions.onExportPage(page.id)))}
                  {item(Trash2, 'Delete page', () => open('delete'), page.is_locked)}
                </>
              )}
              {space && (
                <>
                  {item(Pencil, 'Rename space', () => open('edit'))}
                  {item(FilePlus2, 'Add a page', () => onNavigate(() => actions.onCreatePage(space.id, null)))}
                  {item(Trash2, 'Delete space', () => open('delete'))}
                </>
              )}
            </div>
          )}
          {notice}
        </div>
      </NavigationDialog>
    );
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    if (mode === 'delete') {
      if (page) void run(() => actions.onDeleteWorkspace(page.id));
      if (space) void run(() => actions.onDeleteSpace(space.id));
    } else if (mode === 'move' && page) {
      void run(() => actions.onMovePage(page.id, spaceId, parentId, Number(data.get('position'))));
    } else {
      const name = String(data.get('name')).trim();
      if (!name) return setError('Enter a space name.');
      void run(() => actions.onSaveSpace(space?.id ?? null, name, String(data.get('description')).trim()));
    }
  };
  const title = mode === 'delete' ? (page ? 'Delete page' : 'Delete space')
    : mode === 'move' ? 'Move page' : space ? 'Edit space' : 'Create space';
  const destinations = siblings.filter((item) => item.id !== page?.id);
  return (
    <NavigationDialog key="form" title={title} onDismiss={dismiss}>
      <form onSubmit={submit} className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">{title}</h2>
          <button type="button" disabled={pending} onClick={dismiss} className="p-2 rounded-lg hover:bg-[var(--bg-tile)]" aria-label="Close">
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        {mode === 'edit' && (
          <>
            <label className="block font-medium">Space name
              <input data-initial-focus required name="name" maxLength={160} defaultValue={space?.name} className={fieldClass} />
            </label>
            <label className="block font-medium">Description (optional)
              <textarea rows={3} name="description" maxLength={1000} defaultValue={space?.description} className={fieldClass} />
            </label>
          </>
        )}
        {mode === 'move' && page && (
          <>
            <p className="break-words">Move “{page.name}” and its subpages together.</p>
            <label className="block font-medium">Space
              <select data-initial-focus value={spaceId ?? ''} className={fieldClass} onChange={(event) => {
                setSpaceId(event.target.value || null);
                setParentId(null);
              }}>
                <option value="">Private</option>
                {tree.groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
              </select>
            </label>
            <label className="block font-medium">Parent page
              <select value={parentId ?? ''} className={fieldClass} onChange={(event) => setParentId(event.target.value || null)}>
                <option value="">No parent</option>
                {tree.options(spaceId, page.id).map(({ page: parent, depth }) => (
                  <option key={parent.id} value={parent.id}>{'— '.repeat(depth)}{parent.name}</option>
                ))}
              </select>
            </label>
            <label className="block font-medium">Position
              <select key={`${spaceId}:${parentId}`} name="position" className={fieldClass}
                defaultValue={index >= 0 ? index : destinations.length}>
                <option value={0}>First</option>
                {destinations.map((sibling, i) => <option key={sibling.id} value={i + 1}>After {sibling.name}</option>)}
              </select>
            </label>
          </>
        )}
        {mode === 'delete' && (
          <p className="break-words leading-relaxed">
            {page
              ? `Delete “${page.name}” and all its files, chats and media permanently? Its subpages will move to the top level.`
              : `Delete “${space?.name}”? Its pages and subpages will move to Private. Their content will be preserved.`}
          </p>
        )}
        {notice}
        <div className="flex justify-end gap-2">
          <button type="button" disabled={pending} onClick={dismiss} className="rounded-lg px-4 py-2 border border-[var(--border-strong)] hover:bg-[var(--bg-tile)]">Cancel</button>
          <button type="submit" disabled={pending}
            className={`rounded-lg px-4 py-2 text-white font-semibold disabled:opacity-60 ${mode === 'delete' ? 'bg-red-700 hover:bg-red-800' : 'bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)]'}`}>
            {mode === 'edit' && space ? 'Save changes' : title}
          </button>
        </div>
      </form>
    </NavigationDialog>
  );
}
