import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckSquare,
  ChevronLeft,
  FileText,
  Loader2,
  Plus,
  Search,
  Square,
  Trash2,
  XCircle,
} from 'lucide-react';
import type { Conversation, DocumentItem, Workspace } from '../../types/api';
import { countActiveSelectedSources, countUsableSources, groupConversationsByDay } from '../../utils/ragLogic';

interface ConversationSidebarProps {
  workspace: Workspace;
  conversations: Conversation[];
  activeConversationId: string | null;
  onSelectConversation: (id: string) => void;
  onNewConversation: () => void;
  onDeleteConversation: (id: string) => void;
  documents: DocumentItem[];
  activeDocumentId: string | null;
  onSelectDocumentToView: (docId: string) => void;
  onToggleSource: (docId: string, selected: boolean) => void;
  onBulkToggleSources: (selected: boolean) => void;
  onOpenUpload: () => void;
  onCollapse?: () => void;
  className?: string;
}

export function ConversationSidebar({
  workspace,
  conversations,
  activeConversationId,
  onSelectConversation,
  onNewConversation,
  onDeleteConversation,
  documents,
  activeDocumentId,
  onSelectDocumentToView,
  onToggleSource,
  onBulkToggleSources,
  onOpenUpload,
  onCollapse,
  className = '',
}: ConversationSidebarProps) {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => c.title.toLowerCase().includes(q));
  }, [conversations, searchQuery]);

  const grouped = useMemo(
    () => groupConversationsByDay(filteredConversations),
    [filteredConversations]
  );

  const activeCount = countActiveSelectedSources(documents);
  const usableCount = countUsableSources(documents);
  const allSelected = usableCount > 0 && activeCount === usableCount;

  return (
    <aside
      aria-label="Workspace conversations and sources"
      className={`w-[256px] shrink-0 flex flex-col border-r border-[var(--border-subtle)] select-none h-full overflow-hidden ${className}`}
      style={{ backgroundColor: 'var(--bg-sidebar)' }}
    >
      {/* Brand Header */}
      <div className="h-[56px] px-4 flex items-center justify-between border-b border-[var(--border-subtle)] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[13px] font-bold tracking-[0.06em] text-[var(--text-primary)] whitespace-nowrap">
            CAMPUSDOCS
          </span>
          <span className="font-mono-code text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent-primary)]">
            {workspace.subject_code}
          </span>
        </div>
        {onCollapse && (
          <button
            type="button"
            onClick={onCollapse}
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
            className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Search + New Conversation */}
      <div className="p-3 space-y-2.5 shrink-0">
        <div className="relative">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search for conversation"
            aria-label="Search conversations"
            className="w-full h-9 pl-3 pr-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
          <Search
            className="w-3.5 h-3.5 text-[var(--text-muted)] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
        </div>

        <button
          type="button"
          onClick={onNewConversation}
          className="w-full h-9 rounded-full bg-[#111827] dark:bg-[var(--accent-primary)] text-white text-[13px] font-semibold flex items-center justify-center gap-1.5 hover:opacity-92 transition-opacity shadow-xs"
        >
          <Plus className="w-4 h-4" />
          New Conversation
        </button>
      </div>

      {/* Conversation History List */}
      <div className="flex-1 overflow-y-auto px-2.5 pb-2 space-y-4 min-h-0">
        {grouped.length === 0 ? (
          <p className="text-[12px] text-[var(--text-muted)] px-2 py-4 text-center">
            No matching conversations.
          </p>
        ) : (
          grouped.map(({ group, items }) => (
            <div key={group}>
              <div className="px-2 mb-1.5 text-[11px] font-semibold tracking-[0.04em] text-[var(--text-muted)]">
                {group}
              </div>
              <ul className="space-y-0.5">
                {items.map((conv) => {
                  const isActive = conv.id === activeConversationId;
                  return (
                    <li key={conv.id} className="group relative flex items-center">
                      <button
                        type="button"
                        onClick={() => onSelectConversation(conv.id)}
                        className={`w-full text-left px-2.5 py-2 pr-8 rounded-lg text-[13px] truncate transition-colors ${
                          isActive
                            ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold shadow-2xs border border-[var(--border-subtle)]'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)] font-medium'
                        }`}
                      >
                        {conv.title}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteConversation(conv.id);
                        }}
                        aria-label={`Delete conversation ${conv.title}`}
                        title="Delete conversation"
                        className="opacity-0 group-hover:opacity-100 focus:opacity-100 absolute right-1.5 p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--status-error)] hover:bg-[var(--bg-surface-muted)] transition-all"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))
        )}
      </div>

      {/* Active Workspace Sources Scoping Panel (NotebookLM [REA-1]) */}
      <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 flex flex-col max-h-[42%] shrink-0">
        <div className="px-3 py-2.5 flex items-center justify-between border-b border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={() => onBulkToggleSources(!allSelected)}
            disabled={usableCount === 0}
            className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--text-primary)] hover:text-[var(--accent-primary)] disabled:opacity-50 transition-colors"
            aria-label={allSelected ? 'Deselect all workspace sources' : 'Select all workspace sources'}
          >
            {allSelected ? (
              <CheckSquare className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
            ) : (
              <Square className="w-3.5 h-3.5 text-[var(--text-muted)]" />
            )}
            <span>Active Sources</span>
            <span className="font-mono-code text-[11px] text-[var(--text-muted)]">
              ({activeCount}/{usableCount})
            </span>
          </button>
          <button
            type="button"
            onClick={onOpenUpload}
            aria-label="Add PDF source"
            title="Upload PDF to this workspace"
            className="text-[11px] font-semibold text-[var(--accent-primary)] hover:underline"
          >
            + Add
          </button>
        </div>

        <div className="overflow-y-auto px-2 py-1.5 space-y-1">
          {documents.length === 0 ? (
            <p className="text-[12px] text-[var(--text-muted)] px-2 py-2 text-center">
              No PDFs uploaded yet.
            </p>
          ) : (
            documents.map((doc) => {
              const isUsable = doc.status === 'ready' || doc.status === 'low_quality_warning';
              const isInFlight =
                doc.status === 'pending' ||
                doc.status === 'extracting' ||
                doc.status === 'indexing';
              const isViewing = doc.id === activeDocumentId;

              return (
                <div
                  key={doc.id}
                  className={`flex items-center gap-2 px-2 py-1.5 rounded-lg text-[12px] transition-colors ${
                    isViewing
                      ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                      : 'hover:bg-[var(--bg-surface-muted)] text-[var(--text-secondary)]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={doc.is_selected && isUsable}
                    disabled={!isUsable}
                    onChange={(e) => onToggleSource(doc.id, e.target.checked)}
                    aria-label={`Include ${doc.original_filename} in chat retrieval`}
                    className="w-3.5 h-3.5 accent-[var(--accent-primary)] rounded shrink-0 disabled:opacity-40"
                  />
                  <button
                    type="button"
                    onClick={() => isUsable && onSelectDocumentToView(doc.id)}
                    disabled={!isUsable}
                    title={
                      doc.error_message
                        ? `${doc.original_filename} — ${doc.error_message}`
                        : `Open ${doc.original_filename} in PDF viewer`
                    }
                    className="flex-1 min-w-0 flex items-center justify-between gap-1.5 text-left disabled:cursor-not-allowed"
                  >
                    <span
                      className={`truncate ${
                        isViewing ? 'font-semibold text-[var(--accent-primary)]' : 'font-medium'
                      } ${!isUsable ? 'opacity-65' : ''}`}
                    >
                      {doc.original_filename}
                    </span>

                    {isInFlight ? (
                      <Loader2
                        className="w-3.5 h-3.5 animate-spin shrink-0"
                        style={{ color: 'var(--status-info)' }}
                        aria-label="Indexing"
                      />
                    ) : doc.status === 'failed' ? (
                      <XCircle
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: 'var(--status-error)' }}
                        aria-label={doc.error_code ?? 'Failed'}
                      />
                    ) : doc.status === 'low_quality_warning' ? (
                      <AlertTriangle
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: 'var(--status-warning)' }}
                        aria-label="Low quality warning"
                      />
                    ) : (
                      <FileText className="w-3 h-3 shrink-0 opacity-50" aria-hidden="true" />
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </aside>
  );
}
