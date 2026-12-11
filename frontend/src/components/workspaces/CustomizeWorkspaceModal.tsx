import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { AlignLeft, Loader2, Trash2, Upload, X } from 'lucide-react';
import type { Workspace } from '../../types/api';
import {
  validateCoverImageFile,
  type WorkspaceCustomization,
} from '../../types/workspace';
import { apiClient } from '../../api/client';

interface CustomizeWorkspaceModalProps {
  isOpen: boolean;
  workspace: Workspace | null;
  focusTitleOnOpen?: boolean;
  onClose: () => void;
  onSave: (workspaceId: string, customization: WorkspaceCustomization) => Promise<void>;
}

const MAX_TITLE_LEN = 80;
const MAX_SUMMARY_LEN = 600;

export function CustomizeWorkspaceModal({
  isOpen,
  workspace,
  focusTitleOnOpen = false,
  onClose,
  onSave,
}: CustomizeWorkspaceModalProps) {
  const [name, setName] = useState('');
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [useCustomSummary, setUseCustomSummary] = useState(false);
  const [customSummary, setCustomSummary] = useState('');
  const [uploadingCover, setUploadingCover] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [summaryFocused, setSummaryFocused] = useState(false);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const summaryTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen || !workspace) return;
    setName(workspace.name);
    setCoverUrl(workspace.cover_image_url ?? null);
    setUseCustomSummary(Boolean(workspace.use_custom_summary));
    setCustomSummary(workspace.custom_summary ?? '');
    setErrorMsg(null);
    setSummaryFocused(false);

    if (focusTitleOnOpen) {
      window.setTimeout(() => {
        titleInputRef.current?.focus();
        titleInputRef.current?.select();
      }, 40);
    }
  }, [isOpen, workspace, focusTitleOnOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !workspace) return null;

  const initialName = workspace.name;
  const initialCover = workspace.cover_image_url ?? null;
  const initialUseSummary = Boolean(workspace.use_custom_summary);
  const initialSummary = workspace.custom_summary ?? '';

  const trimmedName = name.trim();
  const isDirty =
    trimmedName !== initialName ||
    coverUrl !== initialCover ||
    useCustomSummary !== initialUseSummary ||
    customSummary !== initialSummary;
  const canSubmit = isDirty && trimmedName.length > 0 && !saving && !uploadingCover;

  const handleToggleSummary = () => {
    const next = !useCustomSummary;
    setUseCustomSummary(next);
    if (next) {
      window.setTimeout(() => summaryTextareaRef.current?.focus(), 30);
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const validation = validateCoverImageFile(file);
    if (!validation.valid) {
      setErrorMsg(validation.error ?? 'Invalid cover image.');
      return;
    }

    setErrorMsg(null);
    setUploadingCover(true);
    try {
      const res = await apiClient.uploadWorkspaceCover(workspace.id, file);
      setCoverUrl(res.cover_image_url);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Cover upload failed.');
    } finally {
      setUploadingCover(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      await onSave(workspace.id, {
        name: trimmedName,
        cover_image_url: coverUrl,
        use_custom_summary: useCustomSummary,
        custom_summary: useCustomSummary ? customSummary.trim() || null : null,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save customization.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="customize-workspace-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="w-full max-w-[540px] max-h-[88vh] flex flex-col rounded-[24px] bg-[var(--bg-island)] text-[var(--text-primary)] overflow-hidden border border-[var(--border-subtle)]"
        style={{ boxShadow: 'var(--shadow-popover)' }}
      >
        {/* Top Header Row */}
        <div className="px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3 shrink-0">
          <h2
            id="customize-workspace-modal-title"
            className="text-[16.5px] font-medium text-[var(--text-primary)] truncate"
          >
            Customize the experience of &ldquo;{workspace.name}&rdquo;
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close customize modal"
            className="w-8 h-8 rounded-full hover:bg-[var(--bg-tile)] flex items-center justify-center text-[var(--text-secondary)] transition-colors shrink-0"
          >
            <X className="w-[18px] h-[18px]" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          {/* Scrollable Modal Body */}
          <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-6">
            {/* 1. Cover Image Preview & Upload Well */}
            <div className="relative h-[184px] w-full rounded-[18px] bg-[var(--bg-well)] border border-[var(--border-subtle)] overflow-hidden flex items-center justify-center group">
              {coverUrl ? (
                <img
                  src={coverUrl}
                  alt={`${workspace.name} cover preview`}
                  className="w-full h-full object-cover"
                />
              ) : (
                <svg
                  viewBox="0 0 120 120"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-28 h-28 absolute -bottom-2 right-5 opacity-60 pointer-events-none text-[var(--border-strong)]"
                  aria-hidden="true"
                >
                  <circle cx="34" cy="36" r="11" stroke="currentColor" strokeWidth="8" />
                  <path
                    d="M12 106L34 76C38 70 46 70 50 76L62 94L80 54C85 43 99 43 104 54L116 106"
                    stroke="currentColor"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              )}

              {/* Top-Right Upload / Remove Pill Cluster */}
              <div className="absolute top-3.5 right-3.5 flex items-center gap-2">
                {coverUrl && (
                  <button
                    type="button"
                    onClick={() => setCoverUrl(null)}
                    aria-label="Remove cover image"
                    title="Remove cover"
                    className="bg-[#0E0E10]/85 hover:bg-[#3C1F1F] text-[#F28B82] border border-white/[0.1] p-1.5 rounded-full backdrop-blur-sm transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}

                <button
                  type="button"
                  disabled={uploadingCover}
                  onClick={() => fileInputRef.current?.click()}
                  className="bg-[#0E0E10]/85 hover:bg-[#282A2C] text-[#E3E3E3] border border-white/[0.1] rounded-full px-3.5 py-1.5 text-[12.5px] font-medium flex items-center gap-1.5 backdrop-blur-sm transition-colors disabled:opacity-60"
                >
                  {uploadingCover ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>{uploadingCover ? 'Uploading…' : 'Upload'}</span>
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                  aria-label="Upload workspace cover image"
                />
              </div>
            </div>

            {errorMsg && (
              <p
                className="text-[12.5px] -mt-2"
                style={{ color: 'var(--status-error)' }}
                role="alert"
              >
                {errorMsg}
              </p>
            )}

            {/* 2. Material 3 Outlined Floating-Label Title Input */}
            <div className="relative">
              <input
                ref={titleInputRef}
                id="customize-workspace-title-input"
                type="text"
                required
                maxLength={MAX_TITLE_LEN}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="peer w-full rounded-[10px] bg-transparent border border-[var(--border-strong)] focus:border-[var(--accent-sky)] focus:outline-none px-4 py-3.5 text-[15px] text-[var(--text-primary)] transition-colors"
                placeholder=" "
              />
              <label
                htmlFor="customize-workspace-title-input"
                className="absolute -top-2.5 left-3 px-1.5 bg-[var(--bg-island)] text-[12px] text-[var(--text-muted)] peer-focus:text-[var(--accent-sky)] pointer-events-none transition-colors"
              >
                Workspace title
              </label>
            </div>

            {/* 3. Custom Workspace Summary Override Section */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-[var(--bg-tile)] text-[var(--accent-sky)] flex items-center justify-center shrink-0">
                    <AlignLeft className="w-4 h-4" />
                  </div>
                  <span
                    id="custom-summary-switch-label"
                    className="text-[15px] font-medium text-[var(--text-primary)]"
                  >
                    Set custom workspace summary
                  </span>
                </div>

                {/* Material 3 Track Switch */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={useCustomSummary}
                  aria-labelledby="custom-summary-switch-label"
                  onClick={handleToggleSummary}
                  className={`relative w-[46px] h-[26px] rounded-full transition-colors shrink-0 ${
                    useCustomSummary
                      ? 'bg-[#3F4868] dark:bg-[#3F4868]'
                      : 'bg-[#CBD5E1] dark:bg-[#333742]'
                  }`}
                >
                  <span
                    className={`block w-[20px] h-[20px] rounded-full transition-transform duration-200 ${
                      useCustomSummary
                        ? 'translate-x-[23px] bg-[#7C8CF8]'
                        : 'translate-x-[3px] bg-white dark:bg-[#9AA0A6]'
                    }`}
                  />
                </button>
              </div>

              <div className="pl-[52px] space-y-3.5">
                <p className="text-[13px] leading-[20px] text-[var(--text-secondary)]">
                  By default, CampusDocs autogenerates a grounded summary from your indexed PDFs.
                  You can override this by manually pinning syllabus instructions or exam
                  notes—saving Gemini Free-Tier tokens on workspace load.
                </p>

                <div className="space-y-1">
                  <textarea
                    ref={summaryTextareaRef}
                    value={customSummary}
                    onChange={(e) => setCustomSummary(e.target.value.slice(0, MAX_SUMMARY_LEN))}
                    disabled={!useCustomSummary}
                    onFocus={() => setSummaryFocused(true)}
                    onBlur={() => setSummaryFocused(false)}
                    placeholder="Write your about message or syllabus instructions here..."
                    aria-label="Custom workspace summary"
                    className={`w-full min-h-[96px] rounded-[10px] bg-transparent border border-[var(--border-strong)] focus:border-[var(--accent-sky)] focus:outline-none px-3.5 py-3 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] resize-y transition-opacity ${
                      useCustomSummary ? 'opacity-100' : 'opacity-45 cursor-not-allowed'
                    }`}
                  />
                  {summaryFocused && useCustomSummary && (
                    <div className="text-right font-mono-code text-[11px] text-[var(--text-muted)]">
                      {customSummary.length} / {MAX_SUMMARY_LEN}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="px-6 py-4 border-t border-[var(--border-hairline)] flex items-center justify-end shrink-0">
            <button
              type="submit"
              disabled={!canSubmit}
              className={`rounded-full px-6 py-2 text-[13.5px] transition-colors ${
                canSubmit
                  ? 'bg-[#2563EB] hover:bg-[#1D4ED8] dark:bg-[#8AB4F8] dark:hover:bg-[#AECBFA] text-white dark:text-[#0E0E10] font-semibold cursor-pointer'
                  : 'bg-[var(--bg-tile)] text-[var(--text-muted)] font-medium cursor-not-allowed'
              }`}
            >
              {saving ? 'Saving…' : 'Done'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
