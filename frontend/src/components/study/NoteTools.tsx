import { useEffect, useRef, useState } from 'react';
import { apiClient } from '../../api/client';
import type { StudyNote, SummaryLengthPreset } from '../../types/api';
import { field, button, primary, box, errorMessage, downloadText } from './studyControls';

export const blocks = [
  ['Heading 1', '# '],
  ['Heading 2', '## '],
  ['Heading 3', '### '],
  ['Bullet', '- '],
  ['Todo', '- [ ] '],
  ['Callout', '> Note\n> '],
  ['Quote', '> '],
  ['Table', '| Column | Value |\n| --- | --- |\n|  |  |'],
  ['Accordion', '<details>\n<summary>Title</summary>\n\nContent\n\n</details>'],
  ['Divider', '---'],
] as const;
export function insertBlock(markdown: string, at: number, snippet: string) {
  return (
    markdown.slice(0, at) + (at && markdown[at - 1] !== '\n' ? '\n' : '') + snippet + markdown.slice(at)
  );
}
export function NoteTools({
  wid,
  summary,
  active,
  initialId,
}: {
  wid: string;
  summary: boolean;
  active: boolean;
  initialId?: string;
}) {
  const [saved, setSaved] = useState(false);
  const [notes, setNotes] = useState<StudyNote[]>([]),
    [title, setTitle] = useState(''),
    [body, setBody] = useState('');
  const [selected, setSelected] = useState<string | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(false);
  const [preset, setPreset] = useState<SummaryLengthPreset>('standard'),
    [focus, setFocus] = useState(''),
    [words, setWords] = useState(300),
    [menu, setMenu] = useState(false);
  const editor = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!active) return;
    let alive = true;
    setLoading(true);
    setError('');
    apiClient
      .listNotes(wid, summary ? 'summary' : undefined)
      .then((rows) => {
        if (alive)
          setNotes(
            rows.filter((note) =>
              summary ? note.note_kind === 'summary' : note.note_kind !== 'summary',
            ),
          );
      })
      .catch((err) => {
        if (alive) setError(errorMessage(err));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [wid, summary, active]);
  useEffect(() => {
    if (initialId && active && !summary && !selected)
      void apiClient
        .getNote(wid, initialId)
        .then((note) => {
          setSaved(false);
          setSelected(note.id);
          setTitle(note.title);
          setBody(note.markdown_mirror);
          setNotes((rows) => [note, ...rows.filter((n) => n.id !== note.id)]);
        })
        .catch((e) => setError(errorMessage(e)));
  }, [wid, initialId, active]);
  const run = async (task: () => Promise<void>) => {
    setSaved(false);
    setBusy(true);
    setError('');
    try {
      await task();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const select = (note: StudyNote) => {
    setSaved(false);
    setSelected(note.id);
    setTitle(note.title);
    setBody(note.markdown_mirror);
  };
  const save = () =>
    run(async () => {
      const note = selected
        ? await apiClient.updateNote(wid, selected, { title: title.trim(), markdown: body })
        : await apiClient.createNote(wid, {
            title: title.trim(),
            markdown: body,
            note_kind: summary ? 'summary' : 'note',
          });
      setNotes((rows) => [note, ...rows.filter((n) => n.id !== note.id)]);
      select(note);
      setSaved(true);
    });
  return (
    <div className="grid gap-5 lg:grid-cols-[220px_minmax(0,1fr)]">
      <div className="space-y-3">
        <h3 className="text-base font-semibold">{summary ? 'Summaries' : 'Notes'}</h3>
        <button
          className={button + ' w-full'}
          disabled={busy}
          onClick={() => {
            setSaved(false);
            setSelected(null);
            setTitle('');
            setBody('');
          }}
        >
          New {summary ? 'summary' : 'note'}
        </button>
        {loading && (
          <p role="status" className="text-xs">
            Loading…
          </p>
        )}
        {!loading && !error && !notes.length && (
          <p className="text-sm text-[var(--text-secondary)]">
            Your saved {summary ? 'summaries' : 'notes'} will appear here.
          </p>
        )}
        {notes.map((note) => (
          <button
            key={note.id}
            className={
              box +
              ' w-full text-left text-sm ' +
              (selected === note.id ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--bg-tile)]')
            }
            onClick={() => select(note)}
          >
            <strong className="block truncate">{note.title}</strong>
            <span className="mt-1 block text-xs text-[var(--text-muted)]">
              Version {note.version_number} · {note.indexed_document_id ? 'In sources' : note.status}
            </span>
          </button>
        ))}
      </div>
      <div className="min-w-0 space-y-4">
        {summary && (
          <form
            className={box + ' grid gap-3'}
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                const note = await apiClient.generateSummary(wid, {
                  length_preset: preset,
                  focus,
                  ...(preset === 'custom' ? { custom_words: words } : {}),
                });
                setNotes((rows) => [note, ...rows]);
                select(note);
              });
            }}
          >
            <h3 className="font-semibold">Generate from selected sources</h3>
            <label className="text-sm">
              Focus
              <input
                className={field + ' mt-1'}
                value={focus}
                onChange={(e) => setFocus(e.target.value)}
                maxLength={500}
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Summary length"
                className={field + ' flex-1'}
                value={preset}
                onChange={(e) => setPreset(e.target.value as SummaryLengthPreset)}
              >
                {['brief', 'standard', 'detailed', 'custom'].map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
              {preset === 'custom' && (
                <input
                  aria-label="Target words"
                  type="number"
                  min={50}
                  max={2000}
                  className={field}
                  value={words}
                  onChange={(e) => setWords(Number(e.target.value))}
                />
              )}
              <button disabled={busy} className={primary}>
                {busy ? 'Working…' : 'Generate'}
              </button>
            </div>
          </form>
        )}
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <label className="block text-sm font-medium">
            Title
            <input
              className={field + ' mt-1'}
              value={title}
              maxLength={255}
              required
              onChange={(e) => {
                setTitle(e.target.value);
                setSaved(false);
              }}
            />
          </label>
          <div className="flex flex-wrap gap-2 items-center">
            <span className="text-xs text-[var(--text-muted)]">
              Markdown editor · type / to insert a block
            </span>
            <button
              type="button"
              className={button}
              aria-expanded={menu}
              onClick={() => setMenu((v) => !v)}
            >
              Insert block
            </button>
          </div>
          {menu && (
            <div role="group" aria-label="Insert block" className="flex flex-wrap gap-2">
              {blocks.map(([label, snippet]) => (
                <button
                  type="button"
                  key={label}
                  className={button}
                  onClick={() => {
                    const at = editor.current?.selectionStart ?? body.length;
                    setSaved(false);
                    setBody(insertBlock(body, at, snippet));
                    setMenu(false);
                    editor.current?.focus();
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          <label className="block">
            <span className="sr-only">Note content</span>
            <textarea
              ref={editor}
              className={field + ' min-h-[320px] font-mono'}
              value={body}
              onChange={(e) => {
                setBody(e.target.value);
                setSaved(false);
              }}
              onKeyDown={(e) => {
                if (
                  e.key === '/' &&
                  ((editor.current?.selectionStart ?? 0) === 0 ||
                    body[(editor.current?.selectionStart ?? 0) - 1] === '\n')
                ) {
                  e.preventDefault();
                  setMenu(true);
                }
                if (e.key === 'Escape') setMenu(false);
              }}
            />
          </label>
          {saved && (
            <p role="status" className="text-xs text-[var(--status-success)]">
              Saved to this page.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button disabled={busy || !title.trim()} className={primary}>
              {busy ? 'Saving…' : selected ? 'Save changes' : 'Save note'}
            </button>
            {selected && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  className={button}
                  onClick={() =>
                    void run(async () =>
                      downloadText(
                        await apiClient.exportNoteMarkdown(wid, selected),
                        title + '.md',
                        'text/markdown',
                      ),
                    )
                  }
                >
                  Export Markdown
                </button>
                <button
                  type="button"
                  disabled={busy}
                  className={button}
                  onClick={() =>
                    void run(async () => {
                      const note = notes.find((n) => n.id === selected)!;
                      const updated = await apiClient.setNoteIndexed(
                        wid,
                        selected,
                        !note?.indexed_document_id,
                      );
                      setNotes((rows) => rows.map((n) => (n.id === updated.id ? updated : n)));
                    })
                  }
                >
                  {notes.find((n) => n.id === selected)?.indexed_document_id
                    ? 'Remove from sources'
                    : 'Use as source'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  className={button}
                  onClick={() =>
                    void run(async () => {
                      if (!window.confirm('Delete this saved note?')) return;
                      await apiClient.deleteNote(wid, selected);
                      setNotes((rows) => rows.filter((n) => n.id !== selected));
                      setSaved(false);
                      setSelected(null);
                      setTitle('');
                      setBody('');
                    })
                  }
                >
                  Delete note
                </button>
              </>
            )}
          </div>
        </form>
        {error && (
          <p role="alert" className="text-sm text-[var(--status-error)]">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
