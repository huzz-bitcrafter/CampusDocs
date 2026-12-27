import { useEffect, useState } from 'react';
import { apiClient } from '../api/client';
import type { PublicSnapshot } from '../api/expansionTypes';

export function PublicPage({ slug }: { slug: string }) {
  const [snapshot, setSnapshot] = useState<PublicSnapshot>();
  const [error, setError] = useState('');
  useEffect(() => {
    let current = true;
    void apiClient
      .getPublicSnapshot(slug)
      .then((value) => {
        if (current) setSnapshot(value);
      })
      .catch((cause) => {
        if (current) setError(cause instanceof Error ? cause.message : 'This page is unavailable.');
      });
    return () => {
      current = false;
    };
  }, [slug]);
  return (
    <main className="ui-page min-h-screen">
      <header className="ui-toolbar">
        <a href="/" className="ui-button">
          CampusDocs
        </a>
        <span>Published page · Read only</span>
      </header>
      {error ? (
        <p role="alert" className="ui-error">
          {error}
        </p>
      ) : !snapshot ? (
        <p role="status">Opening published page…</p>
      ) : (
        <>
          <h1>{snapshot.title}</h1>
          <p className="mt-2 text-[var(--text-secondary)]">{snapshot.subject_code}</p>
          <div className="grid gap-4 mt-6">
            {snapshot.notes.length ? (
              snapshot.notes.map((note, index) => (
                <article className="ui-card" key={index}>
                  <h2 className="text-lg font-semibold">{note.title}</h2>
                  <div className="whitespace-pre-wrap break-words mt-3 text-sm leading-7">
                    {note.markdown}
                  </div>
                </article>
              ))
            ) : (
              <p className="ui-empty">No notes have been added to this page.</p>
            )}
          </div>
        </>
      )}
    </main>
  );
}
