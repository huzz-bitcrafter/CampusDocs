import { useState, type DragEvent } from 'react';
import {
  BookOpenText, ChevronDown, ChevronRight, CircleHelp, Ellipsis, FileText, Film, FolderClosed,
  Layers, Lock, Plus, Presentation, Shapes, Star, X, type LucideIcon,
} from 'lucide-react';
import type { PageType, Space, Workspace } from '../../types/api';
import type { ActionTarget, WorkspaceActionsProps } from './WorkspaceActions';
import type { DropEdge, WorkspaceTree } from './workspaceTree';

interface Props extends Pick<WorkspaceActionsProps, 'onCreatePage' | 'onMovePage'> {
  tree: WorkspaceTree;
  selectedId?: string;
  onOpenWorkspace: (id: string) => void;
  onShowActions: (target: ActionTarget) => void;
}

const pageIcons: Record<PageType, LucideIcon> = {
  document: FileText, video: Film, quiz: CircleHelp, notes: BookOpenText,
  slides: Presentation, canvas: Shapes, flashcards: Layers,
};
const iconButton = 'grid place-items-center shrink-0 size-8 hover:bg-[var(--bg-tile-hover)] rounded-lg';
const labels = 'flex min-w-0 flex-1 items-center gap-2 h-8 text-left rounded-lg';
const hovered = 'hover:bg-[var(--bg-rail-hover)]';
const selected = 'bg-[var(--bg-rail-active)] text-[var(--bg-rail-text-active)]';
const indicators = {
  before: 'shadow-[inset_0_2px_var(--accent-sky)]',
  after: 'shadow-[inset_0_-2px_var(--accent-sky)]',
  inside: 'ring-inset ring-2 ring-[var(--accent-sky)] bg-[var(--bg-callout)]',
};

