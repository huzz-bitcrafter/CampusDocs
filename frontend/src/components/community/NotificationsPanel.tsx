import { useEffect, useState } from 'react';
import { Bell, Check, X } from 'lucide-react';
import { apiClient } from '../../api/client';
import type { NotificationItem } from '../../api/expansionTypes';
import { NavigationDialog } from '../layout/NavigationDialog';
import { Failure, message } from './Status';

export function NotificationsPanel({
  onDismiss,
  onNavigate,
}: {
  onDismiss: () => void;
  onNavigate: (path: string) => void;
}) {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [pending, setPending] = useState('');
  useEffect(() => {
    let active = true;
    setLoading(true);
    apiClient
      .listNotifications()
      .then((data) => {
        if (active) {
          setItems(data);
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
  }, [refresh]);
  return (
    <NavigationDialog title="Notifications" onDismiss={onDismiss} drawer>
      <div className="ui-dialog">
        <header className="flex justify-between items-center">
          <h2 className="text-lg font-semibold">Notifications</h2>
          <button
            className="ui-button"
            aria-label="Close notifications"
            onClick={onDismiss}
          >
            <X size={16} />
          </button>
        </header>
        <Failure error={error} retry={() => setRefresh((n) => n + 1)} />
        {loading ? (
          <p role="status">Loading notifications…</p>
        ) : error ? null : !items.length ? (
          <div className="ui-empty">
            <Bell className="mx-auto mb-3" />
            <p>No new notifications</p>
            <p>Return here for page and channel updates.</p>
          </div>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {items.map((item) => (
              <li key={item.id} className="py-4">
                <p className="font-medium flex gap-2 items-start">
                  {!item.is_read && (
                    <span
                      className="size-2 mt-1.5 rounded-full bg-[var(--accent-primary)] shrink-0"
                      aria-label="Unread"
                    />
                  )}
                  {item.title}
                </p>
                <p className="text-sm mt-2 text-[var(--text-secondary)] whitespace-pre-wrap">
                  {item.body}
                </p>
                <p className="text-xs mt-2 text-[var(--text-muted)]">
                  {new Date(item.created_at).toLocaleString()}
                </p>
                <div className="flex flex-wrap gap-2 mt-3">
                  {!item.is_read && (
                    <button
                      className="ui-button"
                      disabled={!!pending}
                      onClick={() => {
                        setPending(item.id);
                        void apiClient
                          .markNotificationRead(item.id)
                          .then((updated) =>
                            setItems((previous) =>
                              previous.map((row) =>
                                row.id === item.id ? updated : row,
                              ),
                            ),
                          )
                          .catch((cause) => setError(message(cause)))
                          .finally(() => setPending(''));
                      }}
                    >
                      <Check size={14} />
                      Mark read
                    </button>
                  )}
                  {item.link?.startsWith('/') &&
                    !item.link.startsWith('//') && (
                      <button
                        className="ui-button"
                        onClick={() => {
                          onDismiss();
                          onNavigate(item.link!);
                        }}
                      >
                        Open
                      </button>
                    )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </NavigationDialog>
  );
}
