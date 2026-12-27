import { useEffect, useState } from 'react';
import {
  BookOpenText, CalendarDays, CircleHelp, Clock, Ellipsis, FileText, Film, Layers, Presentation, Shapes,
  Star, type LucideIcon,
} from 'lucide-react';
import type { DueItem, CalendarItems } from '../../api/expansionTypes';
import { apiClient } from '../../api/client';
import { CampusDocsApiError, type HomeSummary, type NewPage, type PageType, type Space, type Workspace } from '../../types/api';
import { ErrorBanner } from '../common/ErrorBanner';
import { NavigationDialog, navigateMenu } from '../layout/NavigationDialog';
import { ReadingStack } from './ReadingStack';
import { QuickStartCards } from './QuickStartCards';
import { greeting, visitedAt } from './quickPages';

interface Props {
  onOpenCalendar?: () => void;
  name: string;
  spaces: Space[];
  workspaces: Workspace[];
  activeSpaceId: string | null;
  onQuickCreate: (page: NewPage) => Promise<void>;
  onOpenWorkspace: (id: string) => void;
  onRename: (page: Workspace) => void;
  onUpdatePage: (id: string, changes: Partial<Workspace>) => Promise<void>;
  onDelete: (page: Workspace) => void;
}

const icons: Record<PageType, LucideIcon> = {
  notes: BookOpenText, document: FileText, video: Film, flashcards: Layers,
  quiz: CircleHelp, canvas: Shapes, slides: Presentation,
};
const panel = 'min-w-0 p-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-island)]';
const menuButton = 'w-full px-3 py-2 rounded-lg text-left hover:bg-[var(--bg-tile)] disabled:opacity-50';

function count(value: number, unit: string) {
  return `${value} ${unit}${value === 1 ? '' : 's'}`;
}

