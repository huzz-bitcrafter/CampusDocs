import { useEffect, useState } from 'react';
import {
  BookOpen,
  Download,
  FileText,
  HelpCircle,
  Layers,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { API_BASE_URL, getAuthToken } from '../../api/client';
import type { StudyNote } from '../../types/api';

type ToolTab = 'notes' | 'flashcards' | 'quiz' | 'slides' | 'search';

interface FlashcardDeck {
  id: string;
  title: string;
  card_count: number;
  due_count: number;
}

interface Flashcard {
  id: string;
  front: string;
  back: string;
  explanation: string;
  bucket: string;
  scheduled_days: number;
}

interface Quiz {
  id: string;
  title: string;
  difficulty: string;
  question_count: number;
}

interface QuizQuestion {
  id: string;
  prompt: string;
  options_json: string[];
  correct_index: number;
  hint: string;
  explanation: string;
}

interface SlideDeck {
  id: string;
  title: string;
  theme_key: string;
  slides_json: Array<{ title?: string; bullets?: string[] }>;
}

interface SearchHit {
  kind: string;
  id: string;
  workspace_id: string;
  title: string;
  snippet: string;
}

async function authFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getAuthToken();
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || `Request failed (${res.status})`);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

interface StudyToolsDrawerProps {
  workspaceId: string;
  open: boolean;
  onClose: () => void;
  onNotify?: (message: string, tone?: 'success' | 'warning' | 'error' | 'info') => void;
}

const TABS: Array<{ id: ToolTab; label: string; icon: typeof FileText }> = [
  { id: 'notes', label: 'Notes', icon: FileText },
  { id: 'flashcards', label: 'Flashcards', icon: Layers },
  { id: 'quiz', label: 'Quiz', icon: HelpCircle },
  { id: 'slides', label: 'Slides', icon: BookOpen },
  { id: 'search', label: 'Search', icon: Search },
];

