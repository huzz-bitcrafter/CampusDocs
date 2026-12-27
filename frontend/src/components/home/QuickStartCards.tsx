import { useState } from 'react';
import { CircleHelp, FilePenLine, FileUp, Layers, Link, Shapes, type LucideIcon } from 'lucide-react';
import { CampusDocsApiError, type NewPage, type Space, type Workspace } from '../../types/api';
import { ErrorBanner } from '../common/ErrorBanner';
import { NavigationDialog } from '../layout/NavigationDialog';
import { parsePageLink, quickPage, type QuickStart } from './quickPages';

interface Props {
  spaces: Space[];
  workspaces: Workspace[];
  activeSpaceId: string | null;
  onQuickCreate: (page: NewPage) => Promise<void>;
}

const cards: { id: QuickStart; title: string; hint: string; icon: LucideIcon; badge?: string }[] = [
  { id: 'notes', title: 'New page', hint: 'Start a notes page', icon: FilePenLine },
  { id: 'upload', title: 'Upload a file', hint: 'PDF, TXT or Markdown', icon: FileUp, badge: 'Most popular' },
  { id: 'link', title: 'Paste a link', hint: 'Save a video or website', icon: Link },
  { id: 'flashcards', title: 'Flashcards', hint: 'Start a deck page', icon: Layers },
  { id: 'quiz', title: 'Quiz', hint: 'Start a quiz page', icon: CircleHelp },
  { id: 'canvas', title: 'Canvas', hint: 'Map ideas on a canvas', icon: Shapes },
];

export function QuickStartCards({ spaces, workspaces, activeSpaceId, onQuickCreate }: Props) {
  const [choice, setChoice] = useState(activeSpaceId);
  const [pending, setPending] = useState<QuickStart | null>(null);
  const [failure, setFailure] = useState<{ code?: string; message: string }>();
  const [link, setLink] = useState<string | null>(null);
  const spaceId = spaces.find(space => space.id === choice)?.id ?? null;
  const parsed = link && parsePageLink(link);
  const dismiss = () => {
    if (pending) return;
    setLink(null);
    setFailure(undefined);
  };

  const create = async (id: QuickStart) => {
    if (pending) return;
    setFailure(undefined);
    if (id === 'link' && link === null) {
      setLink('');
      return;
    }
    const page = quickPage(id, spaceId, workspaces, link ?? '');
    if (!page) {
      setFailure({ code: 'INVALID_URL', message: 'Enter an HTTP or HTTPS website address or a single YouTube video link.' });
      return;
    }
    setPending(id);
    try {
      await onQuickCreate(page);
      setLink(null);
    } catch (cause) {
      setFailure({
        code: cause instanceof CampusDocsApiError ? cause.code : undefined,
        message: cause instanceof Error ? cause.message : 'Please check your connection and try again.',
      });
    } finally {
      setPending(null);
    }
  };

  const error = failure && (
    <ErrorBanner tone="error" title={failure.code === 'INVALID_URL' ? 'Check the link' : 'Could not create page'}
      {...failure} onDismiss={() => setFailure(undefined)} />
  );

  return (
    <section aria-labelledby="quick-start-heading" className="@container space-y-4">
      <div className="flex items-center flex-wrap justify-between gap-2">
        <h2 id="quick-start-heading" className="font-medium text-sm text-[var(--text-secondary)]">What would you like to work on?</h2>
        <label className="flex max-w-full items-center gap-2 text-sm">
          <span className="shrink-0 text-[var(--text-secondary)]">Create in</span>
          <select value={spaceId ?? ''} disabled={pending !== null} onChange={event => setChoice(event.target.value || null)}
            className="min-w-0 max-w-52 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-island)] px-3 py-2">
            <option value="">Private</option>
            {spaces.map(space => <option key={space.id} value={space.id}>{space.name}</option>)}
          </select>
        </label>
      </div>
      <div className="grid grid-cols-1 @[250px]:grid-cols-2 @[500px]:grid-cols-3 @[990px]:grid-cols-6 gap-3">
        {cards.map(({ id, title, hint, icon: Icon, badge }) => (
          <div key={id} className="relative flex min-h-[132px] flex-col p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-island)] hover:border-[var(--accent-sky)] hover:bg-[var(--bg-island-hover)] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--accent-sky)] has-disabled:opacity-60">
            <div className="flex items-center flex-wrap gap-2">
              <span className="ui-glyph" data-tool={id}><Icon size={18} aria-hidden="true" /></span>
              {badge && <span className="rounded-md bg-[var(--bg-tile)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">{badge}</span>}
            </div>
            <button type="button" disabled={pending !== null} onClick={() => void create(id)}
              aria-label={title} aria-describedby={`home-${id}-hint`} aria-busy={pending === id}
              aria-haspopup={id === 'link' ? 'dialog' : undefined}
              className="font-semibold text-left text-sm mt-2.5 after:absolute after:inset-0 after:rounded-xl focus:outline-none">
              {title}
            </button>
            <span id={`home-${id}-hint`} className="text-xs leading-relaxed text-[var(--text-secondary)] mt-1">
              {pending === id ? 'Creating page…' : hint}
            </span>
          </div>
        ))}
      </div>
      {link === null ? error : (
        <NavigationDialog title="Paste a link" onDismiss={dismiss}>
          <form className="p-5 space-y-4" onSubmit={event => {
            event.preventDefault();
            void create('link');
          }}>
            <h2 className="font-semibold text-base">Paste a link</h2>
            <p className="text-[var(--text-secondary)]">Create a page, then review the address or add a transcript before importing.</p>
            <label className="block font-medium">Website or YouTube video URL
              <input type="text" inputMode="url" data-initial-focus autoComplete="off" value={link}
                placeholder="https://" maxLength={2048} disabled={pending !== null}
                aria-invalid={failure?.code === 'INVALID_URL'}
                onChange={event => { setLink(event.target.value); setFailure(undefined); }}
                className="block w-full mt-1.5 bg-[var(--bg-canvas)] rounded-lg border border-[var(--border-strong)] px-3 py-2" />
            </label>
            {parsed && <p role="status" className="break-words">{parsed.video ? 'YouTube video' : parsed.host}</p>}
            {error}
            <div className="flex justify-end gap-2">
              <button type="button" disabled={pending !== null} onClick={dismiss}
                className="px-4 py-2 rounded-lg border border-[var(--border-strong)]">Cancel</button>
              <button type="submit" disabled={pending !== null} className="px-4 py-2 rounded-lg text-white font-semibold bg-[var(--accent-primary)]">
                {pending ? 'Creating page…' : 'Continue'}
              </button>
            </div>
          </form>
        </NavigationDialog>
      )}
    </section>
  );
}
