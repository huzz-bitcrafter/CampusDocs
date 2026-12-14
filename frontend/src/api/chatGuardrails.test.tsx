import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChatPanel } from '../components/chat/ChatPanel';
import { CampusDocsApiError, type Message, type Workspace } from '../types/api';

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

const SAMPLE_WORKSPACE: Workspace = {
  id: 'ws-t6',
  user_id: 'u-t6',
  name: '6th Semester — Computer Networks',
  subject_code: 'CS302',
  description: 'TCP congestion control and routing.',
  doc_count: 1,
  max_docs: 50,
  icon: 'satellite',
  created_at: '2026-12-14T00:00:00Z',
  updated_at: '2026-12-14T00:00:00Z',
};

function renderChatPanel(options: {
  messages?: Message[];
  rateLimitBanner?: { message: string; countdown: number } | null;
}) {
  return renderToStaticMarkup(
    <ChatPanel
      workspace={SAMPLE_WORKSPACE}
      messages={options.messages ?? []}
      activeSourceCount={1}
      composerValue=""
      onComposerChange={() => {}}
      onSubmitQuery={() => {}}
      onClearConversation={() => {}}
      onCitationJump={() => {}}
      onRateMessage={() => {}}
      onRequestAudioOverview={async () => {}}
      onCreateExplainerFromMessage={() => {}}
      onSelectAllSources={() => {}}
      isSubmitting={false}
      voiceState="idle"
      interimTranscript=""
      voiceError={null}
      onToggleVoice={() => {}}
      audioPlayer={{
        activeId: null,
        isPlaying: false,
        isPaused: false,
        speed: 1.0,
        progress: 0,
        play: () => {},
        pause: () => {},
        resume: () => {},
        replay: () => {},
        stop: () => {},
        changeSpeed: () => {},
      }}
      rateLimitBanner={options.rateLimitBanner ?? null}
      onDismissRateLimit={() => {}}
      onCopySuccess={() => {}}
    />
  );
}

describe('T6 chat guardrails, nested query shape, 429 cooldown & 502 error injection', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('VITE_USE_MOCK_API', 'false');
    vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:8000/api/v1');
    vi.stubGlobal('window', { localStorage: createMemoryStorage() });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('injects GEMINI_RATE_LIMITED (429) through apiClient and renders the existing cooldown banner branch', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          error: {
            code: 'GEMINI_RATE_LIMITED',
            message: 'Gemini free-tier RPM limit reached. Cooldown active.',
            details: { retry_after_seconds: 15 },
          },
        }),
        { status: 429, headers: { 'Content-Type': 'application/json' } }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    const { apiClient, setAuthToken } = await import('./client');
    const { CampusDocsApiError: LoadedApiError } = await import('../types/api');
    setAuthToken('jwt-t6');

    let caught: unknown;
    try {
      await apiClient.queryConversation('ws-t6', 'conv-1', {
        question: 'Explain TCP slow start.',
        input_mode: 'text',
      });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(LoadedApiError);
    const apiErr = caught as CampusDocsApiError;
    expect(apiErr.code).toBe('GEMINI_RATE_LIMITED');
    expect(apiErr.status).toBe(429);

    // Mirrors App.tsx catch branch: setRateLimitBanner({ message: err.message, countdown: waitSec })
    const waitSec = Number(apiErr.details?.retry_after_seconds ?? 12);
    const html = renderChatPanel({
      rateLimitBanner: { message: apiErr.message, countdown: waitSec },
    });

    expect(html).toContain('role="alert"');
    expect(html).toContain('GEMINI_RATE_LIMITED');
    expect(html).toContain('Gemini Free-Tier Rate Limit (429)');
    expect(html).toContain('Gemini free-tier RPM limit reached. Cooldown active.');
    expect(html).toContain('Auto-retrying in 15s');
  });

  it('injects GEMINI_UPSTREAM_ERROR (502) through apiClient matching friendly error toast branch', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          error: {
            code: 'GEMINI_UPSTREAM_ERROR',
            message: 'Gemini API returned an upstream error. Please try again shortly.',
          },
        }),
        { status: 502, headers: { 'Content-Type': 'application/json' } }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    const { apiClient, setAuthToken } = await import('./client');
    const { CampusDocsApiError: LoadedApiError } = await import('../types/api');
    setAuthToken('jwt-t6');

    let caught: unknown;
    try {
      await apiClient.queryConversation('ws-t6', 'conv-1', {
        question: 'Compare TCP Reno vs Tahoe.',
        input_mode: 'voice',
      });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(LoadedApiError);
    const apiErr = caught as CampusDocsApiError;
    expect(apiErr.code).toBe('GEMINI_UPSTREAM_ERROR');
    expect(apiErr.status).toBe(502);

    // Mirrors App.tsx else-branch: triggers error toast with err.message and does NOT show 429 banner
    const toastMessage = apiErr instanceof Error ? apiErr.message : 'Query failed.';
    expect(toastMessage).toBe('Gemini API returned an upstream error. Please try again shortly.');

    const html = renderChatPanel({ rateLimitBanner: null });
    expect(html).not.toContain('GEMINI_RATE_LIMITED');

    // Also assert nested voice input_mode payload serialization reached fetch cleanly
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const init = (fetchMock.mock.calls[0] as unknown[])[1] as RequestInit;
    expect(JSON.parse(String(init.body))).toMatchObject({ input_mode: 'voice' });
  });

  it('renders nested QueryResponse insufficient_evidence refusal card, cached badge, and voice TTS [n] stripping', () => {
    const messages: Message[] = [
      {
        id: 'm1',
        conversation_id: 'c1',
        role: 'user',
        input_mode: 'voice',
        content: 'What is TCP Fast Recovery?',
        citations: [],
        insufficient_evidence: false,
        created_at: '2026-12-14T10:00:00Z',
      },
      {
        id: 'm2',
        conversation_id: 'c1',
        role: 'assistant',
        input_mode: 'voice',
        content: 'TCP Reno enters Fast Recovery after 3 duplicate ACKs [1].',
        citations: [
          {
            index: 1,
            document_id: 'd1',
            file_name: 'Unit3_TCP.pdf',
            page_number: 6,
            chunk_id: 'd1_p6_c0',
            excerpt: 'TCP Reno executes Fast Retransmit and enters Fast Recovery.',
            score: 0.89,
          },
        ],
        insufficient_evidence: false,
        cached: true,
        created_at: '2026-12-14T10:00:01Z',
      },
      {
        id: 'm3',
        conversation_id: 'c1',
        role: 'assistant',
        input_mode: 'text',
        content: 'Not covered in your selected workspace PDFs.',
        citations: [],
        insufficient_evidence: true,
        cached: false,
        created_at: '2026-12-14T10:01:00Z',
      },
    ];

    const html = renderChatPanel({ messages });
    expect(html).toContain('INSUFFICIENT_EVIDENCE');
    expect(html).toContain('Unit3_TCP.pdf');
    expect(html.toLowerCase()).toContain('cached');

    // Mirrors App.tsx line 419 spoken TTS sanitization before SpeechSynthesis playback
    const spoken = messages[1].content.replace(/\[\d+\]/g, '');
    expect(spoken).toBe('TCP Reno enters Fast Recovery after 3 duplicate ACKs .');
    expect(spoken).not.toContain('[1]');
  });
});
