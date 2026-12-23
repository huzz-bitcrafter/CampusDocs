import { useState, type FormEvent } from 'react';
import { apiClient } from '../../api/client';
import { CampusDocsApiError, type DocumentItem, type Workspace } from '../../types/api';
import { NavigationDialog } from '../layout/NavigationDialog';
import { parsePageLink } from '../home/quickPages';

interface Props {
  workspace: Workspace;
  onDismiss: () => void;
  onUpload: () => void;
  onAdded: (doc: DocumentItem) => void;
}

const modes = ['Upload', 'YouTube', 'Web', 'Note'] as const;
const field = 'block w-full mt-1.5 rounded-lg border border-[var(--border-strong)] p-2 bg-[var(--bg-canvas)] text-[var(--text-primary)]';

export function AddSourceDialog({ workspace, onDismiss, onUpload, onAdded }: Props) {
  const pending = workspace.properties_json?.pending_source_url;
  const link = typeof pending === 'string' ? parsePageLink(pending) : null;
  const [mode, setMode] = useState<typeof modes[number]>(link ? link.video ? 'YouTube' : 'Web' : 'Upload');
  const [url, setUrl] = useState(link?.url ?? '');
  const [transcript, setTranscript] = useState('');
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const close = () => { if (!busy) onDismiss(); };
  const video = mode === 'YouTube';

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || workspace.is_locked) return;
    if (mode === 'Upload') return onUpload();
    setBusy(true);
    setError('');
    try {
      if (mode === 'Note') {
        if (!note.trim()) throw new Error('Write or paste a note first.');
        const title = (name.trim() || 'Study note').replace(/[\\/:*?"<>|]/g, '-');
        const file = new File([note], title + '.txt', { type: 'text/plain' });
        const result = await apiClient.uploadDocuments(workspace.id, [file]);
        if (!result.uploaded.length) throw new Error(result.rejected[0]?.error_message || 'Could not add note.');
        onAdded(result.uploaded[0]);
      } else {
        const parsed = parsePageLink(url);
        if (!parsed || parsed.video !== video) throw new Error(video ? 'Enter a single YouTube video URL.' : 'Enter a public website URL.');
        const doc = await apiClient.importSource(workspace.id, parsed.url, video ? transcript.trim() : undefined);
        onAdded(doc);
      }
    } catch (cause) {
      setError(cause instanceof CampusDocsApiError && cause.code === 'TRANSCRIPT_UNAVAILABLE'
        ? 'Captions are unavailable. Paste a transcript below and try again.'
        : cause instanceof Error ? cause.message : 'Could not import this source.');
      setBusy(false);
    }
  }
  return (
    <NavigationDialog title="Add a source" onDismiss={close}>
      <form className="grid gap-4 p-5" onSubmit={submit} aria-busy={busy}>
        <div>
          <h2 className="text-base font-semibold">Add a source</h2>
          <p className="truncate text-[var(--text-secondary)]">{workspace.name}</p>
        </div>
        <div className="flex flex-wrap gap-1" role="group" aria-label="Source kind">
          {modes.map(value => <button key={value} type="button" aria-pressed={value === mode}
            disabled={busy} onClick={() => { setMode(value); setError(''); }}
            className="rounded-lg px-2.5 py-2 aria-pressed:bg-blue-700 aria-pressed:text-white">{value}</button>)}
        </div>
        {mode === 'Upload' ? <p>Select one or more PDF, TXT or Markdown files.</p> : mode === 'Note' ? <>
          <label>Note title<input className={field} value={name} maxLength={180} onChange={event => setName(event.target.value)} /></label>
          <label>Note text<textarea required rows={7} className={field} value={note} onChange={event => setNote(event.target.value)} /></label>
        </> : <>
          <label>{video ? 'Video URL' : 'Public web address'}
            <input className={field} required type="url" autoComplete="off" maxLength={2048} placeholder="https://"
              value={url} disabled={busy} onChange={event => { setUrl(event.target.value); setError(''); }} />
          </label>
          {video ? <>
            <p>Import published captions when available, or paste a transcript you have permission to use.</p>
            <label>Transcript (optional)
              <textarea className={field} rows={6} placeholder="00:00 Introduction" value={transcript} disabled={busy}
                onChange={event => setTranscript(event.target.value)} />
            </label>
          </> : <p>{apiClient.isMockMode ? 'Demo mode only saves the link. Use the live API to read the article.'
            : 'Use a public article that can be read without signing in.'}</p>}
        </>}
        {error && <p role="alert" className="break-words text-[var(--status-error)]">{error}</p>}
        <div className="flex justify-end gap-4">
          <button type="button" onClick={close} disabled={busy}>Cancel</button>
          <button type="submit" className="rounded-lg bg-blue-700 px-4 py-2 text-white disabled:opacity-60" disabled={busy || workspace.is_locked}>
            {busy ? 'Importing…' : mode === 'Upload' ? 'Choose files' : mode === 'Note' ? 'Index note' : 'Import source'}
          </button>
        </div>
      </form>
    </NavigationDialog>
  );
}
