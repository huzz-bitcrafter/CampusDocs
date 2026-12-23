import { useMemo, useState } from 'react';
import {
  Check,
  Ellipsis,
  FileText,
  FolderOpen,
  Globe,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Video,
} from 'lucide-react';
import { sourceFormat } from '../../utils/ragLogic';
import type { DocumentItem, Workspace } from '../../types/api';
import { SourceActions } from '../sources/SourceActions';
import { rangeLabel } from '../sources/sourceRange';

interface NotebookSourcesPanelProps {
  workspace: Workspace;
  documents: DocumentItem[];
  activeDocumentId: string | null;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onToggleSource: (docId: string, selected: boolean) => void;
  onBulkToggleSources: (selected: boolean) => void;
  onOpenDocumentInPdf: (docId: string) => void;
  onOpenUpload: () => void;
  onOpenDocumentsManager: () => void;
  onRefresh?: () => Promise<void>;
  onDeleteSource?: (doc: DocumentItem) => Promise<void>;
  className?: string;
}

export function NotebookSourcesPanel({
  workspace,
  documents,
  activeDocumentId,
  collapsed,
  onToggleCollapse,
  onToggleSource,
  onBulkToggleSources,
  onOpenDocumentInPdf,
  onOpenUpload,
  onOpenDocumentsManager,
  onRefresh,
  onDeleteSource,
  className = '',
}: NotebookSourcesPanelProps) {
  const [filterText, setFilterText] = useState('');
  const [menu, setMenu] = useState<{ id: string; anchor: DOMRect } | null>(null);
  const menuDoc = menu && documents.find(doc => doc.id === menu.id && doc.workspace_id === workspace.id);

  const usableDocs = documents.filter(
    (d) => d.status === 'ready' || d.status === 'low_quality_warning'
  );
  const selectedUsableCount = usableDocs.filter((d) => d.is_selected).length;
  const allSelected = usableDocs.length > 0 && selectedUsableCount === usableDocs.length;

  const filteredDocs = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return documents;
    return documents.filter(d => [d.original_filename, d.display_name, d.source_url]
      .some(value => value?.toLowerCase().includes(q)));
  }, [documents, filterText]);

  if (collapsed) {
    return (
      <aside
        aria-label="Sources panel (collapsed)"
        className={`w-[54px] shrink-0 h-full rounded-[20px] bg-[var(--bg-island)] border border-[var(--border-hairline)] flex flex-col items-center py-3.5 gap-3 transition-all ${className}`}
      >
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Expand Sources panel"
          title="Expand Sources"
          className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-tile)] transition-colors"
        >
          <PanelLeftOpen className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onOpenUpload}
          disabled={workspace.is_locked}
          aria-label="Add sources"
          title="Add sources"
          className="w-8 h-8 rounded-full bg-[var(--bg-tile)] hover:bg-[var(--bg-tile-hover)] flex items-center justify-center text-[var(--text-primary)] transition-colors"
        >
          <Plus className="w-4 h-4" />
        </button>

        <div className="w-6 h-px bg-[var(--border-hairline)]" />

        <div className="flex-1 flex flex-col items-center gap-2 overflow-y-auto py-1 no-scrollbar">
          {documents.map((doc) => (
            <button
              key={doc.id}
              type="button"
              onClick={() => onOpenDocumentInPdf(doc.id)}
              title={`${doc.display_name || doc.original_filename} (${rangeLabel(doc)})`}
              className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                doc.id === activeDocumentId
                  ? 'bg-[var(--bg-tile)] text-[#E0524B] dark:text-[#F28B82]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-tile)]'
              }`}
            >
              {doc.source_type === 'youtube' ? <Video size={16} />
                : doc.source_type === 'web' ? <Globe size={16} /> : <FileText size={16} />}
            </button>
          ))}
        </div>
      </aside>
    );
  }

  return (
    <aside
      aria-label="Sources panel"
      className={`w-full lg:w-[280px] shrink-0 h-full rounded-[20px] bg-[var(--bg-island)] border border-[var(--border-hairline)] flex flex-col overflow-hidden transition-colors ${className}`}
    >
      {/* Clean Island Header */}
      <div className="px-4 py-3 flex items-center justify-between border-b border-[var(--border-hairline)] shrink-0">
        <h2 className="text-[14.5px] font-medium tracking-[-0.01em] text-[var(--text-primary)]">
          Sources
        </h2>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Collapse Sources panel"
          title="Collapse Sources"
          className="hidden lg:inline-flex p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-tile)] transition-colors"
        >
          <PanelLeftClose className="w-4 h-4" />
        </button>
      </div>

      {/* Top Action Pill Row (+ Add sources & Manage) */}
      <div className="px-3.5 pt-3.5 pb-2.5 grid grid-cols-2 gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenUpload}
          disabled={workspace.is_locked}
          className="bg-[var(--bg-tile)] hover:bg-[var(--bg-tile-hover)] text-[var(--text-primary)] rounded-full py-2 px-3 text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5 shrink-0" />
          <span>Add sources</span>
        </button>
        <button
          type="button"
          onClick={onOpenDocumentsManager}
          className="bg-[var(--bg-tile)] hover:bg-[var(--bg-tile-hover)] text-[var(--text-primary)] rounded-full py-2 px-3 text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
        >
          <FolderOpen className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
          <span>Manage</span>
        </button>
      </div>

      {/* Compact Filter Input + Select All Row */}
      <div className="px-3.5 pb-2 space-y-2.5 shrink-0">
        <div className="relative flex items-center">
          <Search
            className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter workspace sources..."
            aria-label="Filter workspace sources"
            className="w-full h-9 rounded-xl bg-[var(--bg-tile)] pl-8 pr-3 text-[12.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-1 focus:ring-[var(--border-strong)]"
          />
        </div>

        <div className="flex items-center justify-between px-1 pt-0.5">
          <label
            htmlFor="notebook-select-all-sources"
            className="text-[12.5px] text-[var(--text-secondary)] cursor-pointer select-none"
          >
            Select all
          </label>
          <button
            id="notebook-select-all-sources"
            type="button"
            role="checkbox"
            aria-checked={allSelected}
            aria-label="Select all sources"
            disabled={workspace.is_locked || !usableDocs.length}
            onClick={() => onBulkToggleSources(!allSelected)}
            className={`w-[16px] h-[16px] rounded-[4px] flex items-center justify-center border transition-colors ${
              allSelected
                ? 'border-[var(--text-primary)] bg-[var(--bg-tile)] text-[var(--text-primary)]'
                : 'border-[var(--border-strong)] bg-transparent text-transparent hover:border-[var(--text-secondary)]'
            }`}
          >
            <Check className="w-3 h-3 stroke-[2.75]" />
          </button>
        </div>
      </div>

      {/* Source list */}
      <div className="flex-1 overflow-y-auto px-2.5 py-1 space-y-0.5">
        {filteredDocs.length === 0 ? (
          <div className="px-4 py-10 text-center">
            <p className="text-[13px] font-medium text-[var(--text-secondary)]">
              {documents.length === 0 ? 'No sources in this workspace yet' : 'No matching sources'}
            </p>
            <p className="text-[12px] text-[var(--text-muted)] mt-1 leading-relaxed">
              {documents.length === 0
                ? 'Upload a file, paste a link or add a note.'
                : 'Try clearing your filter term.'}
            </p>
          </div>
        ) : (
          filteredDocs.map((doc) => {
            const isIndexing =
              doc.status === 'pending' || doc.status === 'extracting' || doc.status === 'indexing';
            const isFailed = doc.status === 'failed';
            const isWarning = doc.status === 'low_quality_warning';
            const isUsable = doc.status === 'ready' || isWarning;
            const canOpen = isUsable || doc.source_type === 'youtube';
            const title = doc.display_name || doc.original_filename;

            return (
              <div
                key={doc.id}
                className={`flex items-center gap-1.5 py-2 px-2.5 rounded-lg hover:bg-[var(--bg-tile)]/70 transition-colors ${doc.id === activeDocumentId ? 'bg-[var(--bg-tile)]' : ''}`}
              >
                {/* Source format */}
                <button
                  type="button"
                  onClick={() => onOpenDocumentInPdf(doc.id)}
                  disabled={!canOpen}
                  title={
                    canOpen
                      ? `Inspect ${title} in the viewer`
                      : doc.error_message || 'Document indexing'
                  }
                  className="w-12 shrink-0 flex items-center justify-center disabled:cursor-default"
                >
                  {isIndexing ? (
                    <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-sky)]" />
                  ) : (
                    <span
                      className={`inline-flex w-full items-center justify-center h-5 rounded-[4px] font-mono-code text-[10px] font-bold tracking-tight ${
                        isFailed
                          ? 'bg-[var(--bg-island)] text-[var(--status-error)] line-through'
                          : isWarning
                            ? 'bg-[var(--bg-island)] text-[var(--status-warning)]'
                            : 'bg-[var(--accent-soft)] text-[var(--accent-sky)]'
                      }`}
                    >
                      {sourceFormat(doc)}
                    </span>
                  )}
                </button>

                {/* Single-line Filename + Hover/Status Caption */}
                <button
                  type="button"
                  onClick={() => onOpenDocumentInPdf(doc.id)}
                  disabled={!canOpen}
                  title={title}
                  className="flex-1 min-w-0 text-left disabled:cursor-default"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`text-[13px] truncate leading-snug ${
                        isFailed ? 'text-[var(--text-muted)]' : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {title}
                    </span>
                  </div>

                  {isIndexing ? (
                    <p className="text-[11px] text-[var(--accent-sky)] truncate mt-0.5">
                      {doc.status === 'indexing'
                        ? `Indexing${doc.indexing_progress == null ? '' : ' ' + doc.indexing_progress + '%'}…`
                        : doc.status === 'pending' ? 'Queued…' : `Extracting ${sourceFormat(doc)}…`}
                    </p>
                  ) : isFailed ? (
                    <p
                      className="font-mono-code text-[10px] truncate mt-0.5 flex items-center gap-1"
                      style={{ color: 'var(--status-error)' }}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: 'var(--status-error)' }}
                      />
                      {doc.error_code ?? 'EXTRACTION_FAILED'}
                    </p>
                  ) : isWarning ? (
                    <p
                      className="text-[11px] truncate mt-0.5 flex items-center gap-1"
                      style={{ color: 'var(--status-warning)' }}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: 'var(--status-warning)' }}
                      />
                      {rangeLabel(doc)} · Sparse text
                    </p>
                  ) : (
                    <p className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5">
                      {doc.scope_range_json ? 'Range' : 'Ready'} · {rangeLabel(doc)}
                    </p>
                  )}
                </button>

                <button type="button" aria-label={`Source actions for ${title}`} aria-haspopup="dialog"
                  aria-expanded={menuDoc?.id === doc.id}
                  onClick={event => setMenu({ id: doc.id, anchor: event.currentTarget.getBoundingClientRect() })}
                  className="p-1.5 rounded-lg hover:bg-[var(--bg-tile-hover)] text-[var(--text-secondary)]">
                  <Ellipsis size={16} aria-hidden="true" />
                </button>

                {/* Monochrome Rounded-Square Outline Checkbox */}
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={doc.is_selected && isUsable}
                  aria-label={`Include ${title} in RAG answers`}
                  disabled={!isUsable || workspace.is_locked}
                  onClick={() => onToggleSource(doc.id, !doc.is_selected)}
                  className={`w-[16px] h-[16px] rounded-[4px] flex items-center justify-center border shrink-0 transition-colors disabled:opacity-25 disabled:cursor-not-allowed ${
                    doc.is_selected && isUsable
                      ? 'border-[var(--text-secondary)] bg-[var(--bg-tile)] text-[var(--text-primary)]'
                      : 'border-[var(--border-strong)] bg-transparent text-transparent hover:border-[var(--text-secondary)]'
                  }`}
                >
                  <Check className="w-3 h-3 stroke-[2.75]" />
                </button>
              </div>
            );
          })
        )}
      </div>

      {menu && menuDoc && (
        <SourceActions doc={menuDoc} anchor={menu.anchor} locked={workspace.is_locked}
          onRefresh={onRefresh} onDeleteSource={onDeleteSource} onDismiss={() => setMenu(null)} />
      )}

      {/* Subtle Bottom Workspace Capacity Caption */}
      <div className="px-4 py-2.5 border-t border-[var(--border-hairline)] shrink-0 flex items-center justify-between text-[11.5px] text-[var(--text-muted)]">
        <span className="font-mono-code tabular-nums">
          {documents.length} / {workspace.max_docs} workspace sources
        </span>
        <span className="font-mono-code text-[10.5px] text-[var(--text-secondary)]">
          {selectedUsableCount} active
        </span>
      </div>
    </aside>
  );
}
