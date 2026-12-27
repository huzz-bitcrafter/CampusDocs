import { useEffect, useState } from 'react';
import { apiClient } from '../../api/client';
import type { SearchHit, SlideDeck, Slide } from '../../api/expansionTypes';
import { field, button, primary, box, errorMessage } from './studyControls';
export function SlideSearchTools({
  wid,
  search,
  active,
  onNavigate,
  initialId,
}: {
  wid: string;
  search: boolean;
  active: boolean;
  onNavigate?: (hit: SearchHit) => void;
  initialId?: string;
}) {
  const [rows, setRows] = useState<SlideDeck[]>([]),
    [deck, setDeck] = useState<SlideDeck>(),
    [title, setTitle] = useState(''),
    [query, setQuery] = useState(''),
    [hits, setHits] = useState<SearchHit[]>([]);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [searched, setSearched] = useState(false);
  useEffect(() => {
    if (active && !search)
      void apiClient
        .listSlideDecks(wid)
        .then(setRows)
        .catch((e) => setError(errorMessage(e)));
  }, [wid, active, search]);
  useEffect(() => {
    if (initialId && !deck) setDeck(rows.find((item) => item.id === initialId));
  }, [initialId, rows]);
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
  const update = (index: number, patch: Partial<Slide>) =>
    setDeck((old) =>
      old
        ? {
            ...old,
            slides_json: old.slides_json.map((slide, i) =>
              i === index ? { ...slide, ...patch } : slide,
            ),
          }
        : old,
    );
  if (search)
    return (
      <div className="space-y-4">
        <h3 className="text-lg font-semibold">Find study material</h3>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              setHits((await apiClient.search(query.trim())).results);
              setSearched(true);
            });
          }}
        >
          <input
            type="search"
            className={field}
            aria-label="Search study content"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Notes, sources, cards, quizzes…"
            required
          />
          <button className={primary} disabled={busy}>
            Search
          </button>
        </form>
        {searched && !hits.length && (
          <p role="status" className="text-sm">
            No results. Try a different phrase.
          </p>
        )}
        {hits.map((hit) => (
          <button
            key={hit.kind + hit.id}
            type="button"
            className={box + ' block w-full text-left hover:bg-[var(--bg-tile)]'}
            disabled={!onNavigate}
            onClick={() => onNavigate?.(hit)}
          >
            <span className="text-xs text-[var(--accent-sky)]">{hit.kind}</span>
            <strong className="mt-1 block text-sm">{hit.title}</strong>
            <span className="mt-2 block text-sm text-[var(--text-secondary)]">{hit.snippet}</span>
          </button>
        ))}
        {error && <p role="alert">{error}</p>}
      </div>
    );
  return (
    <div className="space-y-5">
      <h3 className="text-lg font-semibold">Slide decks</h3>
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            const created = await apiClient.createSlideDeck(wid, {
              title: title.trim(),
              theme_key: 'academic_light',
              slides_json: [{ title: title.trim(), bullets: [] }],
            });
            setRows((old) => [created, ...old]);
            setDeck(created);
            setTitle('');
          });
        }}
      >
        <input
          aria-label="Slide deck title"
          className={field + ' flex-1'}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          placeholder="Presentation title"
        />
        <button className={primary} disabled={busy || !title.trim()}>
          Create deck
        </button>
      </form>
      <div className="flex flex-wrap gap-2">
        {rows.map((row) => (
          <button key={row.id} className={button} onClick={() => setDeck(row)}>
            {row.title}
          </button>
        ))}
      </div>
      {!rows.length && (
        <p className="text-sm text-[var(--text-muted)]">
          Create a deck, then add and arrange your slides.
        </p>
      )}
      {deck && (
        <div className="space-y-4">
          <label className="block text-sm">
            Theme
            <select
              className={field + ' mt-1'}
              value={deck.theme_key}
              onChange={(e) => setDeck({ ...deck, theme_key: e.target.value as SlideDeck['theme_key'] })}
            >
              {['slate', 'academic_light', 'midnight', 'editorial'].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          {deck.slides_json.map((slide, index) => (
            <section key={index} className={box + ' space-y-3'} aria-label={'Slide ' + (index + 1)}>
              <label className="block text-sm">
                Slide {index + 1} title
                <input
                  className={field + ' mt-1'}
                  value={slide.title || ''}
                  onChange={(e) => update(index, { title: e.target.value })}
                />
              </label>
              <label className="block text-sm">
                Bullets, one per line
                <textarea
                  className={field + ' mt-1 min-h-28'}
                  value={(slide.bullets || []).join('\n')}
                  onChange={(e) => update(index, { bullets: e.target.value.split('\n') })}
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  className={button}
                  disabled={index === 0 || busy}
                  onClick={() =>
                    setDeck((old) => {
                      if (!old) return old;
                      const list = [...old.slides_json];
                      [list[index - 1], list[index]] = [list[index], list[index - 1]];
                      return { ...old, slides_json: list };
                    })
                  }
                >
                  Move up
                </button>
                <button
                  className={button}
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      const saved = await apiClient.updateSlideDeck(wid, deck.id, {
                        slides_json: deck.slides_json,
                        theme_key: deck.theme_key,
                      });
                      const remixed = await apiClient.remixSlide(wid, saved.id, index, {
                        title: slide.title,
                        bullets: slide.bullets,
                        layout_variant: slide.layout_variant === 'title' ? 'bullets' : 'title',
                      });
                      setDeck(remixed);
                      setRows((old) => old.map((item) => (item.id === remixed.id ? remixed : item)));
                    })
                  }
                >
                  Remix layout
                </button>
                <button
                  className={button}
                  disabled={busy}
                  onClick={() =>
                    setDeck({ ...deck, slides_json: deck.slides_json.filter((_, i) => i !== index) })
                  }
                >
                  Remove slide
                </button>
              </div>
            </section>
          ))}
          <div className="flex flex-wrap gap-2">
            <button
              className={button}
              onClick={() =>
                setDeck({
                  ...deck,
                  slides_json: [...deck.slides_json, { title: 'New slide', bullets: [] }],
                })
              }
            >
              Add slide
            </button>
            <button
              disabled={busy}
              className={primary}
              onClick={() =>
                void run(async () => {
                  const saved = await apiClient.updateSlideDeck(wid, deck.id, {
                    slides_json: deck.slides_json,
                    theme_key: deck.theme_key,
                  });
                  setDeck(saved);
                  setRows((old) => old.map((item) => (item.id === saved.id ? saved : item)));
                })
              }
            >
              {busy ? 'Saving…' : 'Save deck'}
            </button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-[var(--status-error)]">
          {error}
        </p>
      )}
    </div>
  );
}
