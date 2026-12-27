import { useCallback, useEffect, useState } from 'react';
import { apiClient } from '../../api/client';
import type { Flashcard, FlashcardDeck, FlashcardStats } from '../../api/expansionTypes';
import { field, button, primary, box, errorMessage, downloadText } from './studyControls';
export function CardTools({
  wid,
  active,
  initialId,
  initialCardId,
}: {
  wid: string;
  active: boolean;
  initialId?: string;
  initialCardId?: string;
}) {
  const [decks, setDecks] = useState<FlashcardDeck[]>([]),
    [stats, setStats] = useState<FlashcardStats>(),
    [deck, setDeck] = useState<string>(),
    [cards, setCards] = useState<Flashcard[]>([]);
  const [index, setIndex] = useState(0),
    [flipped, setFlipped] = useState(false),
    [title, setTitle] = useState(''),
    [front, setFront] = useState(''),
    [back, setBack] = useState(''),
    [count, setCount] = useState(10);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const refresh = useCallback(async () => {
    const [rows, totals] = await Promise.all([
      apiClient.listFlashcardDecks(wid),
      apiClient.getFlashcardStats(wid),
    ]);
    setDecks(rows);
    setStats(totals);
  }, [wid]);
  useEffect(() => {
    if (active) void refresh().catch((e) => setError(errorMessage(e)));
  }, [active, refresh]);
  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await task();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const select = async (id: string) => {
    setDeck(id);
    setIndex(0);
    setFlipped(false);
    const rows = await apiClient.listFlashcards(wid, id);
    setCards(rows);
    if (id === initialId && initialCardId)
      setIndex(
        Math.max(
          0,
          rows.findIndex((row) => row.id === initialCardId),
        ),
      );
  };
  useEffect(() => {
    if (initialId && active && !deck) void select(initialId).catch((e) => setError(errorMessage(e)));
  }, [initialId, active]);
  const card = cards[index];
  const rate = async (rating: number) => {
    if (!card || busy) return;
    await run(async () => {
      const updated = await apiClient.reviewFlashcard(wid, card.id, rating);
      setCards((rows) => rows.map((c) => (c.id === updated.id ? updated : c)));
      setIndex((i) => (i + 1) % cards.length);
      setFlipped(false);
      await refresh();
    });
  };
  useEffect(() => {
    if (!active) return;
    const handler = (event: KeyboardEvent) => {
      if (
        (event.target as HTMLElement)?.closest('input,textarea,select,button,[contenteditable="true"]')
      )
        return;
      if (event.code === 'Space' && card) {
        event.preventDefault();
        setFlipped((v) => !v);
      } else if (flipped && /^[1-4]$/.test(event.key)) {
        event.preventDefault();
        void rate(Number(event.key));
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  });
  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-lg font-semibold">Flashcards</h3>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Review a little each day. Ratings update your schedule.
        </p>
      </div>
      {stats && (
        <section aria-label="Review statistics" className={box}>
          <div className="grid grid-cols-3 gap-3 text-sm">
            {[
              [stats.reviewed_today + '/' + stats.daily_goal, 'Daily goal'],
              [stats.streak_days, 'Day streak'],
              [stats.due_now, 'Due now'],
            ].map(([value, label]) => (
              <div key={label}>
                <strong className="block text-xl tabular-nums">{value}</strong>
                <span className="text-xs text-[var(--text-muted)]">{label}</span>
              </div>
            ))}
          </div>
          <div role="group" className="mt-4 flex gap-1 flex-wrap" aria-label="Review activity">
            {!Object.keys(stats.heatmap).length && (
              <p className="text-xs text-[var(--text-secondary)]">
                Rate a card to start your review history.
              </p>
            )}
            {Object.entries(stats.heatmap)
              .slice(-42)
              .map(([day, total]) => (
                <span
                  key={day}
                  role="img"
                  aria-label={day + ' · ' + total + ' reviews'}
                  title={day + ': ' + total + ' reviews'}
                  className={
                    'size-3 rounded-sm ' + (total ? 'bg-[var(--accent-primary)]' : 'bg-[var(--bg-tile)]')
                  }
                />
              ))}
          </div>
          <p className="mt-3 text-xs text-[var(--text-muted)]">
            {Object.entries(stats.buckets)
              .map(([name, total]) => name + ' ' + total)
              .join(' · ')}
          </p>
        </section>
      )}
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            const created = await apiClient.createFlashcardDeck(wid, { title: title.trim() });
            setTitle('');
            await refresh();
            await select(created.id);
          });
        }}
      >
        <input
          className={field + ' flex-1 basis-48'}
          placeholder="New deck title"
          aria-label="Deck title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          maxLength={255}
        />
        <button className={primary} disabled={busy || !title.trim()}>
          Create deck
        </button>
        <select
          className={field + ' max-w-32'}
          aria-label="Card count"
          value={count}
          onChange={(e) => setCount(Number(e.target.value))}
        >
          {[10, 20, 30, 75].map((n) => (
            <option key={n} value={n}>
              {n} cards
            </option>
          ))}
        </select>
        <button
          type="button"
          className={button}
          disabled={busy}
          onClick={() =>
            void run(async () => {
              const created = await apiClient.generateFlashcards(wid, {
                title: title || undefined,
                card_count: count,
              });
              await refresh();
              await select(created.id);
            })
          }
        >
          Generate
        </button>
      </form>
      <div className="grid gap-5 md:grid-cols-[220px_minmax(0,1fr)]">
        <div className="space-y-2">
          {!decks.length && (
            <p className="text-sm text-[var(--text-muted)]">
              Create a deck or generate cards from selected sources.
            </p>
          )}
          {decks.map((d) => (
            <button
              key={d.id}
              type="button"
              className={box + ' w-full text-left ' + (deck === d.id ? 'bg-[var(--accent-soft)]' : '')}
              onClick={() => void run(() => select(d.id))}
            >
              <strong className="block text-sm">{d.title}</strong>
              <span className="text-xs text-[var(--text-muted)]">
                {d.card_count} cards · {d.due_count} due
              </span>
            </button>
          ))}
        </div>
        {deck && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {(['csv', 'tsv'] as const).map((fmt) => (
                <button
                  type="button"
                  key={fmt}
                  className={button}
                  disabled={busy}
                  onClick={() =>
                    void run(async () =>
                      downloadText(
                        await apiClient.exportFlashcards(wid, deck, fmt),
                        'flashcards.' + fmt,
                      ),
                    )
                  }
                >
                  Export {fmt.toUpperCase()}
                </button>
              ))}
            </div>
            {card ? (
              <section className={box + ' space-y-4'} aria-label="Flashcard review">
                <p className="text-xs text-[var(--text-muted)]">
                  Card {index + 1} of {cards.length} · {card.bucket} · scheduled {card.scheduled_days}{' '}
                  days
                </p>
                <p className="min-h-24 whitespace-pre-wrap text-lg">
                  {flipped ? card.back : card.front}
                </p>
                {flipped && card.explanation && (
                  <p className="text-sm text-[var(--text-secondary)]">{card.explanation}</p>
                )}
                <button
                  type="button"
                  className={primary + ' w-full'}
                  disabled={busy}
                  onClick={() => setFlipped((v) => !v)}
                >
                  {flipped ? 'Show question' : 'Show answer'}
                </button>
                {flipped && (
                  <div className="grid grid-cols-4 gap-1">
                    {['Again', 'Hard', 'Good', 'Easy'].map((label, i) => (
                      <button
                        key={label}
                        type="button"
                        className={button + ' px-1'}
                        disabled={busy}
                        onClick={() => void rate(i + 1)}
                      >
                        {i + 1} {label}
                      </button>
                    ))}
                  </div>
                )}
              </section>
            ) : (
              <p className="text-sm text-[var(--text-muted)]">Add your first card below.</p>
            )}
            <form
              className={box + ' space-y-3'}
              onSubmit={(e) => {
                e.preventDefault();
                void run(async () => {
                  await apiClient.createFlashcard(wid, deck, { front: front.trim(), back: back.trim() });
                  setFront('');
                  setBack('');
                  await select(deck);
                  await refresh();
                });
              }}
            >
              <h4 className="font-semibold text-sm">Add a card</h4>
              <textarea
                aria-label="Card question"
                placeholder="Question"
                className={field}
                value={front}
                required
                onChange={(e) => setFront(e.target.value)}
              />
              <textarea
                aria-label="Card answer"
                placeholder="Answer"
                className={field}
                value={back}
                required
                onChange={(e) => setBack(e.target.value)}
              />
              <button className={button} disabled={busy || !front.trim() || !back.trim()}>
                Save card
              </button>
            </form>
          </div>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-[var(--status-error)]">
          {error}
        </p>
      )}
    </div>
  );
}
