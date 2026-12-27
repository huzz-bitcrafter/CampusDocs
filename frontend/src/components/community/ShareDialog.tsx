import { useEffect, useState } from 'react';
import { Check, Copy, Globe, Languages, X } from 'lucide-react';
import { apiClient } from '../../api/client';
import type { ShareLink } from '../../api/expansionTypes';
import type { Workspace } from '../../types/api';
import { NavigationDialog } from '../layout/NavigationDialog';
import { Failure, message } from './Status';

export function ShareDialog({
  workspace,
  onDismiss,
}: {
  workspace: Workspace;
  onDismiss: () => void;
}) {
  const [tab, setTab] = useState<'Publish' | 'Translate'>('Publish');
  const [links, setLinks] = useState<ShareLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [expiry, setExpiry] = useState('');
  const [copied, setCopied] = useState('');
  const [revoke, setRevoke] = useState('');
  const [text, setText] = useState('');
  const [language, setLanguage] = useState('English');
  const [translated, setTranslated] = useState('');
  const [original, setOriginal] = useState(false);
  useEffect(() => {
    let active = true;
    setLoading(true);
    apiClient
      .listShares(workspace.id)
      .then((rows) => {
        if (active) {
          setLinks(rows);
          setError('');
        }
      })
      .catch((cause) => {
        if (active) setError(message(cause));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspace.id, refresh]);
  async function copy(link: ShareLink) {
    try {
      await navigator.clipboard.writeText(
        location.origin + '/public/p/' + encodeURIComponent(link.slug),
      );
      setCopied(link.id);
    } catch {
      setError(
        'Copy is unavailable. Select the address below and copy it manually.',
      );
    }
  }
  return (
    <NavigationDialog
      title="Share and translate"
      onDismiss={() => {
        if (!busy) onDismiss();
      }}
    >
      <div className="ui-dialog">
        <header className="flex gap-3 justify-between items-center">
          <h2 className="font-semibold text-lg">Share & translate</h2>
          <button
            className="ui-button"
            disabled={busy}
            aria-label="Close share"
            onClick={onDismiss}
          >
            <X size={16} />
          </button>
        </header>
        <p className="text-sm truncate text-[var(--text-secondary)]">
          {workspace.name}
        </p>
        <div role="group" aria-label="Share tools" className="flex gap-2">
          {(['Publish', 'Translate'] as const).map((value) => (
            <button
              key={value}
              className="ui-button"
              disabled={busy}
              aria-pressed={tab === value}
              onClick={() => {
                setTab(value);
                setError('');
              }}
            >
              {value === 'Publish' ? (
                <Globe size={16} />
              ) : (
                <Languages size={16} />
              )}
              {value}
            </button>
          ))}
        </div>
        <Failure
          error={error}
          retry={
            !loading && tab === 'Publish'
              ? () => setRefresh((n) => n + 1)
              : undefined
          }
        />
        {tab === 'Publish' ? (
          <>
            <p className="text-sm text-[var(--text-secondary)]">
              Anyone with a published link can read this page’s title and saved
              notes. Review the notes before sharing.
            </p>
            <label>
              Expires (optional)
              <input
                type="datetime-local"
                className="ui-field mt-1"
                value={expiry}
                onChange={(e) => setExpiry(e.target.value)}
              />
            </label>
            <button
              className="ui-button"
              data-primary="true"
              disabled={busy || workspace.is_locked}
              onClick={() => {
                setBusy(true);
                void apiClient
                  .createShare(workspace.id, {
                    permission: 'view',
                    expires_at: expiry ? new Date(expiry).toISOString() : null,
                  })
                  .then((row) => {
                    setLinks((previous) => [row, ...previous]);
                    setError('');
                  })
                  .catch((cause) => setError(message(cause)))
                  .finally(() => setBusy(false));
              }}
            >
              Create read-only link
            </button>
            {loading ? (
              <p role="status">Loading published links…</p>
            ) : !links.length ? (
              <p className="ui-empty">This page has no published links.</p>
            ) : (
              <ul
                className="space-y-3 max-h-72 overflow-auto"
                aria-label="Published links"
              >
                {links.map((link) => (
                  <li
                    key={link.id}
                    className="border border-[var(--border-subtle)] p-3 rounded-xl"
                  >
                    <p className="text-xs text-[var(--text-secondary)]">
                      {!link.is_enabled
                        ? 'Revoked'
                        : link.expires_at &&
                            new Date(link.expires_at) < new Date()
                          ? 'Expired'
                          : 'Published'}
                      {link.expires_at &&
                        ' · until ' +
                          new Date(link.expires_at).toLocaleString()}
                    </p>
                    <input
                      readOnly
                      aria-label="Published address"
                      className="ui-field mt-2 text-xs"
                      value={
                        location.origin +
                        '/public/p/' +
                        encodeURIComponent(link.slug)
                      }
                    />
                    <div className="flex gap-2 mt-2">
                      <button
                        className="ui-button"
                        disabled={!link.is_enabled || busy}
                        onClick={() => void copy(link)}
                      >
                        {copied === link.id ? (
                          <Check size={14} />
                        ) : (
                          <Copy size={14} />
                        )}
                        {copied === link.id ? 'Copied' : 'Copy link'}
                      </button>
                      <button
                        className="ui-button"
                        disabled={!link.is_enabled || busy}
                        onClick={() => {
                          if (revoke !== link.id) return setRevoke(link.id);
                          setBusy(true);
                          void apiClient
                            .revokeShare(workspace.id, link.id)
                            .then(() => {
                              setLinks((previous) =>
                                previous.map((row) =>
                                  row.id === link.id
                                    ? { ...row, is_enabled: false }
                                    : row,
                                ),
                              );
                              setRevoke('');
                            })
                            .catch((cause) => setError(message(cause)))
                            .finally(() => setBusy(false));
                        }}
                      >
                        {revoke === link.id ? 'Confirm revoke' : 'Revoke'}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <>
            <label>
              Text
              <textarea
                rows={6}
                maxLength={8000}
                className="ui-field mt-1"
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  setTranslated('');
                }}
              />
            </label>
            <label>
              Translate into
              <input
                className="ui-field mt-1"
                value={language}
                maxLength={40}
                onChange={(e) => {
                  setLanguage(e.target.value);
                  setTranslated('');
                }}
              />
            </label>
            <button
              className="ui-button"
              data-primary="true"
              disabled={
                busy ||
                !text.trim() ||
                language.trim().length < 2 ||
                workspace.ai_enabled === false
              }
              onClick={() => {
                setBusy(true);
                void apiClient
                  .translate(text, language)
                  .then((result) => {
                    setTranslated(result.translated_text);
                    setOriginal(false);
                    setError('');
                  })
                  .catch((cause) => setError(message(cause)))
                  .finally(() => setBusy(false));
              }}
            >
              {busy ? 'Translating…' : 'Translate text'}
            </button>
            {translated && (
              <section aria-label="Translation" className="ui-card">
                <button
                  className="underline text-sm mb-3"
                  onClick={() => setOriginal((value) => !value)}
                >
                  {original ? 'Show translation' : 'Show original'}
                </button>
                <p className="whitespace-pre-wrap break-words text-sm">
                  {original ? text : translated}
                </p>
              </section>
            )}
          </>
        )}
      </div>
    </NavigationDialog>
  );
}
