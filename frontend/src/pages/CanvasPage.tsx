import { useEffect, useRef, useState } from 'react';
import {
  Download,
  Link2,
  Minus,
  Plus,
  Redo2,
  Save,
  StickyNote,
  Trash2,
  Undo2,
} from 'lucide-react';
import { apiClient } from '../api/client';
import type { CanvasDoc, JsonObject } from '../api/expansionTypes';
import type { Workspace } from '../types/api';
import { saveBlob } from '../utils/pageLocation';
import { Failure, PageHeading, message } from '../components/community/Status';

type Node = JsonObject & {
  id: string;
  x: number;
  y: number;
  text: string;
  type: string;
};
type Edge = JsonObject & { id: string; from: string; to: string };
type Board = { nodes: Node[]; edges: Edge[] };
export function readBoard(
  doc: Pick<CanvasDoc, 'nodes_json' | 'edges_json'>,
): Board {
  const nodes = doc.nodes_json.map((node, index) => ({
    ...node,
    id: typeof node.id === 'string' ? node.id : 'node-' + index,
    x: Number.isFinite(node.x) ? Number(node.x) : 40 + index * 30,
    y: Number.isFinite(node.y) ? Number(node.y) : 40 + index * 30,
    text: String(node.text ?? ''),
    type: String(node.type ?? 'note'),
  }));
  const ids = new Set(nodes.map((node) => node.id));
  const edges = doc.edges_json
    .filter((edge) => ids.has(String(edge.from)) && ids.has(String(edge.to)))
    .map((edge, index) => ({
      ...edge,
      id: String(edge.id ?? 'edge-' + index),
      from: String(edge.from),
      to: String(edge.to),
    }));
  return { nodes, edges };
}