export function StudyToolsDrawer({ workspaceId, open, onClose, onNotify }: StudyToolsDrawerProps) {
  const [tab, setTab] = useState<ToolTab>('notes');
  const [busy, setBusy] = useState(false);

  // Notes (C-06)
  const [notes, setNotes] = useState<StudyNote[]>([]);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [summaryPreset, setSummaryPreset] = useState<'brief' | 'standard' | 'detailed'>('standard');

  // Flashcards (C-07)
  const [decks, setDecks] = useState<FlashcardDeck[]>([]);
  const [activeDeckId, setActiveDeckId] = useState<string | null>(null);
  const [cards, setCards] = useState<Flashcard[]>([]);
  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [newDeckTitle, setNewDeckTitle] = useState('');

  // Quizzes (C-08)
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [activeQuizId, setActiveQuizId] = useState<string | null>(null);
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [lastScore, setLastScore] = useState<{ attemptId: string; pct: number; missed: number } | null>(null);

  // Slides (C-09)
  const [slides, setSlides] = useState<SlideDeck[]>([]);
  const [newSlideTitle, setNewSlideTitle] = useState('');

  // Search (C-10)
  const [searchQ, setSearchQ] = useState('');
  const [hits, setHits] = useState<SearchHit[]>([]);

  const notify = (msg: string, tone: 'success' | 'warning' | 'error' | 'info' = 'info') => {
    onNotify?.(msg, tone);
  };

  useEffect(() => {
    if (!open || !workspaceId) return;
    if (tab === 'notes') {
      authFetch<StudyNote[]>(`/workspaces/${workspaceId}/notes`).then(setNotes).catch(() => {});
    } else if (tab === 'flashcards') {
      authFetch<FlashcardDeck[]>(`/workspaces/${workspaceId}/flashcard-decks`).then(setDecks).catch(() => {});
    } else if (tab === 'quiz') {
      authFetch<Quiz[]>(`/workspaces/${workspaceId}/quizzes`).then(setQuizzes).catch(() => {});
    } else if (tab === 'slides') {
      authFetch<SlideDeck[]>(`/workspaces/${workspaceId}/slide-decks`).then(setSlides).catch(() => {});
    }
  }, [open, tab, workspaceId]);

  useEffect(() => {
    if (!open || tab !== 'flashcards' || !activeDeckId) return;
    authFetch<Flashcard[]>(`/workspaces/${workspaceId}/flashcard-decks/${activeDeckId}/cards`)
      .then((rows) => {
        setCards(rows);
        setCardIdx(0);
        setFlipped(false);
      })
      .catch(() => {});
  }, [open, tab, workspaceId, activeDeckId]);

  // C-07 keyboard shortcuts: Space to flip, 1-4 to rate (disabled inside inputs/textareas)
  useEffect(() => {
    if (!open || tab !== 'flashcards' || !activeDeckId || cards.length === 0) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.code === 'Space') {
        e.preventDefault();
        setFlipped((v) => !v);
      } else if (['1', '2', '3', '4'].includes(e.key) && flipped) {
        const card = cards[cardIdx];
        if (card) void rateCard(card.id, Number(e.key));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!open) return null;

  const createNote = async () => {
    if (!noteTitle.trim()) return;
    setBusy(true);
    try {
      const created = await authFetch<StudyNote>(`/workspaces/${workspaceId}/notes`, {
        method: 'POST',
        body: JSON.stringify({ title: noteTitle.trim(), note_kind: 'note', markdown: noteBody }),
      });
      setNotes((prev) => [created, ...prev]);
      setNoteTitle('');
      setNoteBody('');
      notify('Note saved to workspace.', 'success');
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const generateSummary = async () => {
    setBusy(true);
    try {
      const created = await authFetch<StudyNote>(`/workspaces/${workspaceId}/summaries/generate`, {
        method: 'POST',
        body: JSON.stringify({ length_preset: summaryPreset }),
      });
      setNotes((prev) => [created, ...prev]);
      notify('Summary generated and saved.', 'success');
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const toggleNoteIndex = async (note: StudyNote) => {
    try {
      const updated = await authFetch<StudyNote>(`/workspaces/${workspaceId}/notes/${note.id}/index-as-source`, {
        method: 'POST',
        body: JSON.stringify({ enabled: !note.indexed_document_id }),
      });
      setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
      notify(updated.indexed_document_id ? 'Note indexed into RAG.' : 'Note removed from RAG.', 'info');
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  const deleteNote = async (id: string) => {
    try {
      await authFetch<void>(`/workspaces/${workspaceId}/notes/${id}`, { method: 'DELETE' });
      setNotes((prev) => prev.filter((n) => n.id !== id));
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  const createDeck = async () => {
    if (!newDeckTitle.trim()) return;
    try {
      const deck = await authFetch<FlashcardDeck>(`/workspaces/${workspaceId}/flashcard-decks`, {
        method: 'POST',
        body: JSON.stringify({ title: newDeckTitle.trim() }),
      });
      setDecks((prev) => [deck, ...prev]);
      setNewDeckTitle('');
      notify('Deck created.', 'success');
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  const rateCard = async (cardId: string, rating: number) => {
    try {
      await authFetch(`/workspaces/${workspaceId}/flashcards/${cardId}/review`, {
        method: 'POST',
        body: JSON.stringify({ rating }),
      });
      setFlipped(false);
      setCardIdx((prev) => (prev + 1 < cards.length ? prev + 1 : 0));
      notify('Review recorded (FSRS updated).', 'success');
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  const openQuiz = async (quizId: string) => {
    setActiveQuizId(quizId);
    setAnswers({});
    setLastScore(null);
    const qs = await authFetch<QuizQuestion[]>(`/workspaces/${workspaceId}/quizzes/${quizId}/questions`);
    setQuestions(qs);
  };

  const submitQuiz = async () => {
    if (!activeQuizId) return;
    setBusy(true);
    try {
      const attempt = await authFetch<{ id: string }>(`/workspaces/${workspaceId}/quizzes/${activeQuizId}/attempts`, {
        method: 'POST',
      });
      const graded = await authFetch<{ id: string; score_pct: number; missed_question_ids_json: string[] }>(
        `/workspaces/${workspaceId}/attempts/${attempt.id}/submit`,
        { method: 'POST', body: JSON.stringify({ answers }) }
      );
      setLastScore({ attemptId: graded.id, pct: graded.score_pct, missed: graded.missed_question_ids_json.length });
      notify(`Scored ${graded.score_pct}%.`, 'success');
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const saveMissed = async () => {
    if (!lastScore) return;
    try {
      const res = await authFetch<{ saved_count: number }>(
        `/workspaces/${workspaceId}/attempts/${lastScore.attemptId}/save-missed-flashcards`,
        { method: 'POST' }
      );
      notify(`Saved ${res.saved_count} missed questions to Quiz Mistakes deck.`, 'success');
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  const createSlideDeck = async () => {
    if (!newSlideTitle.trim()) return;
    try {
      const deck = await authFetch<SlideDeck>(`/workspaces/${workspaceId}/slide-decks`, {
        method: 'POST',
        body: JSON.stringify({
          title: newSlideTitle.trim(),
          theme_key: 'slate',
          slides_json: [{ title: newSlideTitle.trim(), bullets: ['Key idea 1', 'Key idea 2'] }],
        }),
      });
      setSlides((prev) => [deck, ...prev]);
      setNewSlideTitle('');
      notify('Slide deck created.', 'success');
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  const runSearch = async () => {
    if (!searchQ.trim()) return;
    try {
      const res = await authFetch<{ results: SearchHit[] }>(`/search?q=${encodeURIComponent(searchQ.trim())}`);
      setHits(res.results);
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  const activeCard = cards[cardIdx];

  return (
    <aside
      aria-label="Study tools panel"
      className="panel-enter fixed inset-y-0 right-0 z-40 w-full max-w-[420px] flex flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-island)] text-[var(--text-primary)]"
      style={{ boxShadow: 'var(--shadow-popover)' }}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[var(--accent-sky)]" />
          <h2 className="text-[14px] font-semibold">Study Tools</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close study tools"
          className="p-1.5 rounded-lg hover:bg-[var(--bg-tile)] text-[var(--text-secondary)]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Tab Strip */}
      <div role="tablist" aria-label="Study tool sections" className="flex items-center gap-1 px-3 py-2 border-b border-[var(--border-subtle)] overflow-x-auto no-scrollbar">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-medium whitespace-nowrap ${
                active
                  ? 'bg-[var(--accent-primary)] text-white'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-tile)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {tab === 'notes' && (
          <>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-tile)] p-3 space-y-2">
              <input
                type="text"
                placeholder="Note title…"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-[13px]"
              />
              <textarea
                placeholder="Write Markdown study notes…"
                rows={3}
                value={noteBody}
                onChange={(e) => setNoteBody(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-[13px]"
              />
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={busy || !noteTitle.trim()}
                  onClick={() => void createNote()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--accent-primary)] text-white text-[12px] font-medium disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" /> Save Note
                </button>
                <div className="flex items-center gap-1.5">
                  <select
                    aria-label="Summary length"
                    value={summaryPreset}
                    onChange={(e) => setSummaryPreset(e.target.value as 'brief' | 'standard' | 'detailed')}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 text-[11px]"
                  >
                    <option value="brief">Brief</option>
                    <option value="standard">Standard</option>
                    <option value="detailed">Detailed</option>
                  </select>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void generateSummary()}
                    className="px-2.5 py-1.5 rounded-lg bg-[var(--accent-soft)] text-[var(--accent-primary)] text-[12px] font-medium"
                  >
                    Summarize
                  </button>
                </div>
              </div>
            </div>

            {notes.length === 0 ? (
              <p className="text-[12.5px] text-[var(--text-muted)]">No saved notes yet.</p>
            ) : (
              notes.map((n) => (
                <div key={n.id} className="rounded-xl border border-[var(--border-subtle)] p-3 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[13px] font-semibold">{n.title}</p>
                      <span className="text-[10.5px] uppercase tracking-wide text-[var(--text-muted)]">
                        {n.note_kind} · v{n.version_number}
                      </span>
                    </div>
                    <button type="button" onClick={() => void deleteNote(n.id)} aria-label="Delete note" className="p-1 text-[var(--text-muted)] hover:text-[var(--status-error)]">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-[12.5px] text-[var(--text-secondary)] whitespace-pre-line line-clamp-4">
                    {n.markdown_mirror}
                  </p>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void toggleNoteIndex(n)}
                      className="text-[11px] font-medium px-2 py-1 rounded-md border border-[var(--border-subtle)] hover:bg-[var(--bg-tile)]"
                    >
                      {n.indexed_document_id ? 'Unindex source' : 'Index as source'}
                    </button>
                    <a
                      href={`${API_BASE_URL}/workspaces/${workspaceId}/notes/${n.id}/export/markdown`}
                      className="inline-flex items-center gap-1 text-[11px] text-[var(--accent-sky)] hover:underline"
                    >
                      <Download className="w-3 h-3" /> .md
                    </a>
                  </div>
                </div>
              ))
            )}
          </>
        )}

        {tab === 'flashcards' && (
          <>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="New deck title…"
                value={newDeckTitle}
                onChange={(e) => setNewDeckTitle(e.target.value)}
                className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-[13px]"
              />
              <button type="button" onClick={() => void createDeck()} className="px-3 py-1.5 rounded-lg bg-[var(--accent-primary)] text-white text-[12px] font-medium">
                Add
              </button>
            </div>
            <div className="space-y-2">
              {decks.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setActiveDeckId(d.id)}
                  className={`w-full text-left rounded-xl border p-3 ${
                    activeDeckId === d.id
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-subtle)] hover:bg-[var(--bg-tile)]'
                  }`}
                >
                  <p className="text-[13px] font-semibold">{d.title}</p>
                  <p className="text-[11.5px] font-mono-code text-[var(--text-muted)]">
                    {d.card_count} cards · {d.due_count} due
                  </p>
                </button>
              ))}
            </div>
            {activeCard && (
              <div className="rounded-xl border border-[var(--border-strong)] p-4 space-y-3 bg-[var(--bg-tile)]">
                <p className="text-[11px] font-mono-code text-[var(--text-muted)]">
                  Card {cardIdx + 1}/{cards.length} · {activeCard.bucket} · Press Space to flip
                </p>
                <p className="text-[14px] font-medium">{flipped ? activeCard.back : activeCard.front}</p>
                {!flipped ? (
                  <button type="button" onClick={() => setFlipped(true)} className="w-full py-1.5 rounded-lg bg-[var(--accent-primary)] text-white text-[12.5px] font-medium">
                    Show Answer
                  </button>
                ) : (
                  <div className="grid grid-cols-4 gap-1.5">
                    {(['Again', 'Hard', 'Good', 'Easy'] as const).map((label, i) => (
                      <button
                        key={label}
                        type="button"
                        onClick={() => void rateCard(activeCard.id, i + 1)}
                        className="py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[11.5px] font-semibold hover:bg-[var(--accent-soft)]"
                      >
                        {i + 1} · {label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {tab === 'quiz' && (
          <>
            <div className="space-y-2">
              {quizzes.length === 0 ? (
                <p className="text-[12.5px] text-[var(--text-muted)]">No quizzes yet.</p>
              ) : (
                quizzes.map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => void openQuiz(q.id)}
                    className="w-full text-left rounded-xl border border-[var(--border-subtle)] p-3 hover:bg-[var(--bg-tile)]"
                  >
                    <p className="text-[13px] font-semibold">{q.title}</p>
                    <p className="text-[11px] font-mono-code text-[var(--text-muted)]">
                      {q.difficulty} · {q.question_count} questions
                    </p>
                  </button>
                ))
              )}
            </div>
            {questions.length > 0 && (
              <div className="space-y-3 pt-2">
                {questions.map((q, qi) => (
                  <div key={q.id} className="rounded-xl border border-[var(--border-subtle)] p-3 space-y-2">
                    <p className="text-[13px] font-medium">
                      {qi + 1}. {q.prompt}
                    </p>
                    <div className="space-y-1">
                      {q.options_json.map((opt, oi) => (
                        <button
                          key={oi}
                          type="button"
                          onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: oi }))}
                          className={`w-full text-left px-2.5 py-1.5 rounded-lg text-[12px] border ${
                            answers[q.id] === oi
                              ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                              : 'border-[var(--border-subtle)]'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void submitQuiz()}
                  className="w-full py-2 rounded-lg bg-[var(--accent-primary)] text-white text-[13px] font-semibold"
                >
                  Submit Quiz
                </button>
                {lastScore && (
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-tile)] p-3 flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold font-mono-code">Score: {lastScore.pct}%</span>
                    {lastScore.missed > 0 && (
                      <button type="button" onClick={() => void saveMissed()} className="text-[11.5px] font-medium px-2.5 py-1 rounded-lg bg-[var(--accent-soft)] text-[var(--accent-primary)]">
                        Save missed ({lastScore.missed})
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {tab === 'slides' && (
          <>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="New slide deck title…"
                value={newSlideTitle}
                onChange={(e) => setNewSlideTitle(e.target.value)}
                className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-[13px]"
              />
              <button type="button" onClick={() => void createSlideDeck()} className="px-3 py-1.5 rounded-lg bg-[var(--accent-primary)] text-white text-[12px] font-medium">
                Create
              </button>
            </div>
            {slides.map((s) => (
              <div key={s.id} className="rounded-xl border border-[var(--border-subtle)] p-3 space-y-1">
                <p className="text-[13px] font-semibold">{s.title}</p>
                <p className="text-[11px] font-mono-code text-[var(--text-muted)]">
                  Theme: {s.theme_key} · {s.slides_json.length} slides
                </p>
              </div>
            ))}
          </>
        )}

        {tab === 'search' && (
          <>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runSearch();
              }}
              className="flex gap-2"
            >
              <input
                type="search"
                placeholder="Search notes, sources, cards, quizzes…"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-[13px]"
              />
              <button type="submit" className="px-3 py-1.5 rounded-lg bg-[var(--accent-primary)] text-white text-[12px] font-medium">
                Search
              </button>
            </form>
            <div className="space-y-2">
              {hits.map((h) => (
                <div key={`${h.kind}-${h.id}`} className="rounded-xl border border-[var(--border-subtle)] p-3">
                  <span className="text-[10.5px] uppercase font-mono-code text-[var(--accent-sky)]">{h.kind}</span>
                  <p className="text-[13px] font-semibold">{h.title}</p>
                  <p className="text-[12px] text-[var(--text-secondary)] line-clamp-2">{h.snippet}</p>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
