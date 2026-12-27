import { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import { apiClient } from '../../api/client';
import type { SearchHit } from '../../api/expansionTypes';
import { NavigationDialog } from '../layout/NavigationDialog';
import { Failure, message } from './Status';

export function SearchPalette({
  onDismiss,
  onOpenResult,
}: {
  onDismiss: () => void;
  onOpenResult: (hit: SearchHit) => void;
}) {
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('');
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setHits([]);
    setError('');
    setBusy(!!query.trim());
    if (!query.trim()) return;
    const timer = window.setTimeout(() => {
      apiClient
        .search(query.trim(), kind || undefined, controller.signal)
        .then((data) => {
          if (!controller.signal.aborted) setHits(data.results);
        })
        .catch((cause) => {
          if (!controller.signal.aborted) setError(message(cause));
        })
        .finally(() => {
          if (!controller.signal.aborted) setBusy(false);
        });
    }, 250);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query, kind, refresh]);
  return (
    <NavigationDialog title="Search your workspace" onDismiss={onDismiss}>
      <div className="ui-dialog">
        <header className="flex justify-between items-center">
          <h2 className="text-lg font-semibold">Search</h2>
          <button
            className="ui-button"
            aria-label="Close search"
            onClick={onDismiss}
          >
            <X size={16} />
          </button>
        </header>
        <label className="flex gap-2 items-center">
          <Search size={18} />
          <input
            data-initial-focus
            type="search"
            className="ui-field"
            aria-label="Search all study content"
            placeholder="Pages, sources, notes and more"
            value={query}
            maxLength={200}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <select
          className="ui-field"
          aria-label="Search type"
          value={kind}
          onChange={(e) => setKind(e.target.value)}
        >
          <option value="">All content</option>
          {[
            'workspace',
            'document',
            'page',
            'segment',
            'note',
            'flashcard',
            'quiz',
            'message',
          ].map((value) => (
            <option key={value} value={value}>
              {value.charAt(0).toUpperCase() + value.slice(1)}
            </option>
          ))}
        </select>
        <Failure error={error} retry={() => setRefresh((n) => n + 1)} />
        {busy ? (
          <p role="status">Searching…</p>
        ) : !query.trim() ? (
          <p className="ui-empty">
            Search the pages and study material in your account.
          </p>
        ) : !hits.length && !error ? (
          <p role="status" className="ui-empty">
            No results for “{query}”. Try a topic or file name.
          </p>
        ) : (
          <ul
            aria-label="Search results"
            className="max-h-80 overflow-auto divide-y divide-[var(--border-subtle)]"
          >
            {hits.map((hit) => (
              <li key={hit.kind + hit.id}>
                <button
                  className="w-full text-left py-3"
                  onClick={() => {
                    onDismiss();
                    onOpenResult(hit);
                  }}
                >
                  <span className="block text-xs text-[var(--text-secondary)]">
                    {hit.kind}
                    {hit.page_number ? ' · page ' + hit.page_number : ''}
                    {hit.start_sec != null
                      ? ' · ' + Math.floor(hit.start_sec) + 's'
                      : ''}
                  </span>
                  <strong className="block mt-1">{hit.title}</strong>
                  <span className="block text-sm text-[var(--text-secondary)] line-clamp-2 mt-1">
                    {hit.snippet}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </NavigationDialog>
  );
}
