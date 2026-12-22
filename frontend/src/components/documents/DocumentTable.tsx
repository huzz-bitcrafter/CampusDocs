import { useState } from 'react';
import { Copy, Eye, MessageSquare, MoreHorizontal, Trash2 } from 'lucide-react';
import type { DocumentItem } from '../../types/api';
import { formatFileSize, sourceFormat } from '../../utils/ragLogic';
import { renderStatusBadge } from './DocumentGrid';

interface DocumentTableProps {
  documents: DocumentItem[];
  allSelected: boolean;
  onToggleAll: (selected: boolean) => void;
  onToggleSelect: (docId: string, selected: boolean) => void;
  onOpenInChat: (docId: string) => void;
  onViewDetails: (doc: DocumentItem) => void;
  onCopyId: (doc: DocumentItem) => void;
  onDelete: (doc: DocumentItem) => void;
}

function formatUploadedDate(iso: string): { day: string; time: string } {
  const date = new Date(iso);
  const diffDays = Math.floor((Date.now() - date.getTime()) / 86_400_000);
  const day =
    diffDays <= 0
      ? 'Today'
      : diffDays === 1
        ? 'Yesterday'
        : diffDays < 7
          ? `${diffDays} days ago`
          : date.toLocaleDateString();
  const time = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return { day, time };
}

export function DocumentTable({
  documents,
  allSelected,
  onToggleAll,
  onToggleSelect,
  onOpenInChat,
  onViewDetails,
  onCopyId,
  onDelete,
}: DocumentTableProps) {
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] overflow-visible">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr
              className="border-b border-[var(--border-subtle)] text-[12px] font-semibold text-[var(--text-secondary)]"
              style={{ backgroundColor: 'var(--bg-surface-muted)' }}
            >
              <th className="w-11 pl-4 py-3">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={(e) => onToggleAll(e.target.checked)}
                  aria-label="Select all usable sources in table"
                  className="w-4 h-4 accent-[var(--accent-primary)] rounded"
                />
              </th>
              <th className="py-3 pr-4">File Name</th>
              <th className="py-3 px-4 whitespace-nowrap">Status</th>
              <th className="py-3 px-4 whitespace-nowrap">Size & Pages</th>
              <th className="py-3 px-4 whitespace-nowrap">Date Uploaded</th>
              <th className="py-3 pr-4 text-right whitespace-nowrap">Actions</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[var(--border-subtle)] text-[13px]">
            {documents.map((doc) => {
              const isUsable = doc.status === 'ready' || doc.status === 'low_quality_warning';
              const uploaded = formatUploadedDate(doc.created_at);
              const isMenuOpen = openMenuId === doc.id;

              return (
                <tr
                  key={doc.id}
                  className="hover:bg-[var(--bg-surface-muted)]/60 transition-colors"
                >
                  <td className="pl-4 py-3.5 align-middle">
                    <input
                      type="checkbox"
                      checked={doc.is_selected && isUsable}
                      disabled={!isUsable}
                      onChange={(e) => onToggleSelect(doc.id, e.target.checked)}
                      aria-label={`Select ${doc.original_filename} as active source`}
                      className="w-4 h-4 accent-[var(--accent-primary)] rounded disabled:opacity-40"
                    />
                  </td>

                  <td className="py-3.5 pr-4 align-middle">
                    <div className="flex items-center gap-3 min-w-[200px]">
                      <div
                        className="w-9 h-10 rounded-md flex items-center justify-center shrink-0 text-white font-mono-code text-[10px] font-bold"
                        style={{
                          backgroundColor: doc.status === 'failed' ? '#991B1B' : '#DC2626',
                        }}
                        aria-hidden="true"
                      >
                        {sourceFormat(doc)}
                      </div>
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => (isUsable ? onOpenInChat(doc.id) : onViewDetails(doc))}
                          className="font-semibold text-[var(--text-primary)] hover:text-[var(--accent-primary)] truncate block text-left max-w-[300px]"
                        >
                          {doc.original_filename}
                        </button>
                        <div className="text-[11.5px] text-[var(--text-muted)]">
                          {sourceFormat(doc)} · {doc.chunk_count > 0 ? `${doc.chunk_count} vectors` : '0 vectors'}
                        </div>
                      </div>
                    </div>
                  </td>

                  <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                    {renderStatusBadge(doc)}
                  </td>

                  <td className="py-3.5 px-4 align-middle whitespace-nowrap tabular-nums text-[var(--text-secondary)]">
                    <div className="font-medium text-[var(--text-primary)]">
                      {formatFileSize(doc.file_size_bytes)}
                    </div>
                    <div className="text-[11.5px] text-[var(--text-muted)]">
                      {doc.page_count} {doc.page_count === 1 ? 'page' : 'pages'}
                    </div>
                  </td>

                  <td className="py-3.5 px-4 align-middle whitespace-nowrap tabular-nums">
                    <div className="font-medium text-[var(--text-primary)]">{uploaded.day}</div>
                    <div className="text-[11.5px] text-[var(--text-muted)]">{uploaded.time}</div>
                  </td>

                  <td className="py-3.5 pr-4 align-middle text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1 relative">
                      <button
                        type="button"
                        onClick={() => onOpenInChat(doc.id)}
                        disabled={!isUsable}
                        aria-label={`Open ${doc.original_filename} in Chat`}
                        title="Open in Split Chat Workspace"
                        className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--accent-primary)] hover:bg-[var(--accent-soft)] disabled:opacity-35 transition-colors"
                      >
                        <MessageSquare className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setOpenMenuId(isMenuOpen ? null : doc.id)}
                        aria-label={`More actions for ${doc.original_filename}`}
                        aria-expanded={isMenuOpen}
                        className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] transition-colors"
                      >
                        <MoreHorizontal className="w-4 h-4" />
                      </button>

                      {isMenuOpen && (
                        <div
                          role="menu"
                          className="absolute right-0 top-10 z-30 w-48 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-1.5 text-[12.5px] text-left"
                          style={{ boxShadow: 'var(--shadow-popover)' }}
                        >
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenMenuId(null);
                              onViewDetails(doc);
                            }}
                            className="w-full px-3 py-2 flex items-center gap-2 text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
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
                            className="w-full px-3 py-2 flex items-center gap-2 text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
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
                            className="w-full px-3 py-2 flex items-center gap-2 hover:bg-[var(--bg-surface-muted)]"
                            style={{ color: 'var(--status-error)' }}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete file & vectors
                          </button>
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
