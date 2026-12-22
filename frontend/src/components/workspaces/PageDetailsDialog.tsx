import { useState, type FormEvent } from 'react';
import type { Workspace } from '../../types/api';
import { NavigationDialog } from '../layout/NavigationDialog';

type Props = {
  page: Workspace;
  field: 'due' | 'properties';
  onDismiss: () => void;
  onUpdate: (id: string, patch: Partial<Workspace>) => Promise<void>;
};

function localDate(value?: string | null) {
  if (!value) return '';
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export function PageDetailsDialog({ page, field, onDismiss, onUpdate }: Props) {
  const [due, setDue] = useState(localDate(page.due_at));
  const [description, setDescription] = useState(page.description);
  const [subject, setSubject] = useState(page.subject_code);
  const [tags, setTags] = useState(Array.isArray(page.properties_json?.tags) ? page.properties_json.tags.join(', ') : '');
  const [ai, setAI] = useState(page.ai_enabled !== false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const dismiss = () => { if (!pending) onDismiss(); };
  const title = field === 'due' ? 'Set due date' : 'Page properties';
  const input = 'mt-1 block w-full rounded-lg px-3 py-2 border border-[var(--border-strong)] bg-[var(--bg-canvas)]';
  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    try {
      await onUpdate(page.id, field === 'due' ? { due_at: due ? new Date(due).toISOString() : null } : {
        subject_code: subject.trim(),
        description: description.trim(),
        ai_enabled: ai,
        properties_json: { ...page.properties_json, tags: [...new Set(tags.split(',').map(t => t.trim()).filter(Boolean))] },
      });
      onDismiss();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save this page.');
      setPending(false);
    }
  }
  return (
    <NavigationDialog title={title} onDismiss={dismiss}>
      <form onSubmit={submit} className="p-5 grid gap-4">
        <div><h2 className="font-semibold text-base">{title}</h2><p className="truncate">{page.name}</p></div>
        {field === 'due' ? (
          <div>
            <label>Due in local time<input type="datetime-local" className={input} value={due} onChange={e => setDue(e.target.value)} /></label>
            <button type="button" className="mt-2 underline" onClick={() => setDue('')}>Clear date</button>
          </div>
        ) : (
          <>
            <label>Subject code<input className={input} required maxLength={40} value={subject} onChange={e => setSubject(e.target.value)} /></label>
            <label>Description<textarea className={input} maxLength={1000} value={description} onChange={e => setDescription(e.target.value)} /></label>
            <label>Tags, separated by commas<input className={input} maxLength={500} value={tags} onChange={e => setTags(e.target.value)} /></label>
            <label className="flex gap-2"><input type="checkbox" checked={ai} onChange={e => setAI(e.target.checked)} />Allow AI on this page</label>
          </>
        )}
        {error && <p role="alert" className="text-[var(--status-error)]">{error}</p>}
        <div className="flex justify-end gap-4">
          <button type="button" onClick={dismiss} disabled={pending}>Cancel</button>
          <button disabled={pending || (field === 'properties' && !subject.trim())} className="rounded-lg px-4 py-2 bg-blue-700 text-white disabled:opacity-60">Save</button>
        </div>
      </form>
    </NavigationDialog>
  );
}
