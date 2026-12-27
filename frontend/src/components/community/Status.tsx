import type { ReactNode } from 'react';

export function Failure({
  error,
  retry,
}: {
  error: string;
  retry?: () => void;
}) {
  if (!error) return null;
  return (
    <div className="ui-error text-sm" role="alert">
      {error}
      {retry && (
        <button type="button" className="ml-3 underline" onClick={retry}>
          Retry
        </button>
      )}
    </div>
  );
}

export function PageHeading({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap justify-between items-start gap-4">
      <div>
        <h1>{title}</h1>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">
          {description}
        </p>
      </div>
      {children}
    </header>
  );
}

export const message = (error: unknown) =>
  error instanceof Error
    ? error.message
    : 'Could not complete that request. Try again.';

export function localInput(value: string) {
  const d = new Date(value);
  if (!Number.isFinite(d.getTime())) return '';
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}

export function localDay(value: Date | string) {
  const d = typeof value === 'string' ? new Date(value) : value;
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}
