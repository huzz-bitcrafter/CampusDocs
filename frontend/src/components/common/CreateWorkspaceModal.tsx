import { useEffect, useState, type FormEvent } from 'react';
import { FolderPlus, X } from 'lucide-react';

interface CreateWorkspaceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (payload: { name: string; subject_code: string; description: string }) => Promise<void>;
}

export function CreateWorkspaceModal({
  isOpen,
  onClose,
  onCreate,
}: CreateWorkspaceModalProps) {
  const [name, setName] = useState('');
  const [subjectCode, setSubjectCode] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setName('');
      setSubjectCode('');
      setDescription('');
      setError(null);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !subjectCode.trim()) {
      setError('Please enter both a subject name and a subject code.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onCreate({
        name: name.trim(),
        subject_code: subjectCode.trim().toUpperCase(),
        description: description.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create workspace.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-ws-title"
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] overflow-hidden"
        style={{ boxShadow: 'var(--shadow-popover)' }}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2">
            <FolderPlus className="w-4 h-4 text-[var(--accent-primary)]" />
            <h2 id="create-ws-title" className="text-[15px] font-semibold">
              Create Subject Workspace
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close create workspace dialog"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <p
              role="alert"
              className="text-[12px] px-3 py-2 rounded-lg"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--status-error) 10%, var(--bg-canvas))',
                color: 'var(--status-error)',
              }}
            >
              {error}
            </p>
          )}

          <div>
            <label htmlFor="ws-name" className="block text-[12.5px] font-semibold mb-1">
              Subject Name
            </label>
            <input
              id="ws-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Digital Signal Processing"
              className="w-full h-9 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[13px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="ws-code" className="block text-[12.5px] font-semibold mb-1">
              Course Code
            </label>
            <input
              id="ws-code"
              type="text"
              required
              value={subjectCode}
              onChange={(e) => setSubjectCode(e.target.value)}
              placeholder="e.g., EC401"
              className="w-full h-9 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[13px] font-mono-code text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="ws-desc" className="block text-[12.5px] font-semibold mb-1">
              Description (Optional)
            </label>
            <textarea
              id="ws-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Syllabus scope, unit lecture notes, and previous-year questions"
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[13px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none resize-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg border border-[var(--border-strong)] text-[13px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-lg bg-[var(--accent-primary)] text-white text-[13px] font-semibold hover:bg-[var(--accent-hover)] disabled:opacity-60"
            >
              {submitting ? 'Creating…' : 'Create Workspace'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
