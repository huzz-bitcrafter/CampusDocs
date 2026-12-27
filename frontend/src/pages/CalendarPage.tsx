import { useEffect, useState, type FormEvent } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { apiClient } from '../api/client';
import type { Workspace } from '../types/api';
import type { CalendarEvent, DueItem } from '../api/expansionTypes';
import { NavigationDialog } from '../components/layout/NavigationDialog';
import {
  Failure,
  PageHeading,
  localDay,
  localInput,
  message,
} from '../components/community/Status';

export function calendarDays(anchor: Date, mode: 'Month' | 'Week' | 'Agenda') {
  const start = new Date(
    anchor.getFullYear(),
    anchor.getMonth(),
    mode === 'Month' ? 1 : anchor.getDate(),
  );
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return Array.from(
    { length: mode === 'Week' ? 7 : 42 },
    (_, i) =>
      new Date(start.getFullYear(), start.getMonth(), start.getDate() + i),
  );
}

export function CalendarPage({
  workspaces,
  onOpenWorkspace,
}: {
  workspaces: Workspace[];
  onOpenWorkspace: (id: string) => void;
}) {
  const [anchor, setAnchor] = useState(new Date());
  const [mode, setMode] = useState<'Month' | 'Week' | 'Agenda'>('Month');
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [due, setDue] = useState<DueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [error, setError] = useState('');
  const [editor, setEditor] = useState<CalendarEvent | 'new'>();
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([apiClient.getCalendarEvents(), apiClient.getCalendarItems()])
      .then(([rows, items]) => {
        if (active) {
          setEvents(rows);
          setDue(items.due_items);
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
  const days = calendarDays(anchor, mode);
  const current = typeof editor === 'object' ? editor : undefined;
  const open = (event: CalendarEvent | 'new') => {
    setFormError('');
    setConfirmDelete(false);
    setEditor(event);
  };
  const dismiss = () => {
    if (!busy) setEditor(undefined);
  };
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const title = String(form.get('title')).trim();
    const starts_at = new Date(String(form.get('start'))).toISOString();
    const ends_at = new Date(String(form.get('end'))).toISOString();
    if (!title || ends_at < starts_at)
      return setFormError('Enter a title and an end time after the start.');
    setBusy(true);
    try {
      const data = {
        title,
        starts_at,
        ends_at,
        description: String(form.get('description')),
        all_day: form.has('all_day'),
      };
      if (current) await apiClient.updateCalendarEvent(current.id, data);
      else
        await apiClient.createCalendarEvent({
          ...data,
          workspace_id: String(form.get('workspace')) || null,
        });
      setEditor(undefined);
      setRefresh((n) => n + 1);
    } catch (cause) {
      setFormError(message(cause));
    } finally {
      setBusy(false);
    }
  }
  async function move(id: string, day: Date) {
    const event = events.find((row) => row.id === id);
    if (!event || busy) return;
    const start = new Date(event.starts_at);
    const end = new Date(event.ends_at);
    const target = new Date(day);
    target.setHours(start.getHours(), start.getMinutes());
    setBusy(true);
    try {
      await apiClient.updateCalendarEvent(id, {
        starts_at: target.toISOString(),
        ends_at: new Date(
          target.getTime() + end.getTime() - start.getTime(),
        ).toISOString(),
      });
      setRefresh((n) => n + 1);
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="ui-page">
      <PageHeading
        title="Calendar"
        description="Make room for focused study and keep deadlines in sight."
      >
        <button
          className="ui-button"
          data-primary="true"
          onClick={() => open('new')}
        >
          <Plus size={16} />
          New event
        </button>
      </PageHeading>
      <div className="ui-toolbar justify-between">
        <div className="flex gap-2 items-center">
          <button
            className="ui-button"
            aria-label="Previous period"
            onClick={() =>
              setAnchor(
                new Date(
                  anchor.getFullYear(),
                  anchor.getMonth() - (mode === 'Week' ? 0 : 1),
                  mode === 'Week' ? anchor.getDate() - 7 : 1,
                ),
              )
            }
          >
            <ChevronLeft size={16} />
          </button>
          <button className="ui-button" onClick={() => setAnchor(new Date())}>
            Today
          </button>
          <button
            className="ui-button"
            aria-label="Next period"
            onClick={() =>
              setAnchor(
                new Date(
                  anchor.getFullYear(),
                  anchor.getMonth() + (mode === 'Week' ? 0 : 1),
                  mode === 'Week' ? anchor.getDate() + 7 : 1,
                ),
              )
            }
          >
            <ChevronRight size={16} />
          </button>
          <h2 className="font-semibold ml-2">
            {anchor.toLocaleDateString(undefined, {
              month: 'long',
              year: 'numeric',
            })}
          </h2>
        </div>
        <div className="flex gap-1" role="group" aria-label="Calendar view">
          {(['Month', 'Week', 'Agenda'] as const).map((value) => (
            <button
              className="ui-button"
              key={value}
              aria-pressed={mode === value}
              onClick={() => setMode(value)}
            >
              {value}
            </button>
          ))}
        </div>
      </div>
      <Failure error={error} retry={() => setRefresh((n) => n + 1)} />
      {loading ? (
        <p role="status" className="ui-empty">
          Loading your calendar…
        </p>
      ) : mode === 'Agenda' ? (
        <section className="ui-card" aria-label="Agenda">
          {!events.length && !due.length && (
            <p className="ui-empty">
              <CalendarDays className="mx-auto mb-3" />
              No events or deadlines yet. Add an event to plan your next study
              session.
            </p>
          )}
          {[
            ...events.map((event) => ({
              at: event.starts_at,
              id: event.id,
              title: event.title,
              open: () => open(event),
              kind: 'Event',
            })),
            ...due.map((item) => ({
              at: item.due_at,
              id: item.id,
              title: item.title,
              open: () => onOpenWorkspace(item.workspace_id),
              kind: 'Deadline',
            })),
          ]
            .sort((a, b) => a.at.localeCompare(b.at))
            .map((item) => (
              <button
                key={item.kind + item.id}
                className="flex w-full text-left gap-4 items-center p-4 border-b border-[var(--border-subtle)]"
                onClick={item.open}
              >
                <span className="text-sm text-[var(--text-secondary)] w-32 shrink-0">
                  {new Date(item.at).toLocaleDateString()}
                </span>
                <span className="flex-1 font-medium">{item.title}</span>
                <span className="text-xs text-[var(--text-secondary)]">
                  {item.kind}
                </span>
              </button>
            ))}
        </section>
      ) : (
        <div className="ui-card !p-0 overflow-x-auto">
          <div
            className="min-w-[620px] grid grid-cols-7"
            role="grid"
            aria-label={mode + ' calendar'}
          >
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => (
              <div
                key={day}
                className="p-3 text-xs font-medium text-[var(--text-secondary)] border-b border-[var(--border-subtle)]"
                role="columnheader"
              >
                {day}
              </div>
            ))}
            {days.map((day) => (
              <div
                key={localDay(day)}
                role="gridcell"
                className={
                  'min-h-32 p-2 border-b border-r border-[var(--border-subtle)] ' +
                  (day.getMonth() !== anchor.getMonth()
                    ? 'bg-[var(--bg-tile)]'
                    : '')
                }
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  void move(e.dataTransfer.getData('text/plain'), day);
                }}
              >
                <span
                  aria-label={day.toLocaleDateString()}
                  className={
                    'inline-flex size-7 items-center justify-center rounded-full text-xs ' +
                    (localDay(day) === localDay(new Date())
                      ? 'bg-[var(--accent-primary)] text-white'
                      : '')
                  }
                >
                  {day.getDate()}
                </span>
                {events
                  .filter((item) => localDay(item.starts_at) === localDay(day))
                  .map((item) => (
                    <button
                      key={item.id}
                      className="block text-left w-full mt-1 rounded-md p-1.5 text-xs bg-[var(--accent-soft)] text-[var(--accent-sky)]"
                      draggable={!busy}
                      onDragStart={(e) =>
                        e.dataTransfer.setData('text/plain', item.id)
                      }
                      onClick={() => open(item)}
                    >
                      {!item.all_day && (
                        <span className="mr-1">
                          {new Date(item.starts_at).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      )}
                      {item.title}
                    </button>
                  ))}
                {due
                  .filter((item) => localDay(item.due_at) === localDay(day))
                  .map((item) => (
                    <button
                      key={item.kind + item.id}
                      className="block w-full text-left mt-1 p-1.5 text-xs rounded-md border border-[var(--border-strong)]"
                      onClick={() => onOpenWorkspace(item.workspace_id)}
                    >
                      {item.title}
                      <span className="block text-[var(--text-secondary)]">
                        Due
                      </span>
                    </button>
                  ))}
              </div>
            ))}
          </div>
        </div>
      )}
      {editor && (
        <NavigationDialog
          title={current ? 'Edit event' : 'New event'}
          onDismiss={dismiss}
        >
          <form
            className="ui-dialog"
            onSubmit={save}
            key={current?.id || 'new'}
          >
            <h2 className="font-semibold text-lg">
              {current ? 'Edit event' : 'New event'}
            </h2>
            <label>
              Title
              <input
                data-initial-focus
                name="title"
                required
                maxLength={255}
                defaultValue={current?.title}
                className="ui-field mt-1"
              />
            </label>
            <label>
              Start
              <input
                type="datetime-local"
                name="start"
                required
                defaultValue={localInput(
                  current?.starts_at || new Date().toISOString(),
                )}
                className="ui-field mt-1"
              />
            </label>
            <label>
              End
              <input
                type="datetime-local"
                name="end"
                required
                defaultValue={localInput(
                  current?.ends_at ||
                    new Date(Date.now() + 3600000).toISOString(),
                )}
                className="ui-field mt-1"
              />
            </label>
            <label className="flex gap-2">
              <input
                type="checkbox"
                name="all_day"
                defaultChecked={current?.all_day}
              />
              All day
            </label>
            {!current && (
              <label>
                Page
                <select name="workspace" className="ui-field mt-1">
                  <option value="">No page</option>
                  {workspaces.map((w) => (
                    <option value={w.id} key={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Description
              <textarea
                name="description"
                maxLength={2000}
                defaultValue={current?.description}
                className="ui-field mt-1"
              />
            </label>
            <Failure error={formError} />
            {confirmDelete && (
              <p role="alert">Delete this event permanently?</p>
            )}
            <div className="flex flex-wrap gap-2 justify-end">
              {current && (
                <button
                  type="button"
                  disabled={busy}
                  className="ui-button mr-auto"
                  onClick={() => {
                    if (!confirmDelete) return setConfirmDelete(true);
                    setBusy(true);
                    void apiClient
                      .deleteCalendarEvent(current.id)
                      .then(() => {
                        setEditor(undefined);
                        setRefresh((n) => n + 1);
                      })
                      .catch((cause) => setFormError(message(cause)))
                      .finally(() => setBusy(false));
                  }}
                >
                  {confirmDelete ? 'Confirm delete' : 'Delete'}
                </button>
              )}
              <button
                type="button"
                className="ui-button"
                disabled={busy}
                onClick={dismiss}
              >
                Cancel
              </button>
              <button className="ui-button" data-primary="true" disabled={busy}>
                {busy ? 'Saving…' : 'Save event'}
              </button>
            </div>
          </form>
        </NavigationDialog>
      )}
    </main>
  );
}
