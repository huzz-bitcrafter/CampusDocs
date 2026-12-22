import type { NewPage, Workspace } from '../../types/api';

export function greeting(fullName: string, hour = new Date().getHours()) {
  const firstName = fullName.trim().split(/\s+/)[0];
  if (!firstName) return 'Welcome back';
  const period = hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
  return `Good ${period}, ${firstName}`;
}

const templates = {
  notes: { name: 'Untitled page', subject_code: 'NOTES', page_type: 'notes' },
  upload: { name: 'Uploaded files', subject_code: 'FILES', page_type: 'document' },
  flashcards: { name: 'Flashcards', subject_code: 'CARDS', page_type: 'flashcards' },
  quiz: { name: 'Quiz', subject_code: 'QUIZ', page_type: 'quiz' },
  canvas: { name: 'Canvas', subject_code: 'CANVAS', page_type: 'canvas' },
} as const;

export type QuickStart = keyof typeof templates | 'link';

export function parsePageLink(raw: string) {
  const value = raw.trim();
  if (!/^https?:\/\/[^\s\\]+$/i.test(value) || value.length > 2048) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.username || url.password) return null;
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  const video = /(^|\.)(youtube\.com|youtube-nocookie\.com|youtu\.be)$/.test(host);
  if (video) {
    const path = url.pathname.replace(/\/$/, '');
    const id = /(^|\.)youtu\.be$/.test(host) ? path.slice(1)
      : path === '/watch' ? url.searchParams.get('v')
      : path.match(/^\/(?:live|shorts|embed)\/([^/]+)$/)?.[1];
    if (!id || !/^[\w-]{11}$/.test(id)) return null;
  }
  return { url: url.href, video, host };
}

export function quickPage(
  kind: QuickStart, spaceId: string | null, pages: Workspace[], link = ''
): NewPage | null {
  let template: NewPage;
  if (kind === 'link') {
    const parsed = parsePageLink(link);
    if (!parsed) return null;
    template = {
      name: parsed.video ? 'YouTube video' : parsed.host.slice(0, 145),
      subject_code: parsed.video ? 'VIDEO' : 'WEB',
      page_type: parsed.video ? 'video' : 'document',
      properties_json: { pending_source_url: parsed.url },
    };
  } else {
    template = templates[kind];
  }
  const titles = new Set(pages.filter(page => (page.space_id ?? null) === spaceId).map(page => page.name));
  let name = template.name;
  for (let suffix = 2; titles.has(name); suffix++) name = `${template.name} ${suffix}`;
  return { ...template, name, space_id: spaceId };
}

export function visitedAt(value: string, now: number) {
  const minutes = Math.floor((now - Date.parse(value)) / 60_000);
  if (!Number.isFinite(minutes)) return '';
  if (minutes <= 0) return 'Visited just now';
  if (minutes < 60) return `Visited ${minutes}m ago`;
  if (minutes < 1440) return `Visited ${Math.floor(minutes / 60)}h ago`;
  return `Visited ${Math.floor(minutes / 1440)}d ago`;
}