function RecentPages({
  pages, spaces, now, onOpenWorkspace, onRename, onDelete, onUpdatePage,
}: Pick<Props, 'spaces' | 'onOpenWorkspace' | 'onRename' | 'onDelete' | 'onUpdatePage'> & {
  pages: Workspace[]; now: number;
}) {
  const [target, setTarget] = useState<{ page: Workspace; anchor: DOMRect }>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const close = () => {
    setTarget(undefined);
    setError('');
  };
  const star = async (page: Workspace) => {
    setSaving(true);
    try {
      await onUpdatePage(page.id, { is_starred: !page.is_starred });
      close();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Please try again.');
    } finally {
      setSaving(false);
    }
  };
  if (!pages.length) return <p className="mt-3 text-sm text-[var(--text-secondary)]">Pages you open will appear here.</p>;

  return (
    <>
      <ul className="mt-3 divide-y divide-[var(--border-hairline)]">
        {pages.slice(0, 8).map(page => {
          const Icon = icons[page.page_type ?? 'document'];
          const group = spaces.find(space => space.id === page.space_id)?.name ?? 'Private';
          return (
            <li key={page.id} className="flex items-center rounded-lg hover:bg-[var(--bg-tile)]">
              <button className="flex min-w-0 flex-1 items-center gap-3 rounded-lg py-3 px-2 text-sm text-left"
                type="button" onClick={() => onOpenWorkspace(page.id)} title={page.name}>
                <Icon size={17} aria-hidden="true" className="shrink-0 text-[var(--accent-sky)]" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 font-medium">
                    <span className="truncate">{page.name}</span>
                    {page.is_starred && <Star size={13} className="shrink-0 text-[var(--status-warning)]" fill="currentColor" role="img" aria-label="Starred" />}
                  </span>
                  <span className="flex flex-wrap gap-x-3 text-xs text-[var(--text-secondary)]">
                    <span className="truncate">{group}</span>
                    {page.last_opened_at && <time dateTime={page.last_opened_at}>{visitedAt(page.last_opened_at, now)}</time>}
                  </span>
                </span>
              </button>
              <button type="button" aria-label={`Recent page actions for ${page.name}`} aria-haspopup="dialog"
                className="p-2 rounded-lg hover:bg-[var(--bg-tile-hover)]"
                onClick={event => setTarget({ page, anchor: event.currentTarget.getBoundingClientRect() })}>
                <Ellipsis size={17} aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
      {target && (
        <NavigationDialog title={target.page.name} anchor={target.anchor} onDismiss={() => !saving && close()}>
          <div role="menu" aria-label={target.page.name} className="p-1.5" onKeyDown={navigateMenu} aria-busy={saving}>
            <button type="button" role="menuitem" className={menuButton} disabled={saving}
              onClick={() => { close(); onOpenWorkspace(target.page.id); }}>Open page</button>
            <button type="button" role="menuitem" className={menuButton} disabled={saving || target.page.is_locked}
              onClick={() => { close(); onRename(target.page); }}>Rename page</button>
            <button type="button" role="menuitem" className={menuButton} disabled={saving}
              onClick={() => void star(target.page)}>{target.page.is_starred ? 'Unstar page' : 'Star page'}</button>
            <button type="button" role="menuitem" className={`${menuButton} text-[var(--status-error)]`}
              disabled={saving || target.page.is_locked} onClick={() => { close(); onDelete(target.page); }}>Delete page</button>
          </div>
          {error && <p role="alert" className="px-3 pb-2 text-[var(--status-error)]">{error}</p>}
        </NavigationDialog>
      )}
    </>
  );
}

export function HomeOverview(props: Props) {
  const { workspaces, spaces, name } = props;
  const [now, setNow] = useState(Date.now);
  const [summary, setSummary] = useState<HomeSummary>();
  const [failure, setFailure] = useState<Error>();
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    let current = true;
    setFailure(undefined);
    void apiClient.getHomeSummary().then(data => {
      if (current) setSummary(data);
    }).catch(cause => {
      if (current) setFailure(cause instanceof Error ? cause : new Error('Please try again.'));
    });
    return () => { current = false; };
  }, [workspaces, spaces, refresh]);

  const [dueItems, setDueItems] = useState<DueItem[]>([]);
  const [calendar, setCalendar] = useState<CalendarItems>();
  const [calendarError, setCalendarError] = useState('');
  useEffect(() => {
    let current = true;
    void Promise.all([apiClient.getDueSoon(), apiClient.getCalendarItems()]).then(([due, items]) => {
      if (current) { setDueItems(due.items); setCalendar(items); setCalendarError(''); }
    }).catch(cause => { if (current) setCalendarError(cause instanceof Error ? cause.message : 'Could not load your calendar.'); });
    return () => { current = false; };
  }, [refresh, workspaces]);
  const today = new Date(now);
  const counts = summary?.counts;
  const due = dueItems.slice(0, 4);
  const upcoming = calendar?.events.filter(event => Date.parse(event.ends_at) >= now)
    .sort((a,b) => Date.parse(a.starts_at)-Date.parse(b.starts_at)).slice(0, 3) ?? [];


  return (
    <div className="space-y-7 @container">
      <div className="reading-header flex items-center justify-between gap-4 min-h-16">
        <div className="min-w-0">
        <h1 className="text-[26px] sm:text-[32px] font-semibold leading-tight tracking-[-0.035em] break-words">{greeting(name, today.getHours())}</h1>
        {counts && <p className="text-xs mt-2 text-[var(--text-muted)]">
          {count(counts.pages, 'page')} · {count(counts.spaces, 'space')} · {count(counts.files, 'file')}
        </p>}
        </div>
        <ReadingStack />
      </div>
      <QuickStartCards {...props} />
      <div className="grid items-start gap-4 @[720px]:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <section className={panel} aria-labelledby="recently-visited-heading">
          <h2 id="recently-visited-heading" className="font-semibold text-sm">Recently visited</h2>
          {failure ? <ErrorBanner tone="error" title="Could not load recent pages" message={failure.message}
            code={failure instanceof CampusDocsApiError ? failure.code : undefined}
            actionLabel="Retry" onAction={() => setRefresh(value => value + 1)} />
            : summary ? <RecentPages {...props} pages={summary.recent} now={now} />
              : <p role="status" className="mt-3 text-sm text-[var(--text-secondary)]">Loading recent pages…</p>}
        </section>
        <div className="min-w-0 space-y-4">
          <section className={panel} aria-label="Due soon">
            <h2 className="flex items-center gap-2 text-sm font-semibold"><Clock size={16} aria-hidden="true" />Due soon</h2>
            {due.length ? <ul className="mt-2">
              {due.map(page => (
                <li key={page.kind+page.id}>
                  <button type="button" className="flex w-full gap-2 justify-between items-center rounded-lg p-2 text-sm hover:bg-[var(--bg-tile)]"
                    onClick={() => props.onOpenWorkspace(page.workspace_id)}>
                    <span className="truncate">{page.title}</span>
                    <time dateTime={page.due_at} className="shrink-0 text-xs text-[var(--text-secondary)]">
                      {Date.parse(page.due_at) < now ? 'Overdue · ' : ''}
                      {new Date(page.due_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                    </time>
                  </button>
                </li>
              ))}
            </ul> : <p className="mt-2 text-sm text-[var(--text-secondary)]">Nothing due in the next 14 days. Set a due date from a page menu.</p>}
          </section>
          <section className={panel} aria-label="Calendar">
            <h2 className="flex items-center gap-2 text-sm font-semibold"><CalendarDays size={16} aria-hidden="true" />Calendar</h2>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">{today.toLocaleDateString(undefined, { dateStyle: 'full' })}</p>
            <div className="mt-3 flex gap-1" role="group" aria-label="Next seven days">{Array.from({length:7},(_,index)=>{
              const date=new Date(now); date.setDate(date.getDate()+index);
              return <span key={index} className={'flex-1 rounded-lg py-2 text-center text-xs '+(index===0?'bg-[var(--accent-soft)] text-[var(--accent-sky)]':'text-[var(--text-muted)]')}>
                <span className="block">{date.toLocaleDateString(undefined,{weekday:'narrow'})}</span><strong className="mt-1 block tabular-nums">{date.getDate()}</strong>
              </span>;
            })}</div>
            {upcoming.map(event=><button key={event.id} type="button" onClick={props.onOpenCalendar} className="block w-full py-2 text-left text-sm hover:underline"><span className="block truncate">{event.title}</span><time className="text-xs text-[var(--text-muted)]" dateTime={event.starts_at}>{new Date(event.starts_at).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</time></button>)}
            {calendar&&!upcoming.length&&<p className="mt-3 text-xs text-[var(--text-secondary)]">No upcoming events.</p>}
            {props.onOpenCalendar&&<button type="button" onClick={props.onOpenCalendar} className="mt-3 text-xs font-medium text-[var(--accent-sky)] underline">Open calendar</button>}
            {calendarError&&<p role="alert" className="mt-3 text-xs">{calendarError} <button type="button" className="underline" onClick={()=>setRefresh(value=>value+1)}>Retry</button></p>}
          </section>
        </div>
      </div>
    </div>
  );
}

export function ConfirmPageDelete({ page, onClose, onDelete }: {
  page: Workspace; onClose: () => void; onDelete: (id: string) => Promise<void>;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const remove = async () => {
    setPending(true);
    try {
      await onDelete(page.id);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete this page. Try again.');
      setPending(false);
    }
  };
  return (
    <NavigationDialog title="Delete page" onDismiss={() => !pending && onClose()}>
      <div className="space-y-4 p-5">
        <h2 className="font-semibold text-base">Delete page</h2>
        <p className="break-words">Permanently delete “{page.name}” and its files, chats and media? Subpages will move to the top level.</p>
        {error && <p role="alert" className="text-[var(--status-error)]">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="px-4 py-2 rounded-lg border border-[var(--border-strong)]"
            disabled={pending} onClick={onClose}>Cancel</button>
          <button type="button" className="px-4 py-2 rounded-lg bg-red-700 text-white font-semibold"
            disabled={pending || page.is_locked} onClick={() => void remove()}>{pending ? 'Deleting…' : 'Delete page'}</button>
        </div>
      </div>
    </NavigationDialog>
  );
}
