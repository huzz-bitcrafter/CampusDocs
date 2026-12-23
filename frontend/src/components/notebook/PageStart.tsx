import type { Workspace } from '../../types/api';
import { parsePageLink } from '../home/quickPages';

interface Props {
  page: Workspace;
  hasSources: boolean;
  onUpload: () => void;
  onEdit: () => void;
}

/** Link imports and study tools have separate milestones. Keep their initial pages usable. */
export function PageStart({ page, hasSources, onUpload, onEdit }: Props) {
  const raw = page.properties_json?.pending_source_url;
  const link = typeof raw === 'string' ? parsePageLink(raw) : null;
  if (!link && (hasSources || !page.page_type || page.page_type === 'document')) return null;
  const info = {
    notes: page.description || 'Start with a description or add your first source.',
    flashcards: 'Add study material for this deck. Card creation is coming later.',
    quiz: 'Add study material for this quiz. Question generation is coming later.',
    canvas: 'Canvas tools are coming in P2. You can collect sources here now.',
  };
  const message = info[page.page_type as keyof typeof info];
  if (!message && !link) return null;
  return (
    <aside className="flex flex-wrap mx-3 mb-2 gap-2 items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-island)] text-[13px] px-3 py-2">
      {link ? <span className="flex-1 min-w-36 break-words">
        <a href={link.url} target="_blank" rel="noopener noreferrer" className="underline">{link.host}</a>
        {' '}· Import this link to use it in chat.
      </span> : <p className="flex-1 min-w-36 break-words line-clamp-2">{message}</p>}
      {!page.is_locked && page.page_type === 'notes' &&
        <button type="button" onClick={onEdit} className="underline">Edit description</button>}
      {!page.is_locked && (!hasSources || link) &&
        <button type="button" onClick={onUpload} className="rounded-lg bg-blue-700 px-3 py-1.5 text-white">Add a source</button>}
    </aside>
  );
}
