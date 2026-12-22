import type { Space, Workspace } from '../../types/api';

type Location = string | null;

/** Match the server's insertion order, including ties on pre-existing pages. */
function compareOrder(a: Space | Workspace, b: Space | Workspace) {
  return (a.sort_order ?? 0) - (b.sort_order ?? 0)
    || a.created_at.localeCompare(b.created_at)
    || a.id.localeCompare(b.id);
}

export function workspaceTree(spaces: Space[], pages: Workspace[]) {
  const groups = [...spaces].sort(compareOrder);
  const ordered = [...pages].sort(compareOrder);
  const byId = new Map(pages.map((page) => [page.id, page]));
  const byParent = new Map<string, Workspace[]>();
  const parentKey = (spaceId: Location, parentId: Location) =>
    parentId ? `page-${parentId}` : `space-${spaceId}`;

  for (const page of ordered) {
    const key = parentKey(page.space_id ?? null, page.parent_id ?? null);
    const siblings = byParent.get(key) ?? [];
    siblings.push(page);
    byParent.set(key, siblings);
  }

  function children(spaceId: Location, parentId: Location = null): Workspace[] {
    return byParent.get(parentKey(spaceId, parentId)) ?? [];
  }

  // Omitting a branch excludes the entire subtree from possible move targets.
  function options(spaceId: Location, omitId?: string) {
    const result: { page: Workspace; depth: number }[] = [];
    function visit(parentId: Location, depth: number) {
      for (const page of children(spaceId, parentId)) {
        if (page.id === omitId) continue;
        result.push({ page, depth });
        visit(page.id, depth + 1);
      }
    }
    visit(null, 0);
    return result;
  }

  // A drop specifies a position *after* removing the source from its old siblings.
  function placement(id: string, spaceId: Location, target?: Workspace, edge: DropEdge = 'inside') {
    const source = byId.get(id);
    if (!source || source.is_locked || target?.id === id) return;
    const parentId = (edge === 'inside' ? target?.id : target?.parent_id) ?? null;
    let ancestor = parentId;
    while (ancestor) {
      if (ancestor === id) return;
      ancestor = byId.get(ancestor)?.parent_id ?? null;
    }
    const others = children(spaceId, parentId).filter((page) => page.id !== id);
    let index = others.length;
    if (target && edge !== 'inside') {
      index = others.findIndex((page) => page.id === target.id);
      if (index < 0) return;
      if (edge === 'after') index++;
    }
    return { spaceId, parentId, index };
  }

  return { groups, children, options, placement, starred: ordered.filter((page) => page.is_starred) };
}

export type DropEdge = 'before' | 'after' | 'inside';
export type WorkspaceTree = ReturnType<typeof workspaceTree>;
