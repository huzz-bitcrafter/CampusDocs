import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Copy, ExternalLink, Link, X } from 'lucide-react';
import { apiClient } from '../../api/client';
import { useYouTubeSync } from '../../hooks/useYouTubeSync';
import type { Citation, DocumentItem, SourceSegment } from '../../types/api';
import { saveBlob } from '../../utils/pageLocation';
import { timestamp } from '../sources/sourceRange';
import { SegmentList } from './SegmentList';
import { citationSegment, segmentText, subtitles } from './videoTranscript';

interface Props {
  doc: DocumentItem;
  pageNumber: number;
  citation: Citation | null;
  onClearCitation: () => void;
  locked?: boolean;
  aiEnabled?: boolean;
  onOpenUpload: () => void;
  onRefresh?: () => Promise<void>;
}

const button = 'inline-flex items-center gap-1.5 px-2 py-1.5 rounded-lg hover:bg-[var(--bg-tile-hover)] disabled:opacity-50';
const tabs = ['Transcript', 'Chapters'] as const;

export function YouTubeViewer({ doc, pageNumber, citation, onClearCitation, locked, aiEnabled, onOpenUpload, onRefresh }: Props) {
  const { id, workspace_id: wid } = doc;
  const video = doc.external_id && /^[\w-]{11}$/.test(doc.external_id) ? doc.external_id : null;
  const url = video ? `https://www.youtube.com/watch?v=${video}` : '';
  const origin = typeof window !== 'undefined' && window.location?.origin ? '&origin=' + encodeURIComponent(window.location.origin) : '';
  const ready = doc.status === 'ready' || doc.status === 'low_quality_warning';
  const prefix = useId();
  const [tab, setTab] = useState<typeof tabs[number]>('Transcript');
  const [segments, setSegments] = useState<SourceSegment[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [autoScroll, setAutoScroll] = useState(true);
  const [paused, setPaused] = useState(false);
  const isTranscript = tab === 'Transcript';

  useEffect(() => {
    setSegments(null);
    setLoadError(false);
    if (!ready) return;
    let cancelled = false;
    apiClient.getSegments(wid, id)
      .then(data => { if (!cancelled) setSegments(data); })
      .catch(() => { if (!cancelled) setLoadError(true); });
    return () => { cancelled = true; };
  }, [wid, id, ready, retry]);

  const { transcript, chapters } = useMemo(() => {
    const rows = (segments ?? []).filter(row => row.document_id === id && row.workspace_id === wid)
      .sort((a, b) => a.start_sec - b.start_sec || a.sort_order - b.sort_order);
    return {
      transcript: rows.filter(row => row.segment_kind === 'transcript'),
      chapters: rows.filter(row => row.segment_kind === 'chapter'),
    };
  }, [segments, id, wid]);
  const rows = isTranscript ? transcript : chapters;
  const term = isTranscript && query.trim().toLowerCase();
  const visible = useMemo(() => term ? rows.filter(row => row.text.toLowerCase().includes(term)) : rows, [term, rows]);
  const { frame, status, seek, activeId } = useYouTubeSync(rows);
  const jump = citationSegment(transcript, pageNumber);
  const lastJump = useRef<{ pageNumber: number; citation: Citation | null } | null>(null);
  useEffect(() => {
    if (!jump) return;
    const previous = lastJump.current;
    lastJump.current = { pageNumber, citation };
    // Page 1 is also the default opening state. Only a citation should start playback there.
    if (!citation && (pageNumber === 1 || previous?.pageNumber === pageNumber)) return;
    if (previous?.pageNumber === pageNumber && previous.citation === citation) return;
    setTab('Transcript');
    setQuery('');
    setPaused(false);
    seek(jump);
  }, [jump, pageNumber, citation, seek]);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(''), 3000);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setNotice(what + ' copied.');
    } catch {
      setNotice('Clipboard unavailable. Check your browser permissions.');
    }
  };
  const download = (format: 'txt' | 'srt') => {
    const text = format === 'txt' ? segmentText(transcript) : subtitles(transcript);
    saveBlob(new Blob([text], { type: 'text/plain;charset=utf-8' }), `${video}.${format}`);
  };
  const mutate = async (edit?: { row: SourceSegment; text: string }) => {
    if (busy || locked || (!edit && aiEnabled === false)) return;
    setError('');
    setBusy(true);
    try {
      const data = edit
        ? await apiClient.updateSegment(wid, id, edit.row.id, edit.text)
        : await apiClient.generateChapters(wid, id);
      setSegments(data);
      setEditing(null);
      if (edit) {
        setNotice(chapters.length ? 'Line saved. Regenerate chapters to include your changes.' : 'Line saved.');
        await onRefresh?.();
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save changes. Try again.');
    } finally {
      setBusy(false);
    }
  };

  if (!video) return <p className="p-4 text-sm" role="alert">This source has no valid YouTube video ID.</p>;
  const offline = status === 'blocked' || status === 'unavailable';
  return (
    <section aria-label="YouTube viewer"
      className="flex flex-col h-full min-w-0 overflow-y-auto bg-[var(--bg-island)] text-[var(--text-primary)] text-[13px]">
      <div className="flex flex-wrap gap-1 items-center px-3 py-1.5 text-xs">
        <span title={doc.original_filename} className="flex-1 min-w-16 truncate font-semibold">
          {doc.display_name || doc.original_filename}
        </span>
        {!!doc.duration_seconds && <span className="tabular-nums">{timestamp(doc.duration_seconds)}</span>}
        <a className={button} href={url} target="_blank" rel="noopener noreferrer" aria-label="Open on YouTube">
          <ExternalLink size={15} aria-hidden="true" />
        </a>
        <button type="button" className={button} onClick={() => void copy(url, 'Link')}>
          <Link size={14} aria-hidden="true" />Copy link
        </button>
      </div>
      <div className="mx-auto max-w-3xl w-full shrink-0 aspect-video min-h-[200px] max-h-[40%] bg-black">
        <iframe ref={frame} title={`YouTube video · ${doc.original_filename}`}
          className="h-full w-full" hidden={status === 'blocked'}
          src={`https://www.youtube-nocookie.com/embed/${video}?enablejsapi=1&playsinline=1${origin}`}
          referrerPolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
        {status === 'blocked' && <img src={`https://i.ytimg.com/vi/${video}/hqdefault.jpg`} alt=""
          className="w-full h-full object-contain" />}
      </div>
      {offline && <p role="status" className="text-xs px-3 py-1.5">
        {status === 'blocked' ? 'Embedding unavailable.' : 'Playback sync unavailable.'}{' '}
        <a className="underline" href={url} target="_blank" rel="noopener noreferrer">Watch on YouTube</a>
      </p>}
      {citation && <div className="flex items-center gap-2 px-3 py-1 text-xs bg-[var(--accent-soft)]">
        <strong className="text-[var(--citation-text)]">[{citation.index}] {jump && timestamp(jump.start_sec)}</strong>
        <span className="flex-1 truncate">{citation.excerpt}</span>
        <button type="button" className={button} onClick={onClearCitation} aria-label="Clear citation highlight">
          <X size={14} aria-hidden="true" />
        </button>
      </div>}
      <div role="status" className="text-xs text-[var(--text-secondary)] px-3 empty:hidden py-1">{notice}</div>
      <div className="flex flex-wrap items-center justify-between gap-1 px-2 border-b border-[var(--border-hairline)] pt-1">
        <div role="tablist" aria-label="Video text" className="flex gap-1">
          {tabs.map(name => (
            <button key={name} role="tab" id={prefix + name} aria-controls={prefix + name + '-panel'}
              type="button" aria-selected={tab === name} tabIndex={tab === name ? 0 : -1}
              disabled={tab !== name && (busy || !!editing)}
              className="px-2 py-2 border-b-2 border-transparent aria-selected:border-[var(--accent-sky)] aria-selected:font-semibold disabled:opacity-50"
              onClick={() => { setTab(name); setError(''); }}
              onKeyDown={event => {
                if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
                event.preventDefault();
                const target = event.key === 'Home' ? 'Transcript' : event.key === 'End' ? 'Chapters'
                  : isTranscript ? 'Chapters' : 'Transcript';
                const next = document.getElementById(prefix + target);
                next?.click();
                next?.focus();
              }}>
              {name}
            </button>
          ))}
        </div>
        {isTranscript && !!transcript.length && <label className="flex items-center gap-1.5 px-1 py-1.5 text-xs">
          <input type="checkbox" role="switch" checked={autoScroll} className="accent-[var(--accent-primary)]"
            onChange={event => { setAutoScroll(event.target.checked); setPaused(false); }} />
          Auto-scroll
        </label>}
      </div>
      <div role="tabpanel" hidden id={prefix + (isTranscript ? 'Chapters' : 'Transcript') + '-panel'} />
      <div role="tabpanel" aria-labelledby={prefix + tab} id={prefix + tab + '-panel'}
        className="flex flex-col flex-1 min-h-48">
        {error && <p role="alert" className="px-3 py-2 text-[var(--status-error)] break-words">{error}</p>}
        {!ready ? (
          <p role="status" className="p-4">{doc.status === 'failed'
            ? doc.error_message || 'Could not extract the transcript.' : 'Processing transcript…'}</p>
        ) : loadError ? (
          <div role="alert" className="p-4">Could not load transcript.
            <button type="button" className={button} onClick={() => setRetry(n => n + 1)}>Retry</button>
          </div>
        ) : !segments ? (
          <p role="status" className="p-4">Loading transcript…</p>
        ) : !transcript.length ? (
          <p className="p-4">No public captions available.
            {!locked && <button type="button" className={button} onClick={onOpenUpload}>Paste a transcript or upload text</button>}
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-1 px-2 py-1.5 text-xs">
              {isTranscript ? (
                <input type="search" value={query} onChange={event => setQuery(event.target.value)} disabled={!!editing}
                  placeholder="Find in transcript" aria-label="Search transcript"
                  className="flex-1 min-w-28 px-2.5 py-2 rounded-lg bg-[var(--bg-tile)] placeholder:text-[var(--text-secondary)]" />
              ) : locked || aiEnabled === false ? (
                <p>{locked ? 'Unlock this page' : 'Enable AI'} to generate chapters.</p>
              ) : (
                <button type="button" disabled={busy} className={button + ' font-semibold text-[var(--accent-sky)]'}
                  onClick={() => void mutate()}>
                  {busy ? 'Generating…' : chapters.length ? 'Regenerate chapters' : 'Generate chapters'}
                </button>
              )}
              {!!rows.length && <button type="button" aria-label={'Copy ' + tab.toLowerCase()} className={button}
                onClick={() => void copy(segmentText(rows), tab)}><Copy size={14} aria-hidden="true" /></button>}
              {isTranscript && <>
                <button type="button" aria-label="Download transcript as TXT" className={button} onClick={() => download('txt')}>TXT</button>
                <button type="button" aria-label="Download transcript as SRT" className={button} onClick={() => download('srt')}>SRT</button>
              </>}
              {isTranscript && paused && autoScroll && <button type="button" className={button + ' bg-[var(--accent-soft)]'}
                onClick={() => { setPaused(false); setQuery(''); }}>Resume auto-scroll</button>}
            </div>
            {term && !visible.length && <p className="p-4">No matching transcript lines.</p>}
            <SegmentList key={tab} rows={visible} activeId={activeId}
              follow={isTranscript && autoScroll && !paused && !term && !editing} onPause={() => setPaused(true)}
              jump={citation ? jump : undefined} seek={seek} externalUrl={offline ? url : undefined}
              editing={editing} onEdit={id => { setEditing(id); setError(''); }}
              busy={busy} locked={locked} onSave={(row, text) => void mutate({ row, text })} />
          </>
        )}
      </div>
    </section>
  );
}
