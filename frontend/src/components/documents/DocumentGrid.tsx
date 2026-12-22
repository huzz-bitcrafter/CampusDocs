import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Eye,
  Loader2,
  MessageSquare,
  MoreHorizontal,
  Trash2,
  XCircle,
} from 'lucide-react';
import type { DocumentItem } from '../../types/api';
import { formatFileSize, sourceFormat } from '../../utils/ragLogic';

interface DocumentGridProps {
  documents: DocumentItem[];
  onToggleSelect: (docId: string, selected: boolean) => void;
  onOpenInChat: (docId: string) => void;
  onViewDetails: (doc: DocumentItem) => void;
  onCopyId: (doc: DocumentItem) => void;
  onDelete: (doc: DocumentItem) => void;
}

function FileGlyph({ failed, format }: { failed: boolean; format: string }) {
  return (
    <svg width="46" height="54" viewBox="0 0 46 54" fill="none" aria-hidden="true">
      <path
        d="M5 4C5 1.79086 6.79086 0 9 0H30L41 11V50C41 52.2091 39.2091 54 37 54H9C6.79086 54 5 52.2091 5 50V4Z"
        fill={failed ? '#991B1B' : '#DC2626'}
      />
      <path d="M30 0L41 11H34C31.7909 11 30 9.20914 30 7V0Z" fill={failed ? '#7F1D1D' : '#FCA5A5'} />
      <text
        x="23"
        y="36"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="11"
        fontWeight="700"
        fontFamily="JetBrains Mono, monospace"
      >
        {format}
      </text>
    </svg>
  );
}

export function renderStatusBadge(doc: DocumentItem) {
  if (doc.status === 'ready') {
    return (
      <span
        className="font-mono-code inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--status-success) 14%, transparent)',
          color: 'var(--status-success)',
        }}
      >
        <CheckCircle2 className="w-3 h-3" />
        READY
      </span>
    );
  }
  if (doc.status === 'pending' || doc.status === 'extracting' || doc.status === 'indexing') {
    const label =
      doc.status === 'indexing'
        ? `INDEXING ${doc.indexing_progress ?? 65}%`
        : doc.status === 'extracting'
          ? 'EXTRACTING'
          : 'PENDING';
    return (
      <span
        className="font-mono-code inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--status-info) 14%, transparent)',
          color: 'var(--status-info)',
        }}
      >
        <Loader2 className="w-3 h-3 animate-spin" />
        {label}
      </span>
    );
  }
  if (doc.status === 'low_quality_warning') {
    return (
      <span
        className="font-mono-code inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--status-warning) 16%, transparent)',
          color: 'var(--status-warning)',
        }}
      >
        <AlertTriangle className="w-3 h-3" />
        LOW QUALITY
      </span>
    );
  }
  return (
    <span
      className="font-mono-code inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold max-w-full truncate"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--status-error) 14%, transparent)',
        color: 'var(--status-error)',
      }}
      title={doc.error_message ?? doc.error_code ?? 'Failed'}
    >
      <XCircle className="w-3 h-3 shrink-0" />
      <span className="truncate">{doc.error_code ?? 'FAILED'}</span>
    </span>
  );
}

export function DocumentGrid({
  documents,
  onToggleSelect,
  onOpenInChat,
  onViewDetails,
  onCopyId,
  onDelete,
}: DocumentGridProps) {
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
      {documents.map((doc) => {
        const isUsable = doc.status === 'ready' || doc.status === 'low_quality_warning';
        const isMenuOpen = openMenuId === doc.id;

        return (
          <div
            key={doc.id}
            className="relative flex flex-col justify-between rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)] transition-colors"
            style={{ boxShadow: 'var(--shadow-card)' }}
          >
            {/* Card Body */}
            <div className="p-4 flex flex-col">
              {/* Top Row: Source Checkbox + Status Badge */}
              <div className="flex items-center justify-between gap-2 mb-3">
                <input
                  type="checkbox"
                  checked={doc.is_selected && isUsable}
                  disabled={!isUsable}
                  onChange={(e) => onToggleSelect(doc.id, e.target.checked)}
                  aria-label={`Select ${doc.original_filename} as active source`}
                  className="w-4 h-4 accent-[var(--accent-primary)] rounded disabled:opacity-40"
                />
                {renderStatusBadge(doc)}
              </div>

              {/* File format */}
              <button
                type="button"
                onClick={() => (isUsable ? onOpenInChat(doc.id) : onViewDetails(doc))}
                className="mx-auto my-2 hover:scale-[1.03] transition-transform"
                aria-label={`Open ${doc.original_filename}`}
              >
                <FileGlyph format={sourceFormat(doc)} failed={doc.status === 'failed'} />
              </button>

              {/* File Title & Metadata */}
              <div className="mt-3">
                <h3
                  className="text-[13.5px] font-semibold text-[var(--text-primary)] truncate"
                  title={doc.original_filename}
                >
                  {doc.original_filename}
                </h3>
                <p className="text-[12px] text-[var(--text-muted)] mt-0.5 tabular-nums">
                  {formatFileSize(doc.file_size_bytes)} ·{' '}
                  {doc.page_count > 0 ? `${doc.page_count} pages` : '0 pages'}
                </p>
                {doc.error_message && (
                  <p
                    className="text-[11px] mt-1.5 line-clamp-2 leading-4"
                    style={{
                      color:
                        doc.status === 'failed' ? 'var(--status-error)' : 'var(--status-warning)',
                    }}
                  >
                    {doc.error_message}
                  </p>
                )}
              </div>
            </div>

            {/* Bottom Actions Bar (Matches Screenshot 2) */}
            <div className="px-3.5 py-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between">
              <button
                type="button"
                onClick={() => onOpenInChat(doc.id)}
                disabled={!isUsable}
                aria-label={`Open ${doc.original_filename} in Chat`}
                title={isUsable ? 'Open in Split Chat Workspace' : 'Unavailable for chat'}
                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--accent-primary)] hover:bg-[var(--accent-soft)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Chat</span>
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setOpenMenuId(isMenuOpen ? null : doc.id)}
                  aria-label={`More actions for ${doc.original_filename}`}
                  aria-expanded={isMenuOpen}
                  className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] transition-colors"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>

                {isMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 bottom-9 z-30 w-48 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-1.5 text-[12.5px]"
                    style={{ boxShadow: 'var(--shadow-popover)' }}
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOpenMenuId(null);
                        onViewDetails(doc);
                      }}
                      className="w-full px-3 py-2 text-left flex items-center gap-2 text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
                    >
                      <Eye className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                      View Details
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOpenMenuId(null);
                        onCopyId(doc);
                      }}
                      className="w-full px-3 py-2 text-left flex items-center gap-2 text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
                    >
                      <Copy className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                      Copy Document ID
                    </button>
                    <div className="my-1 border-t border-[var(--border-subtle)]" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOpenMenuId(null);
                        onDelete(doc);
                      }}
                      className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-[var(--bg-surface-muted)]"
                      style={{ color: 'var(--status-error)' }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete file & vectors
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
