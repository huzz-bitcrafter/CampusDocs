import { Copy, FileText, Trash2, X } from 'lucide-react';
import type { DocumentItem } from '../../types/api';
import { formatFileSize } from '../../utils/ragLogic';
import { renderStatusBadge } from './DocumentGrid';

interface DocumentDetailsModalProps {
  document: DocumentItem | null;
  onClose: () => void;
  onCopyId: (doc: DocumentItem) => void;
  onDelete: (doc: DocumentItem) => void;
}

export function DocumentDetailsModal({
  document: doc,
  onClose,
  onCopyId,
  onDelete,
}: DocumentDetailsModalProps) {
  if (!doc) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="doc-details-title"
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] overflow-hidden"
        style={{ boxShadow: 'var(--shadow-popover)' }}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileText className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
            <h2 id="doc-details-title" className="text-[15px] font-semibold truncate">
              {doc.original_filename}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close document details"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3 text-[13px]">
          <div className="flex justify-between items-center py-1.5 border-b border-[var(--border-subtle)]">
            <span className="text-[var(--text-secondary)]">Ingestion Status</span>
            {renderStatusBadge(doc)}
          </div>
          <div className="flex justify-between items-center py-1.5 border-b border-[var(--border-subtle)]">
            <span className="text-[var(--text-secondary)]">Document ID</span>
            <button
              type="button"
              onClick={() => onCopyId(doc)}
              className="font-mono-code text-[11.5px] inline-flex items-center gap-1.5 text-[var(--accent-primary)] hover:underline"
            >
              {doc.id}
              <Copy className="w-3 h-3" />
            </button>
          </div>
          <div className="flex justify-between items-center py-1.5 border-b border-[var(--border-subtle)]">
            <span className="text-[var(--text-secondary)]">File Size & Pages</span>
            <span className="font-mono-code text-[12px] font-semibold">
              {formatFileSize(doc.file_size_bytes)} · {doc.page_count} pages
            </span>
          </div>
          <div className="flex justify-between items-center py-1.5 border-b border-[var(--border-subtle)]">
            <span className="text-[var(--text-secondary)]">ChromaDB Vectors</span>
            <span className="font-mono-code text-[12px] font-semibold">
              {doc.chunk_count} chunks (900 / 120 overlap)
            </span>
          </div>
          {doc.error_message && (
            <div
              className="rounded-xl p-3 text-[12px] leading-5"
              style={{
                backgroundColor:
                  doc.status === 'failed'
                    ? 'color-mix(in srgb, var(--status-error) 10%, var(--bg-canvas))'
                    : 'color-mix(in srgb, var(--status-warning) 10%, var(--bg-canvas))',
                color:
                  doc.status === 'failed' ? 'var(--status-error)' : 'var(--status-warning)',
              }}
            >
              <strong className="font-mono-code block mb-0.5">
                {doc.error_code ?? 'LOW_QUALITY_WARNING'}
              </strong>
              {doc.error_message}
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              onDelete(doc);
              onClose();
            }}
            className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold px-3 py-1.5 rounded-lg hover:bg-[var(--bg-canvas)] transition-colors"
            style={{ color: 'var(--status-error)' }}
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete PDF & Vectors
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-[var(--accent-primary)] text-white text-[12.5px] font-semibold hover:bg-[var(--accent-hover)]"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
