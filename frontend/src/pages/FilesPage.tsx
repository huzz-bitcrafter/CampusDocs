import { useEffect, useState } from 'react';
import { Download, FileText, Trash2, Upload } from 'lucide-react';
import { apiClient } from '../api/client';
import type { FileFilters, LibraryFile, Workspace } from '../types/api';
import { saveBlob } from '../utils/pageLocation';
import { NavigationDialog } from '../components/layout/NavigationDialog';

interface FilesProps {
  workspaces: Workspace[];
  activeId: string;
  onUpload: (id: string) => Promise<void>;
  onOpen: (file: LibraryFile) => Promise<void>;
  onDelete: (file: LibraryFile) => Promise<void>;
}

const control = 'min-w-0 rounded-lg border border-[var(--border-strong)] px-3 py-2 bg-[var(--bg-elevated)] text-[var(--text-primary)]';
const action = 'rounded-lg p-2 hover:bg-[var(--bg-tile)] disabled:opacity-50';
const errorText = (cause: unknown) => cause instanceof Error ? cause.message : 'Could not complete the request. Try again.';

export function FilesPage({ workspaces, activeId, onOpen, onUpload, onDelete }: FilesProps) {
  const [filters, setFilters] = useState<FileFilters>({});
  const [sort, setSort] = useState('recent');
  const [files, setFiles] = useState<LibraryFile[]>([]);
  const [uploadTo, setUploadTo] = useState(activeId);
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [loadError, setLoadError] = useState('');
  const [selected, setSelected] = useState<LibraryFile>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const destination = workspaces.find(w => w.id === uploadTo) ?? workspaces.find(w => w.id === activeId)!;
  useEffect(() => {
    const controller = new AbortController();
    let timer: number;
    async function load() {
      try {
        const rows = await apiClient.getFiles(filters, controller.signal);
        if (controller.signal.aborted) return;
        setFiles(rows);
        setLoadError('');
        if (rows.some(f => ['pending', 'extracting', 'indexing'].includes(f.status))) {
          timer = window.setTimeout(load, 2500);
        }
      } catch (cause) {
        if (!controller.signal.aborted) setLoadError(errorText(cause));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    setLoading(true);
    timer = window.setTimeout(load, 200);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [filters, refresh, workspaces]);

  function filter(key: keyof FileFilters) {
    return { value: filters[key] ?? '', onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setFilters(previous => ({ ...previous, [key]: e.target.value })) };
  }
  async function run(task: () => Promise<void>) {
    setError('');
    setBusy(true);
    try {
      await task();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }
  const rows = [...files].sort((a, b) => {
    if (sort === 'name') return (a.display_name || a.original_filename).localeCompare(b.display_name || b.original_filename);
    if (sort === 'size') return b.file_size_bytes - a.file_size_bytes;
    return (Date.parse(b.created_at) - Date.parse(a.created_at)) * (sort === 'recent' ? 1 : -1);
  });
  const reset = () => { setFilters({}); setSort('recent'); };
  return (
    <main className="flex-1 min-w-0 overflow-y-auto bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <div className="mx-auto max-w-6xl px-4 sm:px-8 py-8 text-sm">
        <div className="flex flex-wrap justify-between gap-4 items-center">
          <div><h1 className="font-semibold text-2xl">Files</h1><p className="text-[var(--text-secondary)]">Sources across all your pages</p></div>
          <div className="flex items-center flex-wrap gap-2 min-w-0">
            <select className={control + ' max-w-56'} aria-label="Upload destination" value={destination.id} onChange={e => setUploadTo(e.target.value)}>
              {workspaces.map(w => <option value={w.id} key={w.id}>{w.name}{w.is_locked ? ' (locked)' : ''}</option>)}
            </select>
            <button type="button" className="inline-flex items-center gap-2 py-2 px-4 bg-blue-700 text-white rounded-lg disabled:opacity-50"
              disabled={busy || destination.is_locked} onClick={() => void run(() => onUpload(destination.id))}><Upload size={16} />Upload</button>
          </div>
        </div>
        <div className="my-6 flex flex-wrap items-end gap-2">
          <input type="search" aria-label="Search files" maxLength={255} className={control + ' grow basis-52'} placeholder="Search file or page name" {...filter('q')} />
          <select aria-label="Source type" className={control} {...filter('source_type')}>
            <option value="">All types</option>
            {['pdf', 'text', 'markdown', 'youtube', 'web', 'audio'].map(type => <option key={type} value={type}>{type.toUpperCase()}</option>)}
          </select>
          <select aria-label="File status" className={control} {...filter('status')}>
            <option value="">All statuses</option><option value="ready">Ready</option><option value="processing">Processing</option><option value="failed">Failed</option>
          </select>
          <label>From (UTC)<input type="date" className={control + ' block'} max={filters.to_date} {...filter('from_date')} /></label>
          <label>To (UTC)<input type="date" className={control + ' block'} min={filters.from_date} {...filter('to_date')} /></label>
          <select aria-label="Sort files" className={control} value={sort} onChange={e => setSort(e.target.value)}>
            <option value="recent">Newest</option><option value="oldest">Oldest</option><option value="name">Name</option><option value="size">Largest</option>
          </select>
          <button className={action} onClick={reset}>Reset</button>
        </div>
        {error && !selected && <p role="alert">{error}</p>}
        {loading ? <p role="status">Loading files…</p> : loadError ? (
          <div role="alert">{loadError} <button className="underline" onClick={() => setRefresh(n => n + 1)}>Retry</button></div>
        ) : !rows.length ? (
          <p role="status">{Object.values(filters).some(Boolean) ? 'No files match those filters.' : 'Choose a page and upload a file to get started.'}</p>
        ) : <ul aria-label="All files" className="divide-y divide-[var(--border-subtle)]">
          {rows.map(file => {
            const title = file.display_name || file.original_filename;
            return <li key={file.id} className="flex gap-2 items-center py-3">
              <button disabled={busy} className="flex min-w-0 flex-1 items-center gap-3 text-left hover:underline" onClick={() => void run(() => onOpen(file))}>
                <FileText className="shrink-0 hidden sm:block" size={20} />
                <span className="flex-1 min-w-0">
                  <strong className="block truncate">{title}</strong>
                  <span className="block truncate text-xs text-[var(--text-secondary)]">{file.workspace_name} · {file.source_type.toUpperCase()} · {Math.ceil(file.file_size_bytes / 1024)} KB · {file.created_at.slice(0, 10)}</span>
                </span>
                <span className="rounded-md bg-[var(--bg-tile)] text-xs px-2 py-1">{file.status.replaceAll('_', ' ')}</span>
              </button>
              {!file.source_url && <button disabled={busy} className={action} aria-label={'Download ' + title}
                onClick={() => void run(async () => saveBlob(await apiClient.downloadDocument(file.workspace_id, file.id), file.original_filename))}><Download size={16} /></button>}
              <button className={action} aria-label={'Delete ' + title} disabled={busy || workspaces.find(w => w.id === file.workspace_id)?.is_locked}
                onClick={() => { setError(''); setSelected(file); }}><Trash2 size={16} /></button>
            </li>;
          })}
        </ul>}
      </div>
      {selected && <NavigationDialog title="Delete file" onDismiss={() => { if (!busy) setSelected(undefined); }}>
        <div className="grid gap-4 p-5 break-words">
          <h2 className="font-semibold">Delete {selected.original_filename}?</h2>
          <p>This removes the file and its indexed text from {selected.workspace_name}.</p>
          {error && <p role="alert">{error}</p>}
          <div className="flex gap-4 justify-end">
            <button disabled={busy} onClick={() => setSelected(undefined)}>Cancel</button>
            <button disabled={busy} className="rounded-lg px-4 py-2 bg-red-700 text-white" onClick={() => void run(async () => {
              await onDelete(selected);
              setSelected(undefined);
              setRefresh(n => n + 1);
            })}>Delete file</button>
          </div>
        </div>
      </NavigationDialog>}
    </main>
  );
}