export function WorkspacePageTree({ tree, selectedId, onOpenWorkspace, onShowActions, onMovePage, onCreatePage }: Props) {
  const [collapsed, setCollapsed] = useState(new Set<string>());
  const [dragging, setDragging] = useState('');
  const [over, setOver] = useState<{ key: string; edge: DropEdge }>();
  const [moving, setMoving] = useState(false);
  const [error, setError] = useState('');

  const toggle = (key: string) => setCollapsed((previous) => {
    const next = new Set(previous);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    return next;
  });

  const clearDrag = () => {
    setDragging('');
    setOver(undefined);
  };

  function dropTarget(key: string, spaceId: string | null, target?: Workspace) {
    // Drop onto the middle of a title to nest, or along its edges to reorder.
    const destination = (event: DragEvent) => {
      if (!dragging || moving) return;
      const { top, height } = event.currentTarget.getBoundingClientRect();
      const y = (event.clientY - top) / height;
      const edge = !target ? 'inside' : y < 0.25 ? 'before' : y > 0.75 ? 'after' : 'inside';
      const result = tree.placement(dragging, spaceId, target, edge);
      if (!result) return;
      event.preventDefault();
      return { ...result, edge } as const;
    };
    return {
      onDragOver(event: DragEvent) {
        const dest = destination(event);
        if (!dest) return;
        event.dataTransfer.dropEffect = 'move';
        if (over?.key !== key || over.edge !== dest.edge) setOver({ key, edge: dest.edge });
      },
      onDragLeave(event: DragEvent) {
        const enteringChild = event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget);
        if (over?.key === key && !enteringChild) setOver(undefined);
      },
      async onDrop(event: DragEvent) {
        const dest = destination(event);
        clearDrag();
        if (!dest) return;
        setMoving(true);
        setError('');
        try {
          await onMovePage(dragging, dest.spaceId, dest.parentId, dest.index);
          if (dest.edge === 'inside' && collapsed.has(key)) toggle(key);
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : 'Could not move page. Please try again.');
        } finally {
          setMoving(false);
        }
      },
    };
  }

  function pages(spaceId: string | null, parentId: string | null = null, depth = 0) {
    return (
      <ul>
        {tree.children(spaceId, parentId).map((page) => {
          const open = !collapsed.has(page.id);
          const Chevron = open ? ChevronDown : ChevronRight;
          const Icon = pageIcons[page.page_type ?? 'document'];
          const hasChildren = tree.children(spaceId, page.id).length > 0;
          const active = page.id === selectedId;
          return (
            <li key={page.id}>
              <div
                {...dropTarget(page.id, spaceId, page)}
                style={{ paddingLeft: Math.min(depth, 5) * 12 }}
                className={`flex items-center rounded-lg ${active ? selected : hovered} ${over?.key === page.id ? indicators[over.edge] : ''}`}
              >
                {hasChildren ? (
                  <button type="button" aria-label={`Subpages of ${page.name}`} aria-expanded={open}
                    className={iconButton} onClick={() => toggle(page.id)}>
                    <Chevron size={14} aria-hidden="true" />
                  </button>
                ) : <span className="w-8 shrink-0" />}
                <button type="button" className={labels} aria-label={`Open ${page.name}`}
                  aria-current={active ? 'location' : undefined} title={page.name}
                  aria-description={page.is_locked ? 'Locked' : undefined}
                  draggable={!page.is_locked && !moving}
                  onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = 'move';
                    event.dataTransfer.setData('application/x-campusdocs-page', page.id);
                    setDragging(page.id);
                  }}
                  onDragEnd={clearDrag} onClick={() => onOpenWorkspace(page.id)}>
                  <Icon size={14} className="shrink-0" aria-hidden="true" />
                  <span className="truncate">{page.name}</span>
                  {page.is_locked && <Lock size={13} aria-label="Locked" role="img" className="shrink-0" />}
                </button>
                <button type="button" className={iconButton} aria-label={`Page actions for ${page.name}`}
                  aria-haspopup="dialog"
                  onClick={(event) => onShowActions({ kind: 'page', page, anchor: event.currentTarget.getBoundingClientRect() })}>
                  <Ellipsis size={16} aria-hidden="true" />
                </button>
              </div>
              {hasChildren && open && pages(spaceId, page.id, depth + 1)}
            </li>
          );
        })}
      </ul>
    );
  }

  function group(space: Space | null) {
    const spaceId = space?.id ?? null;
    const key = `space-${spaceId}`;
    const name = space?.name ?? 'Private';
    const open = !collapsed.has(key);
    const Chevron = open ? ChevronDown : ChevronRight;
    const Icon = space ? FolderClosed : Lock;
    return (
      <section key={key} aria-label={name} className="mt-1">
        <div {...dropTarget(key, spaceId)}
          className={`flex items-center rounded-lg ${hovered} ${over?.key === key ? indicators.inside : ''}`}>
          <button type="button" aria-expanded={open} title={space?.description || name}
            className={`${labels} px-2 font-semibold text-[var(--text-primary)]`} onClick={() => toggle(key)}>
            <Chevron size={14} className="shrink-0" aria-hidden="true" />
            <Icon size={15} className="shrink-0" aria-hidden="true" />
            <span className="truncate">{name}</span>
          </button>
          {space && (
            <button type="button" className={iconButton} aria-label={`Space actions for ${name}`}
              aria-haspopup="dialog"
              onClick={(event) => onShowActions({ kind: 'space', space, anchor: event.currentTarget.getBoundingClientRect() })}>
              <Ellipsis size={16} aria-hidden="true" />
            </button>
          )}
        </div>
        {open && (
          <>
            {tree.children(spaceId).length ? pages(spaceId) : (
              <p className="ml-8 text-xs py-1">{space ? 'No pages yet' : 'Keep drafts private here'}</p>
            )}
            <button type="button" className={`${labels} ${hovered} w-full pl-8 text-[var(--accent-sky)]`}
              aria-label={`Add a page to ${name}`} onClick={() => onCreatePage(spaceId, null)}>
              <Plus size={14} aria-hidden="true" /> Add a page
            </button>
          </>
        )}
      </section>
    );
  }

  return (
    <div className="pt-2 mt-2 border-t border-[var(--bg-rail-border)]">
      {moving && <p role="status" className="px-2">Moving page…</p>}
      {error && <div role="alert" className="flex items-center p-2 text-[var(--status-error)]">
        <p className="flex-1 break-words">{error}</p>
        <button type="button" className={iconButton} aria-label="Dismiss" onClick={() => setError('')}>
          <X size={15} aria-hidden="true" />
        </button>
      </div>}
      {tree.starred.length > 0 && (
        <section aria-label="Starred" className="mb-2">
          <h2 className="px-2 py-1.5 font-semibold">Starred</h2>
          {tree.starred.map((page) => (
            <button key={page.id} type="button" title={page.name} aria-label={`Open starred page ${page.name}`}
              onClick={() => onOpenWorkspace(page.id)} className={`${labels} px-2 w-full ${hovered}`}>
              <Star className="shrink-0 text-[var(--status-warning)]" size={14} fill="currentColor" aria-hidden="true" />
              <span className="truncate">{page.name}</span>
            </button>
          ))}
        </section>
      )}
      <div className="flex items-center justify-between">
        <h2 className="px-2 font-semibold">Spaces</h2>
        <button type="button" className={iconButton} aria-label="Create space" title="Create space" aria-haspopup="dialog"
          onClick={() => onShowActions({ kind: 'create' })}>
          <Plus size={17} aria-hidden="true" />
        </button>
      </div>
      {tree.groups.map(group)}
      {group(null)}
    </div>
  );
}
