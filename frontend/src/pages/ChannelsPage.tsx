import { useEffect, useState, type FormEvent } from 'react';
import { Hash, Lock, LockOpen, Plus, Send } from 'lucide-react';
import { apiClient } from '../api/client';
import type { Channel, ChannelMessage } from '../api/expansionTypes';
import type { User } from '../types/api';
import { Failure, PageHeading, message } from '../components/community/Status';
import { NavigationDialog } from '../components/layout/NavigationDialog';

export function ChannelsPage({ user }: { user: User }) {
  const [channels, setChannels] = useState<Channel[]>([]);
  const [active, setActive] = useState<string>();
  const [messages, setMessages] = useState<ChannelMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [body, setBody] = useState('');
  const channel = channels.find((row) => row.id === active);
  useEffect(() => {
    let current = true;
    apiClient
      .listChannels()
      .then((rows) => {
        if (current) {
          setChannels(rows);
          setActive((previous) =>
            rows.some((row) => row.id === previous) ? previous : rows[0]?.id,
          );
          setError('');
        }
      })
      .catch((cause) => {
        if (current) setError(message(cause));
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [refresh]);
  useEffect(() => {
    let current = true;
    setMessages([]);
    setBody('');
    if (!active) return;
    setLoading(true);
    apiClient
      .getChannelMessages(active)
      .then((rows) => {
        if (current) {
          setMessages(rows);
          setError('');
        }
      })
      .catch((cause) => {
        if (current) setError(message(cause));
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [active, refresh]);
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    try {
      const row = await apiClient.createChannel({
        name: String(form.get('name')).trim(),
        description: String(form.get('description')).trim(),
      });
      setChannels((previous) => [...previous, row]);
      setActive(row.id);
      setCreating(false);
      setError('');
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  }
  async function send(event: FormEvent) {
    event.preventDefault();
    if (!channel || !body.trim() || busy) return;
    setBusy(true);
    try {
      const row = await apiClient.sendChannelMessage(channel.id, body.trim());
      setMessages((previous) => [...previous, row]);
      setBody('');
      setError('');
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="ui-page flex flex-col gap-5">
      <PageHeading
        title="Channels"
        description="Keep a shared study conversation in one place."
      >
        <button className="ui-button" onClick={() => setCreating(true)}>
          <Plus size={16} />
          New channel
        </button>
      </PageHeading>
      <Failure
        error={creating ? '' : error}
        retry={() => setRefresh((n) => n + 1)}
      />
      <div className="grid md:grid-cols-[220px_1fr] gap-4 flex-1 min-h-[420px] w-full">
        <aside className="ui-card">
          <h2 className="text-xs font-semibold text-[var(--text-secondary)] mb-3">
            Your channels
          </h2>
          {!channels.length && !loading && (
            <p className="text-sm text-[var(--text-secondary)]">
              Create a channel to start a conversation.
            </p>
          )}
          <nav aria-label="Channels" className="grid gap-1">
            {channels.map((row) => (
              <button
                key={row.id}
                className="ui-button justify-start !w-full"
                aria-pressed={active === row.id}
                disabled={busy}
                onClick={() => setActive(row.id)}
              >
                <Hash size={15} />
                <span className="truncate">{row.name}</span>
                {row.is_locked && (
                  <Lock size={13} aria-label="Locked" className="ml-auto" />
                )}
              </button>
            ))}
          </nav>
        </aside>
        <section
          className="ui-card flex flex-col min-w-0"
          aria-label="Channel messages"
        >
          {channel ? (
            <>
              <header className="flex justify-between gap-3 items-start pb-4 border-b border-[var(--border-subtle)]">
                <div>
                  <h2 className="font-semibold"># {channel.name}</h2>
                  <p className="text-sm text-[var(--text-secondary)] mt-1">
                    {channel.description}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    className="ui-button"
                    onClick={() => setRefresh((n) => n + 1)}
                  >
                    Refresh
                  </button>
                  {channel.owner_id === user.id && (
                    <button
                      className="ui-button"
                      disabled={busy}
                      onClick={() => {
                        setBusy(true);
                        void apiClient
                          .setChannelLocked(channel.id, !channel.is_locked)
                          .then((row) =>
                            setChannels((previous) =>
                              previous.map((c) => (c.id === row.id ? row : c)),
                            ),
                          )
                          .catch((cause) => setError(message(cause)))
                          .finally(() => setBusy(false));
                      }}
                    >
                      {channel.is_locked ? (
                        <LockOpen size={16} />
                      ) : (
                        <Lock size={16} />
                      )}
                      {channel.is_locked ? 'Unlock' : 'Lock'}
                    </button>
                  )}
                </div>
              </header>
              {loading ? (
                <p role="status" className="ui-empty">
                  Loading conversation…
                </p>
              ) : (
                <ol
                  className="flex-1 overflow-y-auto max-h-[60vh] py-4 space-y-4"
                  aria-label="Messages"
                >
                  {!messages.length && (
                    <li className="ui-empty">
                      No messages yet. Start with a question or share a study
                      update.
                    </li>
                  )}
                  {messages.map((row) => (
                    <li
                      key={row.id}
                      className="rounded-xl p-3 bg-[var(--bg-tile)]"
                    >
                      <p className="text-xs text-[var(--text-secondary)] mb-1">
                        {row.user_id === user.id ? 'You' : 'Channel member'} ·{' '}
                        {new Date(row.created_at).toLocaleString()}
                      </p>
                      <p className="text-sm whitespace-pre-wrap break-words">
                        {row.content}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
              {channel.is_locked && (
                <p className="text-xs text-[var(--text-secondary)] mb-2">
                  This channel is locked. Only its owner can post.
                </p>
              )}
              <form className="flex gap-2 mt-auto" onSubmit={send}>
                <textarea
                  aria-label="Message"
                  className="ui-field resize-y"
                  value={body}
                  maxLength={4000}
                  rows={2}
                  disabled={
                    busy || (channel.is_locked && channel.owner_id !== user.id)
                  }
                  placeholder="Write to your channel…"
                  onChange={(e) => setBody(e.target.value)}
                />
                <button
                  className="ui-button self-end"
                  disabled={
                    busy ||
                    !body.trim() ||
                    (channel.is_locked && channel.owner_id !== user.id)
                  }
                >
                  <Send size={16} />
                  Send
                </button>
              </form>
            </>
          ) : (
            <p className="ui-empty">Choose a channel to read its messages.</p>
          )}
        </section>
      </div>
      {creating && (
        <NavigationDialog
          title="Create channel"
          onDismiss={() => {
            if (!busy) setCreating(false);
          }}
        >
          <form className="ui-dialog" onSubmit={create}>
            <h2 className="font-semibold text-lg">New channel</h2>
            <label>
              Name
              <input
                data-initial-focus
                name="name"
                required
                maxLength={80}
                className="ui-field mt-1"
                placeholder="e.g. networks-study"
              />
            </label>
            <label>
              Description
              <textarea
                name="description"
                maxLength={500}
                className="ui-field mt-1"
              />
            </label>
            <Failure error={error} />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                className="ui-button"
                onClick={() => setCreating(false)}
              >
                Cancel
              </button>
              <button disabled={busy} data-primary="true" className="ui-button">
                Create channel
              </button>
            </div>
          </form>
        </NavigationDialog>
      )}
    </main>
  );
}
