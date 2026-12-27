export type View = 'home' | 'files' | 'notebook' | 'workspace' | 'documents' | 'calendar' | 'canvas' | 'channels' | 'study';

export function viewPath(view: View, id?: string) {
  if (view === 'calendar' || view === 'channels') return '/' + view;
  if (view === 'files') return '/files';
  if (view === 'home' || !id) return '/';
  return '/learn/' + encodeURIComponent(id) + (view === 'notebook' ? '' : '?view=' + view);
}

// Resolve only internal destinations. IDs are also checked against the authenticated directory.
export function readLocation(url: URL, resolveRedirect = false): { view: View; id?: string } {
  const redirect = resolveRedirect && url.searchParams.get('redirect');
  if (redirect && /^\/(learn\/|files$|calendar$|channels$)/.test(redirect)) {
    const target = new URL(redirect, url.origin);
    if (target.origin === url.origin) return readLocation(target);
  }
  if (url.pathname === '/calendar' || url.pathname === '/channels') return { view: url.pathname.slice(1) as View };
  if (url.pathname === '/files') return { view: 'files' };
  const match = /^\/learn\/([a-zA-Z0-9_-]+)\/?$/.exec(url.pathname);
  if (!match) return { view: 'home' };
  const mode = url.searchParams.get('view');
  return { id: match[1], view: mode === 'workspace' || mode === 'documents' || mode === 'canvas' || mode === 'study' ? mode : 'notebook' };
}

export function saveBlob(file: Blob, filename: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}
