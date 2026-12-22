import { useEffect, useRef, useState, type DragEvent } from 'react';
import { AlertCircle, CheckCircle2, FileUp, ShieldAlert, UploadCloud, X } from 'lucide-react';
import { apiClient } from '../../api/client';
import { CampusDocsApiError, type DocumentErrorCode, type UploadRejection, type Workspace } from '../../types/api';
import { MAX_WORKSPACE_DOCS, validateUploadCandidate } from '../../utils/ragLogic';

interface UploadDropzoneProps {
  isOpen: boolean;
  onClose: () => void;
  workspace: Workspace;
  currentDocCount: number;
  onUploadComplete: (uploadedCount: number, rejections: UploadRejection[]) => void;
}

export function UploadDropzone({
  isOpen,
  onClose,
  workspace,
  currentDocCount,
  onUploadComplete,
}: UploadDropzoneProps) {
  const [uploadError, setUploadError] = useState('');
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [rejections, setRejections] = useState<UploadRejection[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setRejections([]);
      setUploadError('');
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const processFiles = async (
    fileList: File[],
    simulatedFailure?: DocumentErrorCode | null
  ) => {
    if (uploading || fileList.length === 0) return;
    setUploadError('');
    setUploading(true);
    setRejections([]);

    const validFiles: File[] = [];
    const clientRejections: UploadRejection[] = [];
    let runningCount = currentDocCount;

    for (const file of fileList) {
      if (simulatedFailure) {
        validFiles.push(file);
        continue;
      }
      const res = validateUploadCandidate(file, runningCount);
      if (!res.valid && res.errorCode && res.errorMessage) {
        clientRejections.push({
          filename: file.name,
          error_code: res.errorCode,
          error_message: res.errorMessage,
        });
      } else {
        validFiles.push(file);
        runningCount += 1;
      }
    }

    try {
      let serverUploaded = 0;
      let serverRejections: UploadRejection[] = [];
      if (validFiles.length > 0) {
        const res = await apiClient.uploadDocuments(workspace.id, validFiles, simulatedFailure);
        serverUploaded = res.uploaded.length;
        serverRejections = res.rejected;
      }
      const allRejections = [...clientRejections, ...serverRejections];
      setRejections(allRejections);
      onUploadComplete(serverUploaded, allRejections);
      if (allRejections.length === 0 && serverUploaded > 0) {
        onClose();
      }
    } catch (error) {
      setRejections(clientRejections);
      setUploadError(error instanceof CampusDocsApiError
        ? error.message
        : 'Upload failed. Check your connection and try again.');
    } finally {
      setUploading(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const files = Array.from(e.dataTransfer.files);
    void processFiles(files);
  };

  const createSyntheticPdf = (name: string, bytes = 1_420_000) => {
    const content = new Uint8Array(Math.min(bytes, 4096));
    const file = new File([content], name, { type: 'application/pdf' });
    Object.defineProperty(file, 'size', { value: bytes });
    return file;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-modal-title"
    >
      <div
        className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] overflow-x-hidden"
        style={{ boxShadow: 'var(--shadow-popover)' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
          <div>
            <h2 id="upload-modal-title" className="text-[16px] font-semibold">
              Upload study materials
            </h2>
            <p className="text-[12px] text-[var(--text-muted)] mt-0.5">
              Target workspace:{' '}
              <span className="font-semibold text-[var(--text-primary)]">
                {workspace.name} ({workspace.subject_code})
              </span>{' '}
              · {currentDocCount} / {MAX_WORKSPACE_DOCS} sources
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close upload dialog"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            className={`rounded-2xl border-2 border-dashed p-7 text-center transition-colors ${
              dragging
                ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                : 'border-[var(--border-strong)] bg-[var(--bg-surface-muted)]/60'
            }`}
          >
            <div
              className="w-11 h-11 rounded-2xl mx-auto flex items-center justify-center mb-3"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
            >
              <UploadCloud className="w-6 h-6" />
            </div>
            <p className="text-[14px] font-semibold text-[var(--text-primary)]">
              Drag & drop course files here
            </p>
            <p className="text-[12px] text-[var(--text-muted)] mt-1">
              PDF (.pdf), UTF-8 text (.txt) or Markdown (.md)
            </p>
            <p className="text-[12px] text-[var(--text-muted)] mt-1">
              Max 25 MB per file · Up to {MAX_WORKSPACE_DOCS} sources per workspace
            </p>

            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown,text/x-markdown"
              multiple
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                void processFiles(files);
                e.target.value = '';
              }}
              className="hidden"
            />

            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--accent-primary)] text-white text-[13px] font-semibold hover:bg-[var(--accent-hover)] disabled:opacity-60 transition-colors"
            >
              <FileUp className="w-4 h-4" />
              {uploading ? 'Validating & Uploading…' : 'Browse files'}
            </button>
          </div>

          {/* Interactive Guardrail & Live Progression Test Controls (Mock Mode) */}
          {apiClient.isMockMode && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 space-y-2.5">
              <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--text-primary)]">
                <ShieldAlert className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                <span>Interactive Preview Simulations (Pipeline & Rejection Guardrails)</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() =>
                    void processFiles([createSyntheticPdf('Unit4_Routing_OSPF_BGP.pdf', 1_850_000)])
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--accent-soft)] text-[var(--accent-primary)] text-[11.5px] font-semibold hover:opacity-90 transition-opacity"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Simulate Valid PDF (Live Indexing)
                </button>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() =>
                    void processFiles(
                      [createSyntheticPdf('Protected_Solutions.pdf', 920_000)],
                      'PDF_ENCRYPTED'
                    )
                  }
                  className="font-mono-code px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--status-error)] hover:bg-[var(--bg-surface-muted)]"
                >
                  Test PDF_ENCRYPTED
                </button>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() =>
                    void processFiles(
                      [createSyntheticPdf('PhotoScan_Notebook.pdf', 3_400_000)],
                      'PDF_SCANNED_NO_TEXT'
                    )
                  }
                  className="font-mono-code px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--status-error)] hover:bg-[var(--bg-surface-muted)]"
                >
                  Test PDF_SCANNED_NO_TEXT
                </button>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() =>
                    void processFiles(
                      [createSyntheticPdf('Blank_Handout.pdf', 0)],
                      'PDF_EMPTY'
                    )
                  }
                  className="font-mono-code px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--status-error)] hover:bg-[var(--bg-surface-muted)]"
                >
                  Test PDF_EMPTY
                </button>
              </div>
            </div>
          )}

          {uploadError && <p role="alert" className="text-[13px] text-[var(--status-error)]">{uploadError}</p>}

          {/* Rejection List */}
          {rejections.length > 0 && (
            <div className="space-y-2 [overflow-wrap:anywhere]">
              {rejections.map((rej, idx) => (
                <div
                  key={`${rej.filename}-${idx}`}
                  role="alert"
                  className="rounded-xl border p-3 flex items-start gap-2.5 text-[12px]"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--status-error) 8%, var(--bg-canvas))',
                    borderColor: 'color-mix(in srgb, var(--status-error) 28%, transparent)',
                  }}
                >
                  <AlertCircle
                    className="w-4 h-4 mt-0.5 shrink-0"
                    style={{ color: 'var(--status-error)' }}
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[var(--text-primary)]">
                        {rej.filename}
                      </span>
                      <span
                        className="font-mono-code text-[10.5px] font-semibold px-1.5 py-0.5 rounded"
                        style={{
                          backgroundColor:
                            'color-mix(in srgb, var(--status-error) 14%, transparent)',
                          color: 'var(--status-error)',
                        }}
                      >
                        {rej.error_code}
                      </span>
                    </div>
                    <p className="text-[var(--text-secondary)] mt-0.5">{rej.error_message}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[13px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
