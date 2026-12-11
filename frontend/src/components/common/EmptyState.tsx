import { BookOpen, FileUp, ShieldAlert, Sparkles } from 'lucide-react';

interface EmptyStateProps {
  variant: 'workspace-no-docs' | 'conversation-starter';
  workspaceName: string;
  activeSourceCount: number;
  starterPrompts?: string[];
  onUploadClick?: () => void;
  onSelectPrompt?: (prompt: string) => void;
}

export function EmptyState({
  variant,
  workspaceName,
  activeSourceCount,
  starterPrompts = [],
  onUploadClick,
  onSelectPrompt,
}: EmptyStateProps) {
  if (variant === 'workspace-no-docs') {
    return (
      <div className="flex flex-col items-center justify-center text-center px-6 py-12 max-w-md mx-auto">
        <div
          className="w-12 h-12 rounded-2xl flex items-center justify-center mb-4"
          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
        >
          <FileUp className="w-6 h-6" />
        </div>
        <h3 className="text-[16px] font-semibold text-[var(--text-primary)]">
          Drop lecture PDFs into {workspaceName}
        </h3>
        <p className="text-[13px] text-[var(--text-secondary)] mt-1.5 leading-5">
          Upload your course syllabus, unit lecture notes, or lab manuals (up to 50 PDFs, 25 MB each)
          to start source-grounded Q&A with page-level citations.
        </p>
        {onUploadClick && (
          <button
            type="button"
            onClick={onUploadClick}
            className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--accent-primary)] text-white text-[13px] font-semibold hover:bg-[var(--accent-hover)] transition-colors"
          >
            <FileUp className="w-4 h-4" />
            Upload Course PDFs
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center text-center px-6 py-10 max-w-lg mx-auto">
      <div
        className="w-11 h-11 rounded-2xl flex items-center justify-center mb-3.5"
        style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
      >
        <BookOpen className="w-5 h-5" />
      </div>
      <h3 className="text-[16px] font-semibold text-[var(--text-primary)]">
        Ask grounded questions in {workspaceName}
      </h3>
      <p className="text-[13px] text-[var(--text-secondary)] mt-1 leading-5">
        Searching <span className="font-semibold text-[var(--text-primary)]">{activeSourceCount} active {activeSourceCount === 1 ? 'source' : 'sources'}</span> in this subject workspace only. Every claim includes clickable page citations.
      </p>

      <div className="w-full mt-5 flex flex-col gap-2">
        {starterPrompts.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => onSelectPrompt?.(prompt)}
            className="w-full text-left px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--accent-primary)] hover:bg-[var(--accent-soft)] transition-colors flex items-center gap-2.5 text-[13px] text-[var(--text-primary)]"
          >
            <Sparkles className="w-4 h-4 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
            <span>{prompt}</span>
          </button>
        ))}

        <button
          type="button"
          onClick={() =>
            onSelectPrompt?.('Test out-of-scope question: What is the weather in Tokyo today?')
          }
          className="w-full text-left px-3.5 py-2.5 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface-muted)] hover:border-[var(--status-warning)] transition-colors flex items-center gap-2.5 text-[13px] text-[var(--text-secondary)]"
        >
          <ShieldAlert
            className="w-4 h-4 shrink-0"
            style={{ color: 'var(--status-warning)' }}
            aria-hidden="true"
          />
          <span>Test out-of-scope question (verify refusal guardrail)</span>
        </button>
      </div>
    </div>
  );
}
