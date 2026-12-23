import { useEffect, useRef, useState } from 'react';
import { Pencil } from 'lucide-react';
import type { SourceSegment } from '../../types/api';
import { timestamp } from '../sources/sourceRange';

interface Props {
  rows: SourceSegment[];
  activeId: string | null;
  follow: boolean;
  onPause: () => void;
  jump?: SourceSegment;
  seek: (row: SourceSegment) => void;
  externalUrl?: string;
  editing: string | null;
  onEdit: (id: string | null) => void;
  onSave: (row: SourceSegment, text: string) => void;
  busy: boolean;
  locked?: boolean;
}

function LineEditor({ row, busy, onEdit, onSave }: Pick<Props, 'onEdit' | 'onSave' | 'busy'> & { row: SourceSegment }) {
  const [draft, setDraft] = useState(row.text);
  return (
    <form className="w-full grid gap-2" onSubmit={event => {
      event.preventDefault();
      if (draft.trim() && !busy) onSave(row, draft.trim());
    }}>
      <label>
        Edit transcript at {timestamp(row.start_sec)}
        <textarea autoFocus rows={3} required maxLength={4000} disabled={busy}
          value={draft} onChange={event => setDraft(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Escape') onEdit(null);
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
          className="block mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-2" />
      </label>
      <div className="flex justify-end gap-3">
        <button type="button" disabled={busy} onClick={() => onEdit(null)}>Cancel</button>
        <button type="submit" disabled={!draft.trim() || busy}
          className="bg-[var(--accent-primary)] text-white px-3 py-1.5 rounded-lg disabled:opacity-50">
          {busy ? 'Saving…' : 'Save'}
        </button>
      </div>
    </form>
  );
}

export function SegmentList({ rows, activeId, follow, onPause, jump, seek, externalUrl,
  editing, onEdit, onSave, busy, locked }: Props) {
  const list = useRef<HTMLUListElement>(null);
  const active = useRef<HTMLLIElement>(null);
  const scrollTarget = useRef(0);

  useEffect(() => {
    const container = list.current;
    const line = active.current;
    if (!container || !line || !follow) return;
    // Scroll only this list. Scrolling the document would also move the player.
    container.scrollTop = line.offsetTop - (container.clientHeight - line.offsetHeight) / 2;
    scrollTarget.current = container.scrollTop;
  }, [activeId, follow, jump]);

  return (
    <ul ref={list} tabIndex={0} aria-label="Video segments" className="relative flex-1 overflow-y-auto overscroll-contain p-2"
      onScroll={event => {
        if (follow && Math.abs(event.currentTarget.scrollTop - scrollTarget.current) > 1) onPause();
      }}>
      {rows.map(row => {
        const line = row.segment_kind === 'transcript';
        const current = row.id === activeId;
        const label = timestamp(row.start_sec);
        const contents = <>
          <span className="font-mono-code tabular-nums text-xs text-[var(--accent-sky)] shrink-0">
            {label}{!line && '–' + timestamp(row.end_sec)}
          </span>
          <span className="min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere]">
            {!line && <strong className="block mb-0.5">{row.title}</strong>}
            {line ? row.text : row.summary || row.text}
          </span>
        </>;
        const rowClass = `flex flex-1 min-w-0 text-left gap-2 items-baseline py-2 ${line ? '' : 'flex-col gap-0.5'}`;
        return (
          <li key={row.id} ref={current ? active : null} aria-current={current ? 'time' : undefined}
            className={`flex items-start rounded-lg px-2 gap-1 border-l-2 ${editing === row.id ? 'py-2' : ''}
              ${current ? 'border-[var(--accent-sky)] bg-[var(--accent-soft)]' : 'border-transparent hover:bg-[var(--bg-tile)]'}`}>
            {editing === row.id ? (
              <LineEditor row={row} busy={busy} onEdit={onEdit} onSave={onSave} />
            ) : (
              <>
                {externalUrl ? (
                  <a href={externalUrl + '&t=' + Math.floor(row.start_sec)} target="_blank" rel="noopener noreferrer"
                    title="Open on YouTube at this timestamp" className={rowClass}>{contents}</a>
                ) : (
                  <button type="button" onClick={() => seek(row)} className={rowClass}>{contents}</button>
                )}
                {line && !locked && <button type="button" disabled={busy || !!editing} onClick={() => onEdit(row.id)}
                  className="p-2 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-tile-hover)] disabled:opacity-40"
                  aria-label={`Edit line at ${label}`}><Pencil size={14} aria-hidden="true" /></button>}
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}
