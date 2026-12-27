export const field =
  'block min-w-0 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)]';
export const button =
  'inline-flex items-center justify-center gap-2 rounded-lg border border-[var(--border-strong)] px-3 py-2 text-sm hover:bg-[var(--bg-tile)] disabled:opacity-50';
export const primary =
  button + ' bg-[var(--accent-primary)] text-white border-transparent hover:bg-[var(--accent-hover)]';
export const box = 'rounded-xl border border-[var(--border-subtle)] p-4';
export const errorMessage = (cause: unknown) =>
  cause instanceof Error ? cause.message : 'Could not complete this request. Please try again.';
export function downloadText(text: string, name: string, type = 'text/plain') {
  const link = document.createElement('a');
  const url = URL.createObjectURL(new Blob([text], { type }));
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
}
