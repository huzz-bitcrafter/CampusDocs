import { AlertCircle, AlertTriangle, Clock, RefreshCw, X } from 'lucide-react';

interface ErrorBannerProps {
  tone: 'error' | 'warning';
  code?: string;
  title: string;
  message: string;
  countdownSeconds?: number | null;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss?: () => void;
}

export function ErrorBanner({
  tone,
  code,
  title,
  message,
  countdownSeconds,
  actionLabel,
  onAction,
  onDismiss,
}: ErrorBannerProps) {
  const isError = tone === 'error';
  const Icon = countdownSeconds && countdownSeconds > 0 ? Clock : isError ? AlertCircle : AlertTriangle;

  return (
    <div
      role="alert"
      className="rounded-xl border px-3.5 py-3 flex items-start justify-between gap-3 text-[13px]"
      style={{
        backgroundColor: isError
          ? 'color-mix(in srgb, var(--status-error) 8%, var(--bg-canvas))'
          : 'color-mix(in srgb, var(--status-warning) 9%, var(--bg-canvas))',
        borderColor: isError
          ? 'color-mix(in srgb, var(--status-error) 28%, transparent)'
          : 'color-mix(in srgb, var(--status-warning) 30%, transparent)',
      }}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <Icon
          className="w-4 h-4 mt-0.5 shrink-0"
          style={{ color: isError ? 'var(--status-error)' : 'var(--status-warning)' }}
          aria-hidden="true"
        />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[var(--text-primary)]">{title}</span>
            {code && (
              <span
                className="font-mono-code text-[11px] font-semibold px-1.5 py-0.5 rounded"
                style={{
                  backgroundColor: isError
                    ? 'color-mix(in srgb, var(--status-error) 14%, transparent)'
                    : 'color-mix(in srgb, var(--status-warning) 16%, transparent)',
                  color: isError ? 'var(--status-error)' : 'var(--status-warning)',
                }}
              >
                {code}
              </span>
            )}
          </div>
          <p className="text-[var(--text-secondary)] mt-0.5 leading-5">{message}</p>
          {typeof countdownSeconds === 'number' && countdownSeconds > 0 && (
            <p className="font-mono-code text-[12px] mt-1 font-medium" style={{ color: 'var(--status-warning)' }}>
              Auto-retrying in {countdownSeconds}s…
            </p>
          )}
          {actionLabel && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="mt-2 inline-flex items-center gap-1.5 text-[12px] font-semibold px-3 py-1.5 rounded-lg bg-[var(--accent-primary)] text-white hover:bg-[var(--accent-hover)] transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {actionLabel}
            </button>
          )}
        </div>
      </div>

      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss banner"
          className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] transition-colors shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}