export function CanvasPage({ workspace }: { workspace: Workspace }) {
  const [docs, setDocs] = useState<CanvasDoc[]>([]);
  const [doc, setDoc] = useState<CanvasDoc>();
  const [board, setBoard] = useState<Board>({ nodes: [], edges: [] });
  const [title, setTitle] = useState('');
  const [selected, setSelected] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [past, setPast] = useState<Board[]>([]);
  const [future, setFuture] = useState<Board[]>([]);
  const drag = useRef<{
    id: string;
    x: number;
    y: number;
    startX: number;
    startY: number;
  } | null>(null);
  const locked = workspace.is_locked || busy;
  const node = board.nodes.find((n) => n.id === selected);
  function load(row: CanvasDoc) {
    setDoc(row);
    setBoard(readBoard(row));
    setTitle(row.title);
    setSelected('');
    setDirty(false);
    setPast([]);
    setFuture([]);
    setConflict(false);
    const viewport = row.viewport_json;
    setPan({ x: Number(viewport.x) || 0, y: Number(viewport.y) || 0 });
    setZoom(Math.max(0.25, Math.min(2, Number(viewport.zoom) || 1)));
  }
  useEffect(() => {
    let active = true;
    setLoading(true);
    setDoc(undefined);
    setBoard({ nodes: [], edges: [] });
    apiClient
      .listCanvases(workspace.id)
      .then((rows) => {
        if (active) {
          setDocs(rows);
          if (rows[0]) load(rows[0]);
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
  function change(next: Board) {
    setPast((previous) => [...previous.slice(-39), board]);
    setFuture([]);
    setBoard(next);
    setDirty(true);
  }
  function remove() {
    if (!node) return;
    change({
      nodes: board.nodes.filter((n) => n.id !== node.id),
      edges: board.edges.filter(
        (edge) => edge.from !== node.id && edge.to !== node.id,
      ),
    });
    setSelected('');
  }
  async function save() {
    if (!doc || locked) return;
    setBusy(true);
    try {
      const updated = await apiClient.updateCanvas(workspace.id, doc.id, {
        version: doc.version,
        title: title.trim() || 'Canvas',
        nodes_json: board.nodes,
        edges_json: board.edges,
        viewport_json: { ...pan, zoom },
      });
      setDoc(updated);
      setDocs((previous) =>
        previous.map((row) => (row.id === updated.id ? updated : row)),
      );
      setDirty(false);
      setConflict(false);
      setError('');
    } catch (cause) {
      setError(message(cause));
      if ((cause as { status?: number }).status === 409) setConflict(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="ui-page flex flex-col gap-4">
      <PageHeading
        title="Canvas"
        description="Arrange ideas, connect concepts and keep the full picture in view."
      >
        <button
          className="ui-button"
          disabled={busy || locked || dirty}
          onClick={() => {
            setBusy(true);
            void apiClient
              .createCanvas(workspace.id, { title: workspace.name + (docs.length ? ' · ' + (docs.length + 1) : '') })
              .then((row) => {
                setDocs((previous) => [row, ...previous]);
                load(row);
              })
              .catch((cause) => setError(message(cause)))
              .finally(() => setBusy(false));
          }}
        >
          <Plus size={16} />
          New canvas
        </button>
      </PageHeading>
      <Failure
        error={error}
        retry={!conflict && !dirty ? () => setRefresh((n) => n + 1) : undefined}
      />
      {conflict && (
        <div className="ui-card text-sm">
          <p>
            Your local changes are still here. Export them before loading the
            latest saved version.
          </p>
          <button
            className="ui-button mt-2"
            onClick={() => {
              setRefresh((n) => n + 1);
              setConflict(false);
            }}
          >
            Discard local changes and reload
          </button>
        </div>
      )}
      {loading ? (
        <p role="status" className="ui-empty">
          Loading canvas…
        </p>
      ) : !doc ? (
        <div className="ui-card ui-empty">
          <StickyNote className="mx-auto mb-3" />
          <p>Create a canvas to start arranging your notes.</p>
        </div>
      ) : (
        <>
          <div className="ui-toolbar !my-0">
            <select
              aria-label="Choose canvas"
              className="ui-field max-w-52"
              disabled={dirty || busy}
              value={doc.id}
              onChange={(e) => {
                const row = docs.find((item) => item.id === e.target.value);
                if (row) load(row);
              }}
            >
              {docs.map((row) => (
                <option value={row.id} key={row.id}>
                  {row.title}
                </option>
              ))}
            </select>
            <input
              aria-label="Canvas title"
              className="ui-field max-w-64"
              disabled={locked}
              maxLength={255}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setDirty(true);
              }}
            />
            <button
              className="ui-button"
              disabled={!past.length || locked}
              aria-label="Undo canvas edit"
              onClick={() => {
                const previous = past.at(-1)!;
                setFuture((rows) => [board, ...rows]);
                setBoard(previous);
                setPast((rows) => rows.slice(0, -1));
                setDirty(true);
              }}
            >
              <Undo2 size={16} />
            </button>
            <button
              className="ui-button"
              disabled={!future.length || locked}
              aria-label="Redo canvas edit"
              onClick={() => {
                setPast((rows) => [...rows, board]);
                setBoard(future[0]);
                setFuture((rows) => rows.slice(1));
                setDirty(true);
              }}
            >
              <Redo2 size={16} />
            </button>
            <button
              className="ui-button"
              onClick={() =>
                saveBlob(
                  new Blob(
                    [
                      JSON.stringify(
                        {
                          title,
                          nodes_json: board.nodes,
                          edges_json: board.edges,
                          viewport_json: { ...pan, zoom },
                        },
                        null,
                        2,
                      ),
                    ],
                    { type: 'application/json' },
                  ),
                  'canvas.json',
                )
              }
            >
              <Download size={16} />
              Export JSON
            </button>
            <button
              className="ui-button"
              data-primary="true"
              disabled={busy || !dirty || locked || conflict}
              onClick={() => void save()}
            >
              <Save size={16} />
              {busy ? 'Saving…' : 'Save'}
            </button>
            <span
              role="status"
              className="text-xs text-[var(--text-secondary)]"
            >
              {locked
                ? 'Page locked'
                : dirty
                  ? 'Unsaved changes'
                  : 'Saved · version ' + doc.version}
            </span>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_230px] gap-4 flex-auto min-h-fit">
            <section
              aria-label="Canvas board"
              className="ui-card !p-0 relative overflow-hidden min-h-[440px] touch-none bg-[var(--bg-well)]"
              onPointerDown={(e) => {
                if (busy || e.target !== e.currentTarget) return;
                drag.current = {
                  id: '',
                  x: e.clientX,
                  y: e.clientY,
                  startX: pan.x,
                  startY: pan.y,
                };
                e.currentTarget.setPointerCapture(e.pointerId);
                setSelected('');
              }}
              onPointerMove={(e) => {
                const start = drag.current;
                if (!start) return;
                const dx = e.clientX - start.x,
                  dy = e.clientY - start.y;
                if (!start.id) {
                  setPan({ x: start.startX + dx, y: start.startY + dy });
                  setDirty(true);
                } else {
                  setBoard((previous) => ({
                    ...previous,
                    nodes: previous.nodes.map((n) =>
                      n.id === start.id
                        ? {
                            ...n,
                            x: start.startX + dx / zoom,
                            y: start.startY + dy / zoom,
                          }
                        : n,
                    ),
                  }));
                  setDirty(true);
                }
              }}
              onPointerUp={() => {
                drag.current = null;
              }}
              onPointerCancel={() => {
                drag.current = null;
              }}
            >
              <div
                className="absolute left-0 top-0 origin-top-left pointer-events-none"
                style={{
                  transform:
                    'translate(' +
                    pan.x +
                    'px,' +
                    pan.y +
                    'px) scale(' +
                    zoom +
                    ')',
                }}
              >
                <svg
                  width="1"
                  height="1"
                  className="absolute overflow-visible pointer-events-none"
                  aria-hidden="true"
                >
                  {board.edges.map((edge) => {
                    const from = board.nodes.find((n) => n.id === edge.from),
                      to = board.nodes.find((n) => n.id === edge.to);
                    return from && to ? (
                      <line
                        key={edge.id}
                        x1={from.x + 90}
                        y1={from.y + 50}
                        x2={to.x + 90}
                        y2={to.y + 50}
                        stroke="var(--accent-sky)"
                        strokeWidth={2}
                      />
                    ) : null;
                  })}
                </svg>
                {board.nodes.map((item) => (
                  <div
                    key={item.id}
                    role="button"
                    tabIndex={0}
                    aria-label={'Select note ' + (item.text || 'Untitled')}
                    aria-pressed={selected === item.id}
                    className={
                      'absolute pointer-events-auto w-48 min-h-28 rounded-xl border-2 p-4 text-sm whitespace-pre-wrap break-words select-none bg-[var(--bg-island)] ' +
                      (selected === item.id
                        ? 'border-[var(--accent-sky)]'
                        : 'border-[var(--border-subtle)]')
                    }
                    style={{ left: item.x, top: item.y }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setSelected(item.id);
                      if (locked) return;
                      setPast((previous) => [...previous.slice(-39), board]);
                      setFuture([]);
                      drag.current = {
                        id: item.id,
                        x: e.clientX,
                        y: e.clientY,
                        startX: item.x,
                        startY: item.y,
                      };
                      e.currentTarget.parentElement?.parentElement?.setPointerCapture(
                        e.pointerId,
                      );
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelected(item.id);
                      }
                      if (
                        !locked &&
                        [
                          'ArrowUp',
                          'ArrowDown',
                          'ArrowLeft',
                          'ArrowRight',
                        ].includes(e.key)
                      ) {
                        e.preventDefault();
                        change({
                          ...board,
                          nodes: board.nodes.map((n) =>
                            n.id === item.id
                              ? {
                                  ...n,
                                  x:
                                    n.x +
                                    (e.key === 'ArrowLeft'
                                      ? -10
                                      : e.key === 'ArrowRight'
                                        ? 10
                                        : 0),
                                  y:
                                    n.y +
                                    (e.key === 'ArrowUp'
                                      ? -10
                                      : e.key === 'ArrowDown'
                                        ? 10
                                        : 0),
                                }
                              : n,
                          ),
                        });
                      }
                    }}
                  >
                    <span className="block text-xs text-[var(--text-secondary)] mb-2">
                      {item.type === 'shape' ? 'Concept' : 'Note'}
                    </span>
                    {item.text || 'Untitled'}
                  </div>
                ))}
              </div>
              {!board.nodes.length && (
                <p className="absolute inset-x-0 top-1/2 text-center pointer-events-none text-sm text-[var(--text-secondary)]">
                  Add your first note from the tools.
                </p>
              )}
              <div className="absolute bottom-3 left-3 flex gap-1 bg-[var(--bg-island)] rounded-xl p-1">
                <button
                  className="ui-button"
                  aria-label="Zoom out canvas"
                  onClick={() => {
                    setZoom((value) => Math.max(0.25, value - 0.1));
                    setDirty(true);
                  }}
                >
                  <Minus size={15} />
                </button>
                <button
                  className="ui-button"
                  onClick={() => {
                    setZoom(1);
                    setPan({ x: 0, y: 0 });
                    setDirty(true);
                  }}
                >
                  {Math.round(zoom * 100)}%
                </button>
                <button
                  className="ui-button"
                  aria-label="Zoom in canvas"
                  onClick={() => {
                    setZoom((value) => Math.min(2, value + 0.1));
                    setDirty(true);
                  }}
                >
                  <Plus size={15} />
                </button>
              </div>
            </section>
            <aside className="ui-card flex flex-col gap-3">
              <h2 className="font-semibold">Tools</h2>
              <button
                className="ui-button"
                disabled={locked}
                onClick={() => {
                  const id = crypto.randomUUID();
                  change({
                    ...board,
                    nodes: [
                      ...board.nodes,
                      {
                        id,
                        x: (36 + (board.nodes.length % 6) * 22 - pan.x) / zoom,
                        y: (36 + (board.nodes.length % 6) * 22 - pan.y) / zoom,
                        text: 'New idea',
                        type: 'note',
                      },
                    ],
                  });
                  setSelected(id);
                }}
              >
                <Plus size={16} />
                Add note
              </button>
              <p className="text-xs text-[var(--text-secondary)]">
                Drag notes to arrange them. Drag empty space to pan. Arrow keys
                move a focused note.
              </p>
              {node && (
                <>
                  <label className="text-sm">
                    Note text
                    <textarea
                      className="ui-field mt-1"
                      rows={5}
                      value={node.text}
                      disabled={locked}
                      onChange={(e) =>
                        change({
                          ...board,
                          nodes: board.nodes.map((n) =>
                            n.id === node.id
                              ? { ...n, text: e.target.value }
                              : n,
                          ),
                        })
                      }
                    />
                  </label>
                  <label className="text-sm">
                    Connect to
                    <select
                      className="ui-field mt-1"
                      disabled={locked}
                      value=""
                      onChange={(e) => {
                        if (!e.target.value) return;
                        change({
                          ...board,
                          edges: [
                            ...board.edges,
                            {
                              id: crypto.randomUUID(),
                              from: node.id,
                              to: e.target.value,
                            },
                          ],
                        });
                      }}
                    >
                      <option value="">Choose a note</option>
                      {board.nodes
                        .filter(
                          (n) =>
                            n.id !== node.id &&
                            !board.edges.some(
                              (edge) =>
                                edge.from === node.id && edge.to === n.id,
                            ),
                        )
                        .map((n) => (
                          <option key={n.id} value={n.id}>
                            {n.text.slice(0, 30)}
                          </option>
                        ))}
                    </select>
                  </label>
                  {board.edges
                    .filter(
                      (edge) => edge.from === node.id || edge.to === node.id,
                    )
                    .map((edge) => (
                      <button
                        key={edge.id}
                        disabled={locked}
                        className="ui-button text-xs"
                        onClick={() =>
                          change({
                            ...board,
                            edges: board.edges.filter(
                              (row) => row.id !== edge.id,
                            ),
                          })
                        }
                      >
                        <Link2 size={14} />
                        Remove connection
                      </button>
                    ))}
                  <button
                    className="ui-button"
                    disabled={locked}
                    onClick={remove}
                  >
                    <Trash2 size={16} />
                    Delete note
                  </button>
                </>
              )}
            </aside>
          </div>
        </>
      )}
    </main>
  );
}
