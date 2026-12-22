import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QuotaMeters, SettingsModal } from '../components/common/SettingsModal';
import { UploadDropzone } from '../components/documents/UploadDropzone';
import { runSafeDocumentToggle } from '../pages/DocumentsManagerPage';
import { CampusDocsApiError } from '../types/api';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, val: string) => {
      store.set(key, val);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };
}

describe('apiClient live mode glue', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('VITE_USE_MOCK_API', 'false');
    vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:8000/api/v1');
    const storage = createMemoryStorage();
    vi.stubGlobal('window', { localStorage: storage });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('appends ?access_token= on bare streaming URLs when signed in', async () => {
    const { apiClient, setAuthToken } = await import('./client');
    setAuthToken('jwt-abc-123');

    expect(apiClient.isMockMode).toBe(false);
    expect(apiClient.getDocumentFileUrl('ws1', 'doc1')).toBe(
      'http://localhost:8000/api/v1/workspaces/ws1/documents/doc1/file?access_token=jwt-abc-123'
    );
    expect(apiClient.getMediaDownloadUrl('ws1', 'art1')).toBe(
      'http://localhost:8000/api/v1/workspaces/ws1/media/art1/download?access_token=jwt-abc-123'
    );
  });

  it('keeps bearer credentials away from external covers and malformed URLs', async () => {
    const { appendAccessToken, hydrateCoverImageUrl } = await import('./client');
    const external = 'https://cdn.example.edu/media/photo.jpg';
    expect(hydrateCoverImageUrl(external, 'private')).toBe(external);
    expect(appendAccessToken('//example.edu/media', 'private')).toBe('//example.edu/media');
    expect(appendAccessToken('bad url', 'private')).toBe('bad url');
  });

  it('hydrates relative cover_image_url on reads and strips token before PATCH', async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/workspaces') && (!init?.method || init.method === 'GET')) {
        return new Response(
          JSON.stringify([
            {
              id: 'ws1',
              user_id: 'u1',
              name: 'Networks',
              subject_code: 'CS302',
              description: '',
              doc_count: 1,
              max_docs: 50,
              cover_image_url: '/api/v1/workspaces/ws1/media?asset=cover',
              use_custom_summary: false,
              custom_summary: null,
              created_at: '2026-12-14T00:00:00Z',
              updated_at: '2026-12-14T00:00:00Z',
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      const parsedBody = JSON.parse(String(init?.body ?? '{}'));
      expect(parsedBody.cover_image_url).toBe('/api/v1/workspaces/ws1/media?asset=cover');
      return new Response(
        JSON.stringify({
          id: 'ws1',
          user_id: 'u1',
          name: 'Networks Updated',
          subject_code: 'CS302',
          description: '',
          doc_count: 1,
          max_docs: 50,
          cover_image_url: '/api/v1/workspaces/ws1/media?asset=cover',
          use_custom_summary: false,
          custom_summary: null,
          created_at: '2026-12-14T00:00:00Z',
          updated_at: '2026-12-14T00:00:00Z',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const { apiClient, setAuthToken } = await import('./client');
    setAuthToken('jwt-cover-tok');

    const list = await apiClient.getWorkspaces();
    expect(list[0].cover_image_url).toBe(
      'http://localhost:8000/api/v1/workspaces/ws1/media?asset=cover&access_token=jwt-cover-tok'
    );

    const updated = await apiClient.updateWorkspaceCustomization('ws1', {
      name: 'Networks Updated',
      cover_image_url: list[0].cover_image_url,
      use_custom_summary: false,
      custom_summary: null,
    });
    expect(updated.cover_image_url).toBe(
      'http://localhost:8000/api/v1/workspaces/ws1/media?asset=cover&access_token=jwt-cover-tok'
    );
  });

  it('auto-provisions starter workspace when GET /workspaces returns empty for new user', async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        return new Response(
          JSON.stringify({
            id: 'ws-starter',
            user_id: 'u1',
            name: 'General Coursework',
            subject_code: 'STUDY101',
            description: 'Starter workspace for your uploaded course PDFs.',
            doc_count: 0,
            max_docs: 50,
            icon: 'scroll',
            cover_image_url: null,
            created_at: '2026-12-14T00:00:00Z',
            updated_at: '2026-12-14T00:00:00Z',
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
    vi.stubGlobal('fetch', fetchMock);

    const { apiClient, setAuthToken } = await import('./client');
    setAuthToken('jwt-new-user');

    const list = await apiClient.getWorkspaces();
    expect(list).toHaveLength(1);
    expect(list[0].subject_code).toBe('STUDY101');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('clears stored token when a protected request fails with 401 AUTH_UNAUTHORIZED', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          error: { code: 'AUTH_UNAUTHORIZED', message: 'Token has expired.' },
        }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    const { apiClient, getAuthToken, setAuthToken } = await import('./client');
    setAuthToken('expired-jwt');
    await expect(apiClient.me()).rejects.toMatchObject({ code: 'AUTH_UNAUTHORIZED', status: 401 });
    expect(getAuthToken()).toBeNull();
  });

  it('wires Phase-5 audio overview, explainer video, and /media/{aid} polling to live routes with token-authed download_url', async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/usage/quota')) {
        return new Response(
          JSON.stringify({
            model: 'gemini-3.5-flash-lite',
            tier: 'Free Tier',
            rpm_used: 1,
            rpm_limit: 15,
            rpd_used: 12,
            rpd_limit: 1500,
            tpm_used: 420,
            tpm_limit: 250000,
            cache_hit_rate: 0.25,
            last_429_at: null,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/messages/msg1/audio-overview') && init?.method === 'POST') {
        return new Response(
          JSON.stringify({
            artifact_id: 'aud-1',
            message_id: 'msg1',
            script_text: 'TCP Slow Start summary.',
            duration_estimate_sec: 12,
            source_count: 1,
            cached: false,
            created_at: '2026-12-17T00:00:00Z',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/explainer-videos') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body ?? '{}'));
        expect(body).toEqual({ topic: 'TCP Reno', message_id: 'msg1' });
        return new Response(
          JSON.stringify({
            id: 'art-1',
            workspace_id: 'ws1',
            message_id: 'msg1',
            artifact_type: 'explainer_video',
            topic: 'TCP Reno',
            status: 'pending',
            pipeline_step: 'storyboard',
            duration_seconds: 0,
            citations: [],
            storyboard: [],
            download_url: null,
            error_message: null,
            created_at: '2026-12-17T00:00:00Z',
          }),
          { status: 202, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/media/art-1')) {
        return new Response(
          JSON.stringify({
            id: 'art-1',
            workspace_id: 'ws1',
            message_id: 'msg1',
            artifact_type: 'explainer_video',
            topic: 'TCP Reno',
            status: 'ready',
            pipeline_step: 'done',
            duration_seconds: 68,
            citations: [],
            storyboard: [],
            download_url: '/api/v1/workspaces/ws1/media/art-1/download',
            error_message: null,
            created_at: '2026-12-17T00:00:00Z',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
    vi.stubGlobal('fetch', fetchMock);

    const { apiClient, setAuthToken } = await import('./client');
    setAuthToken('jwt-phase5');

    const quota = await apiClient.getQuota();
    expect(quota.model).toBe('gemini-3.5-flash-lite');
    const media = await apiClient.getMediaArtifacts('ws1');
    expect(media).toEqual([]);

    const overview = await apiClient.generateAudioOverview('ws1', 'msg1');
    expect(overview.artifact_id).toBe('aud-1');

    const created = await apiClient.createExplainerVideo('ws1', 'TCP Reno', 'msg1');
    expect(created.id).toBe('art-1');
    expect(created.status).toBe('pending');

    const polled = await apiClient.getMediaArtifact('ws1', 'art-1');
    expect(polled.status).toBe('ready');
    expect(polled.download_url).toBe(
      'http://localhost:8000/api/v1/workspaces/ws1/media/art-1/download?access_token=jwt-phase5'
    );
  });

  it('SettingsModal shows the signed-in profile while waiting for real quota data', () => {
    const html = renderToStaticMarkup(
      createElement(SettingsModal, {
        isOpen: true,
        user: {
          id: 'u1', email: 'test@example.com', full_name: 'Alex Lee',
          daily_flashcard_goal: 42, created_at: '2026-12-14T00:00:00Z',
        },
        onUpdateProfile: async () => {},
        onClose: () => {},
        theme: 'dark',
        onSetTheme: () => {},
        isSttSupported: true,
        isTtsSupported: true,
        autoSpeakVoice: false,
        onToggleAutoSpeak: () => {},
        simulate429: false,
        onToggleSimulate429: () => {},
      })
    );
    expect(html).toContain('Alex Lee');
    expect(html).toContain('value="42"');
    expect(html).toContain('Loading quota…');
    expect(html).not.toContain('gemini-');
    expect(html).not.toContain('% saved');
    expect(html).not.toContain('(RPM)');
  });

  it('shows quota limits and cache hits from the response, including tokens per minute', () => {
    const html = renderToStaticMarkup(
      createElement(QuotaMeters, {
        quota: {
          model: 'current-model', tier: 'Free Tier', last_429_at: null,
          rpm_used: 0, rpm_limit: 5, rpd_used: 23, rpd_limit: 50,
          tpm_used: 6400, tpm_limit: 12000, cache_hit_rate: 0.28,
        },
      })
    );
    expect(html).toContain('current-model');
    expect(html).toContain('0 / 5');
    expect(html).toContain('23 / 50');
    expect(html).toContain('Tokens / Minute (TPM)');
    expect(html).toContain('6400 / 12000');
    expect(html).toContain('28% saved');
  });

  it('UploadDropzone lists PDF, TXT and Markdown with the accepted extensions', () => {
    const html = renderToStaticMarkup(
      createElement(UploadDropzone, {
        isOpen: true,
        onClose: () => {},
        workspace: {
          id: 'ws1',
          user_id: 'u1',
          name: 'CS302',
          subject_code: 'CS302',
          description: '',
          doc_count: 1,
          max_docs: 50,
          created_at: '2026-12-17T00:00:00Z',
          updated_at: '2026-12-17T00:00:00Z',
        },
        currentDocCount: 1,
        onUploadComplete: () => {},
      })
    );
    expect(html).toContain('PDF (.pdf), UTF-8 text (.txt) or Markdown (.md)');
    expect(html).toContain('accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown,text/x-markdown"');
    expect(html).not.toContain('`.pdf`');
  });

  it('runSafeDocumentToggle catches mid-session 401 rejections and forwards error text cleanly', async () => {
    const errors: string[] = [];
    const ok = await runSafeDocumentToggle(
      async () => {
        throw new CampusDocsApiError(
          { code: 'AUTH_UNAUTHORIZED', message: 'Session expired. Please sign in again.' },
          401
        );
      },
      (msg) => errors.push(msg)
    );
    expect(ok).toBe(false);
    expect(errors).toEqual(['Session expired. Please sign in again.']);
  });
});
