import { useState, type FormEvent } from 'react';
import { Download, Pencil, RefreshCw, SlidersHorizontal, Trash2, type LucideIcon } from 'lucide-react';
import { apiClient } from '../../api/client';
import type { DocumentItem } from '../../types/api';
import { saveBlob } from '../../utils/pageLocation';
import { NavigationDialog, navigateMenu } from '../layout/NavigationDialog';
import { parseRange, rangeTime } from './sourceRange';

interface Props {
  doc: DocumentItem;
  anchor: DOMRect;
  locked?: boolean;
  onRefresh?: () => Promise<void>;
  onDeleteSource?: (doc: DocumentItem) => Promise<void>;
  onDismiss: () => void;
}

const input = 'mt-1 px-2 py-2 rounded-lg w-full border border-[var(--border-strong)] bg-[var(--bg-canvas)]';
const button = 'rounded-lg px-3 py-2 font-medium disabled:opacity-50 hover:bg-[var(--bg-tile)]';

export function SourceActions({ doc, anchor, locked, onRefresh, onDeleteSource, onDismiss }: Props) {
  const [mode, setMode] = useState<'menu' | 'rename' | 'range' | 'delete'>('menu');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const { workspace_id: wid, id, scope_range_json: range } = doc;
  const title = doc.display_name || doc.original_filename;
  const video = doc.source_type === 'youtube';
  const ready = doc.status === 'ready' || doc.status === 'low_quality_warning';
  const dismiss = () => { if (!pending) onDismiss(); };
  const run = async (action: () => Promise<unknown>, refresh = true) => {
    if (pending) return;
    setPending(true);
    setError('');
    try {
      await action();
      if (refresh) await onRefresh?.();
      onDismiss();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not complete this action. Try again.');
    } finally {
      setPending(false);
    }
  };
  const notice = error
    ? <p role="alert" className="p-2 text-[var(--status-error)] break-words">{error}</p>
    : pending && <p role="status" className="px-2 py-1">Working…</p>;

  if (mode === 'menu') {
    const item = (Icon: LucideIcon, label: string, action: () => void, disabled = locked) => (
      <button type="button" role="menuitem" disabled={pending || disabled} onClick={action}
        className={`${button} flex items-center gap-2.5 w-full ${Icon === Trash2 ? 'text-[var(--status-error)]' : ''}`}>
        <Icon size={15} aria-hidden="true" />{label}
      </button>
    );
    const open = (next: 'rename' | 'range' | 'delete') => { setError(''); setMode(next); };
    return (
      <NavigationDialog key="menu" title={title} anchor={anchor} onDismiss={dismiss}>
        <div className="p-1.5">
          <h2 className="px-3 py-1.5 text-xs font-semibold truncate" title={title}>{title}</h2>
          {locked && <p className="px-3 py-1 text-xs">Unlock this page to edit sources.</p>}
          {doc.error_message && <p className="px-3 py-1 text-xs break-words">{doc.error_message}</p>}
          <div role="menu" aria-label="Source actions" onKeyDown={navigateMenu}>
            {item(Pencil, 'Rename source', () => open('rename'))}
            {item(SlidersHorizontal, video ? 'Time range' : 'Page range', () => open('range'), locked || !ready)}
            {item(RefreshCw, doc.status === 'failed' ? 'Retry extraction' : 'Reprocess source',
              () => void run(() => apiClient.reprocessSource(wid, id)), locked || (!ready && doc.status !== 'failed'))}
            {!doc.source_url && item(Download, 'Download', () => void run(async () => {
              saveBlob(await apiClient.downloadDocument(wid, id), doc.original_filename);
            }, false), false)}
            {onDeleteSource && item(Trash2, 'Delete source', () => open('delete'))}
          </div>
          {notice}
        </div>
      </NavigationDialog>
    );
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (locked || pending) return;
    const data = new FormData(event.currentTarget);
    if (mode === 'delete' && onDeleteSource) {
      void run(() => onDeleteSource(doc), false);
    } else if (mode === 'rename') {
      const name = String(data.get('name')).trim();
      if (!name) return setError('Enter a source name.');
      void run(() => apiClient.updateSource(wid, id, { display_name: name === doc.original_filename ? null : name }));
    } else if (mode === 'range') {
      void run(() => apiClient.updateSource(wid, id, {
        scope_range_json: parseRange(doc, String(data.get('from')), String(data.get('to'))),
      }));
    }
  };
  const heading = mode === 'delete' ? 'Delete source' : mode === 'rename' ? 'Rename source'
    : video ? 'Time range' : 'Page range';
  const start = video ? rangeTime(range?.start_sec ?? 0) : range?.page_start ?? 1;
  const end = video ? rangeTime(range?.end_sec ?? doc.duration_seconds ?? 0) : range?.page_end ?? doc.page_count;
  return (
    <NavigationDialog key="form" title={heading} anchor={mode === 'delete' ? undefined : anchor} onDismiss={dismiss}>
      <form className="grid gap-3 p-4 break-words" onSubmit={submit} aria-busy={pending}>
        <h2 className="font-semibold">{heading}</h2>
        {mode === 'delete' ? (
          <p>Remove “{title}” and its indexed text from this page? This cannot be undone.</p>
        ) : mode === 'rename' ? (
          <>
            <label>Display name
              <input name="name" data-initial-focus required maxLength={255} defaultValue={title}
                className={input} onFocus={event => event.target.select()} />
            </label>
            <p className="text-xs text-[var(--text-secondary)] [overflow-wrap:anywhere]">Original · {doc.original_filename}</p>
          </>
        ) : (
          <>
            <p className="text-xs text-[var(--text-secondary)]">Limit answers to this range.
              {video && ' Use seconds, MM:SS or H:MM:SS.'}</p>
            <div className="grid grid-cols-2 gap-2">
              <label>From<input name="from" required data-initial-focus defaultValue={start} className={input}
                type={video ? 'text' : 'number'} min={1} max={doc.page_count} /></label>
              <label>To<input name="to" required defaultValue={end} className={input}
                type={video ? 'text' : 'number'} min={1} max={doc.page_count} /></label>
            </div>
            {range && <button type="button" disabled={pending || locked} className={button}
              onClick={() => void run(() => apiClient.updateSource(wid, id, { scope_range_json: null }))}>
              Clear range
            </button>}
          </>
        )}
        {notice}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={dismiss} disabled={pending} className={button}>Cancel</button>
          <button type="submit" disabled={pending || locked} className={`rounded-lg px-3 py-2 text-white disabled:opacity-50
            ${mode === 'delete' ? 'bg-red-700' : 'bg-[var(--accent-primary)]'}`}>
            {mode === 'delete' ? 'Delete source' : 'Save'}
          </button>
        </div>
      </form>
    </NavigationDialog>
  );
}
