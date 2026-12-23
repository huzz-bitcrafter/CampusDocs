import {
  CampusDocsApiError,
  type AppErrorPayload,
  type AudioOverviewPayload,
  type AudioVoices,
  type AuthResponse,
  type ChatMode,
  type ChatModelOption,
  type Conversation,
  type ConversationUpdate,
  type DocumentErrorCode,
  type GroundingStatus,
  type WebCitation,
  type DocumentItem,
  type DocumentPageContent,
  type HealthStatus,
  type MediaArtifact,
  type Message,
  type QueryRequest,
  type QueryResponse,
  type QuotaSnapshot,
  type UploadResponse,
  type User,
  type Workspace,
  type NewPage,
  type Space,
  type SpacePatch,
  type ProfilePatch,
  type HomeSummary,
  type SourcePatch,
  type SourceRange,
  type SourceSegment,
  type StudyNote,
  type StudyNoteCreate,
  type StudyNoteUpdate,
  type SummaryGenerateRequest,
  type LibraryFile,
  type FileFilters,
} from '../types/api';
import type { WorkspaceCustomization } from '../types/workspace';
import { mockAdapter } from './mockAdapter';

export const API_BASE_URL: string =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1';

export const USE_MOCK_API: boolean =
  (import.meta.env.VITE_USE_MOCK_API ?? 'true').toLowerCase() !== 'false';

const TOKEN_KEY = 'campusdocs_access_token';
let starterWorkspacePromise: Promise<Workspace> | null = null;

function resolveApiOrigin(baseUrl: string): string {
  try {
    const fallbackOrigin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'http://localhost:8000';
    return new URL(baseUrl, fallbackOrigin).origin;
  } catch {
    return 'http://localhost:8000';
  }
}

export const API_ORIGIN: string = resolveApiOrigin(API_BASE_URL);

export function appendAccessToken(rawUrl: string, token = getAuthToken()): string {
  if (USE_MOCK_API || !token) return rawUrl;
  try {
    const base =
      rawUrl.startsWith('/') ? API_ORIGIN : undefined;
    const parsed = new URL(rawUrl, base);
    if (parsed.origin !== API_ORIGIN) return rawUrl;
    parsed.searchParams.set('access_token', token);
    return base ? `${parsed.origin}${parsed.pathname}${parsed.search}${parsed.hash}` : parsed.toString();
  } catch {
    return rawUrl;
  }
}

export function hydrateCoverImageUrl(
  coverUrl: string | null | undefined,
  token = getAuthToken()
): string | null | undefined {
  if (!coverUrl || USE_MOCK_API) return coverUrl;
  if (coverUrl.startsWith('data:') || coverUrl.startsWith('blob:')) return coverUrl;
  const absolute = coverUrl.startsWith('/') ? `${API_ORIGIN}${coverUrl}` : coverUrl;
  if (!token) return absolute;
  return absolute.includes('/media') ? appendAccessToken(absolute, token) : absolute;
}

export function stripCoverImageUrl(coverUrl: string | null | undefined): string | null | undefined {
  if (!coverUrl) return coverUrl;
  if (coverUrl.startsWith('data:') || coverUrl.startsWith('blob:')) return coverUrl;
  try {
    const parsed = new URL(coverUrl, API_ORIGIN);
    parsed.searchParams.delete('access_token');
    if (parsed.pathname.startsWith('/api/')) {
      return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
    return parsed.toString();
  } catch {
    return coverUrl;
  }
}

function hydrateWorkspace(ws: Workspace): Workspace {
  return {
    ...ws,
    cover_image_url: hydrateCoverImageUrl(ws.cover_image_url),
  };
}

function hydrateMediaArtifact(artifact: MediaArtifact, token = getAuthToken()): MediaArtifact {
  if (!artifact.download_url || USE_MOCK_API || artifact.artifact_type === 'audio_overview') return artifact;
  const absolute = artifact.download_url.startsWith('/')
    ? `${API_ORIGIN}${artifact.download_url}`
    : artifact.download_url;
  return {
    ...artifact,
    download_url: appendAccessToken(absolute, token),
  };
}

export function getAuthToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // Ignore storage quota errors in private contexts
  }
}

async function requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getAuthToken();
  const headers = new Headers(init.headers);
  if (!(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });
  } catch {
    init.signal?.throwIfAborted();
    throw new CampusDocsApiError(
      {
        code: 'NETWORK_ERROR',
        message: `Could not reach FastAPI backend at ${API_BASE_URL}. Verify the server is running.`,
      },
      0
    );
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && path !== '/auth/login' && path !== '/auth/register') {
      setAuthToken(null);
      starterWorkspacePromise = null;
    }
    const errPayload = data as AppErrorPayload | null;
    if (errPayload?.error?.code) {
      throw new CampusDocsApiError(errPayload.error, res.status);
    }
    throw new CampusDocsApiError(
      {
        code: res.status === 401 ? 'AUTH_UNAUTHORIZED' : 'GEMINI_UPSTREAM_ERROR',
        message: `Request failed with HTTP ${res.status}`,
      },
      res.status
    );
  }

  return data as T;
}

export const apiClient = {
  isMockMode: USE_MOCK_API,
  baseUrl: API_BASE_URL,

  setSimulate429(enabled: boolean) {
    mockAdapter.setSimulate429(enabled);
  },

  getSimulate429(): boolean {
    return mockAdapter.getSimulate429();
  },

  // Auth
  async register(email: string, full_name: string, password: string): Promise<AuthResponse> {
    const res = USE_MOCK_API
      ? await mockAdapter.register(email, full_name, password)
      : await requestJson<AuthResponse>('/auth/register', {
          method: 'POST',
          body: JSON.stringify({ email, full_name, password }),
        });
    setAuthToken(res.access_token);
    return res;
  },

  async login(email: string, password: string): Promise<AuthResponse> {
    const res = USE_MOCK_API
      ? await mockAdapter.login(email, password)
      : await requestJson<AuthResponse>('/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
    setAuthToken(res.access_token);
    return res;
  },

  async logout(): Promise<void> {
    try {
      if (USE_MOCK_API) {
        await mockAdapter.logout();
      } else if (getAuthToken()) {
        await requestJson<void>('/auth/logout', { method: 'POST', body: '{}' });
      }
    } finally {
      starterWorkspacePromise = null;
      setAuthToken(null);
    }
  },

  async me(): Promise<User> {
    return USE_MOCK_API ? mockAdapter.me() : requestJson<User>('/auth/me');
  },

  async updateProfile(patch: ProfilePatch): Promise<User> {
    return USE_MOCK_API ? mockAdapter.updateProfile(patch) :
      requestJson('/auth/me', { method: 'PATCH', body: JSON.stringify(patch) });
  },

  async getHomeSummary(): Promise<HomeSummary> {
    if (USE_MOCK_API) return mockAdapter.getHomeSummary();
    const summary = await requestJson<HomeSummary>('/home/summary');
    return { ...summary, recent: summary.recent.map(hydrateWorkspace) };
  },

  async getSpaces(): Promise<Space[]> {
    return USE_MOCK_API ? mockAdapter.getSpaces() : requestJson('/spaces');
  },

  async getSpace(id: string): Promise<Space> {
    return USE_MOCK_API ? mockAdapter.getSpace(id) : requestJson('/spaces/' + id);
  },

  async createSpace(patch: SpacePatch & { name: string }): Promise<Space> {
    return USE_MOCK_API ? mockAdapter.createSpace(patch) :
      requestJson('/spaces', { method: 'POST', body: JSON.stringify(patch) });
  },

  async updateSpace(id: string, patch: SpacePatch): Promise<Space> {
    return USE_MOCK_API ? mockAdapter.updateSpace(id, patch) :
      requestJson('/spaces/' + id, { method: 'PATCH', body: JSON.stringify(patch) });
  },

  async deleteSpace(id: string): Promise<void> {
    return USE_MOCK_API ? mockAdapter.deleteSpace(id) :
      requestJson('/spaces/' + id, { method: 'DELETE' });
  },

  async getFiles(filters: FileFilters = {}, signal?: AbortSignal): Promise<LibraryFile[]> {
    if (USE_MOCK_API) return mockAdapter.getFiles(filters);
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
    return requestJson('/files?' + params.toString(), { signal });
  },

  async touchWorkspace(id: string): Promise<Workspace> {
    if (USE_MOCK_API) return mockAdapter.touchWorkspace(id);
    return hydrateWorkspace(await requestJson<Workspace>('/workspaces/' + id + '/touch', { method: 'POST' }));
  },

  async duplicateWorkspace(id: string): Promise<Workspace> {
    if (USE_MOCK_API) return mockAdapter.duplicateWorkspace(id);
    return hydrateWorkspace(await requestJson<Workspace>('/workspaces/' + id + '/duplicate', { method: 'POST' }));
  },

  async downloadDocument(workspaceId: string, documentId: string): Promise<Blob> {
    if (USE_MOCK_API) return mockAdapter.downloadDocument(workspaceId, documentId);
    const result = await fetch(API_BASE_URL + '/workspaces/' + workspaceId + '/documents/' + documentId + '/file', {
      headers: { Authorization: 'Bearer ' + getAuthToken() }, cache: 'no-store',
    });
    if (!result.ok) throw new Error('Could not download this file. Check access and try again.');
    return result.blob();
  },

  async exportMarkdown(id: string): Promise<Blob> {
    if (USE_MOCK_API) return mockAdapter.exportMarkdown(id);
    const result = await fetch(API_BASE_URL + '/workspaces/' + id + '/export/markdown', {
      headers: { Authorization: 'Bearer ' + getAuthToken() }, cache: 'no-store',
    });
    if (!result.ok) throw new Error('Could not export this page. Check access and try again.');
    return result.blob();
  },

  // Workspaces
  async getWorkspaces(): Promise<Workspace[]> {
    if (USE_MOCK_API) {
      return mockAdapter.getWorkspaces();
    }
    const list = (await requestJson<Workspace[]>('/workspaces')).map(hydrateWorkspace);
    // App.tsx routes to AuthPage whenever activeWorkspace is null; ensure a fresh
    // student account lands cleanly inside WorkspacesHomePage with a starter workspace.
    if (list.length === 0 && getAuthToken()) {
      if (!starterWorkspacePromise) {
        starterWorkspacePromise = this.createWorkspace({
          name: 'General Coursework',
          subject_code: 'STUDY101',
          description: 'Starter workspace for your course material.',
        }).finally(() => {
          starterWorkspacePromise = null;
        });
      }
      const starter = await starterWorkspacePromise;
      return [starter];
    }
    return list;
  },

  async createWorkspace(payload: NewPage): Promise<Workspace> {
    if (USE_MOCK_API) {
      return mockAdapter.createWorkspace(payload);
    }
    const ws = await requestJson<Workspace>('/workspaces', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return hydrateWorkspace(ws);
  },

  async updateWorkspace(
    workspaceId: string,
    payload: Partial<Workspace>
  ): Promise<Workspace> {
    if (USE_MOCK_API) {
      return mockAdapter.updateWorkspace(workspaceId, payload);
    }
    const ws = await requestJson<Workspace>(`/workspaces/${workspaceId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return hydrateWorkspace(ws);
  },

  async updateWorkspaceCustomization(
    workspaceId: string,
    payload: WorkspaceCustomization
  ): Promise<Workspace> {
    if (USE_MOCK_API) {
      return mockAdapter.updateWorkspace(workspaceId, payload);
    }
    const cleanPayload: WorkspaceCustomization = {
      ...payload,
      ...(payload.cover_image_url !== undefined
        ? { cover_image_url: stripCoverImageUrl(payload.cover_image_url) }
        : {}),
    };
    const ws = await requestJson<Workspace>(`/workspaces/${workspaceId}`, {
      method: 'PATCH',
      body: JSON.stringify(cleanPayload),
    });
    return hydrateWorkspace(ws);
  },

  async uploadWorkspaceCover(
    workspaceId: string,
    file: File
  ): Promise<{ cover_image_url: string }> {
    if (USE_MOCK_API) {
      return mockAdapter.uploadWorkspaceCover(workspaceId, file);
    }
    const form = new FormData();
    form.append('file', file);
    const res = await requestJson<{ cover_image_url: string }>(`/workspaces/${workspaceId}/cover`, {
      method: 'POST',
      body: form,
    });
    return {
      cover_image_url:
        hydrateCoverImageUrl(res.cover_image_url) ?? res.cover_image_url,
    };
  },

  async deleteWorkspace(workspaceId: string): Promise<void> {
    return USE_MOCK_API
      ? mockAdapter.deleteWorkspace(workspaceId)
      : requestJson<void>(`/workspaces/${workspaceId}`, { method: 'DELETE' });
  },

  // Documents
  async getDocuments(workspaceId: string): Promise<DocumentItem[]> {
    return USE_MOCK_API
      ? mockAdapter.getDocuments(workspaceId)
      : requestJson<DocumentItem[]>(`/workspaces/${workspaceId}/documents`);
  },

  async uploadDocuments(
    workspaceId: string,
    files: File[],
    simulatedFailureCode?: DocumentErrorCode | null
  ): Promise<UploadResponse> {
    if (USE_MOCK_API) {
      return mockAdapter.uploadDocuments(workspaceId, files, simulatedFailureCode);
    }
    const form = new FormData();
    for (const file of files) {
      form.append('files', file);
    }
    return requestJson<UploadResponse>(`/workspaces/${workspaceId}/documents`, {
      method: 'POST',
      body: form,
    });
  },

  async importSource(wid: string, url: string, transcript?: string): Promise<DocumentItem> {
    return USE_MOCK_API ? mockAdapter.importSource(wid, url, transcript) :
      requestJson(`/workspaces/${wid}/sources/url`, {
        method: 'POST', body: JSON.stringify({ url, transcript: transcript || undefined }),
      });
  },

  async updateSource(wid: string, did: string, patch: SourcePatch): Promise<DocumentItem> {
    return USE_MOCK_API ? mockAdapter.updateSource(wid, did, patch) :
      requestJson(`/workspaces/${wid}/documents/${did}`, {
        method: 'PATCH', body: JSON.stringify(patch),
      });
  },

  async reprocessSource(wid: string, did: string): Promise<DocumentItem> {
    return USE_MOCK_API ? mockAdapter.reprocessSource(wid, did) :
      requestJson(`/workspaces/${wid}/documents/${did}/reprocess`, {
        method: 'POST',
      });
  },

  async getSegments(wid: string, did: string): Promise<SourceSegment[]> {
    return USE_MOCK_API ? mockAdapter.getSegments(wid, did) :
      requestJson(`/workspaces/${wid}/documents/${did}/segments`);
  },

  async updateSegment(wid: string, did: string, id: string, text: string): Promise<SourceSegment[]> {
    return USE_MOCK_API ? mockAdapter.updateSegment(wid, did, id, text) :
      requestJson(`/workspaces/${wid}/documents/${did}/segments`, {
        method: 'PATCH', body: JSON.stringify({ id, text }),
      });
  },

  async generateChapters(wid: string, did: string): Promise<SourceSegment[]> {
    return USE_MOCK_API ? mockAdapter.generateChapters(wid, did) :
      requestJson(`/workspaces/${wid}/documents/${did}/chapters/generate`, {
        method: 'POST',
      });
  },

  async toggleDocumentSelection(
    workspaceId: string,
    documentId: string,
    is_selected: boolean
  ): Promise<DocumentItem> {
    return USE_MOCK_API
      ? mockAdapter.toggleDocumentSelection(workspaceId, documentId, is_selected)
      : requestJson<DocumentItem>(`/workspaces/${workspaceId}/documents/${documentId}`, {
          method: 'PATCH',
          body: JSON.stringify({ is_selected }),
        });
  },

  async bulkSelectDocuments(workspaceId: string, is_selected: boolean): Promise<DocumentItem[]> {
    if (USE_MOCK_API) {
      return mockAdapter.bulkSelectDocuments(workspaceId, is_selected);
    }
    const docs = await this.getDocuments(workspaceId);
    const eligible = docs.filter(
      (d) => d.status === 'ready' || d.status === 'low_quality_warning'
    );
    await Promise.all(
      eligible.map((d) => this.toggleDocumentSelection(workspaceId, d.id, is_selected))
    );
    return this.getDocuments(workspaceId);
  },

  getDocumentFileUrl(workspaceId: string, documentId: string): string {
    return appendAccessToken(`${API_BASE_URL}/workspaces/${workspaceId}/documents/${documentId}/file`);
  },

  async getDocumentPage(
    workspaceId: string,
    documentId: string,
    pageNumber: number
  ): Promise<DocumentPageContent> {
    return USE_MOCK_API
      ? mockAdapter.getDocumentPage(workspaceId, documentId, pageNumber)
      : requestJson<DocumentPageContent>(
          `/workspaces/${workspaceId}/documents/${documentId}/pages/${pageNumber}`
        );
  },

  async deleteDocument(workspaceId: string, documentId: string): Promise<void> {
    return USE_MOCK_API
      ? mockAdapter.deleteDocument(workspaceId, documentId)
      : requestJson<void>(`/workspaces/${workspaceId}/documents/${documentId}`, {
          method: 'DELETE',
        });
  },

  // Conversations & RAG Query
  async getConversations(workspaceId: string): Promise<Conversation[]> {
    return USE_MOCK_API
      ? mockAdapter.getConversations(workspaceId)
      : requestJson<Conversation[]>(`/workspaces/${workspaceId}/conversations`);
  },

  async createConversation(workspaceId: string, title?: string): Promise<Conversation> {
    return USE_MOCK_API
      ? mockAdapter.createConversation(workspaceId, title)
      : requestJson<Conversation>(`/workspaces/${workspaceId}/conversations`, {
          method: 'POST',
          body: JSON.stringify({ title }),
        });
  },

  async deleteConversation(workspaceId: string, conversationId: string): Promise<void> {
    return USE_MOCK_API
      ? mockAdapter.deleteConversation(workspaceId, conversationId)
      : requestJson<void>(`/workspaces/${workspaceId}/conversations/${conversationId}`, {
          method: 'DELETE',
        });
  },

  async getMessages(workspaceId: string, conversationId: string): Promise<Message[]> {
    return USE_MOCK_API
      ? mockAdapter.getMessages(workspaceId, conversationId)
      : requestJson<Message[]>(
          `/workspaces/${workspaceId}/conversations/${conversationId}/messages`
        );
  },

  async queryConversation(
    workspaceId: string,
    conversationId: string,
    payload: QueryRequest
  ): Promise<QueryResponse> {
    return USE_MOCK_API
      ? mockAdapter.queryConversation(workspaceId, conversationId, payload)
      : requestJson<QueryResponse>(
          `/workspaces/${workspaceId}/conversations/${conversationId}/query`,
          {
            method: 'POST',
            body: JSON.stringify(payload),
          }
        );
  },

  async listChatModels(workspaceId: string): Promise<ChatModelOption[]> {
    if (USE_MOCK_API) {
      return [
        { id: 'gemini-3.5-flash-lite', label: 'gemini-3.5-flash-lite — Primary (Fast)' },
        { id: 'gemini-2.5-flash', label: 'gemini-2.5-flash' },
      ];
    }
    return requestJson<ChatModelOption[]>(`/workspaces/${workspaceId}/conversations/models`);
  },

  async updateConversation(
    workspaceId: string,
    conversationId: string,
    patch: ConversationUpdate
  ): Promise<Conversation> {
    if (USE_MOCK_API) {
      return {
        id: conversationId,
        workspace_id: workspaceId,
        title: patch.title ?? 'Conversation',
        chat_mode: patch.chat_mode ?? 'hybrid',
        model_name: patch.model_name ?? null,
        chat_settings_json: patch.chat_settings_json,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
    }
    return requestJson<Conversation>(
      `/workspaces/${workspaceId}/conversations/${conversationId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }
    );
  },

  async setMessageFeedback(
    workspaceId: string,
    conversationId: string,
    messageId: string,
    helpful: 'up' | 'down' | null
  ): Promise<Message> {
    if (USE_MOCK_API) {
      return {
        id: messageId,
        conversation_id: conversationId,
        role: 'assistant',
        input_mode: 'text',
        content: '',
        citations: [],
        insufficient_evidence: false,
        helpful,
        created_at: new Date().toISOString(),
      };
    }
    return requestJson<Message>(
      `/workspaces/${workspaceId}/conversations/${conversationId}/messages/${messageId}/feedback`,
      {
        method: 'PATCH',
        body: JSON.stringify({ helpful }),
      }
    );
  },

  async streamQueryConversation(
    workspaceId: string,
    conversationId: string,
    payload: QueryRequest,
    handlers: {
      onMeta?: (meta: { chat_mode: ChatMode; model_name: string; cached: boolean }) => void;
      onToken?: (delta: string) => void;
      onCitations?: (data: {
        citations: Message['citations'];
        web_citations: WebCitation[];
        search_queries: string[];
        grounding_status: GroundingStatus | null;
      }) => void;
      onDone?: (res: QueryResponse) => void;
      onError?: (err: CampusDocsApiError) => void;
    },
    signal?: AbortSignal
  ): Promise<QueryResponse | null> {
    if (USE_MOCK_API) {
      const res = await mockAdapter.queryConversation(workspaceId, conversationId, payload);
      handlers.onMeta?.({
        chat_mode: payload.chat_mode ?? 'hybrid',
        model_name: 'mock-gemini',
        cached: res.cached,
      });
      handlers.onToken?.(res.assistant_message.content);
      handlers.onCitations?.({
        citations: res.assistant_message.citations,
        web_citations: res.assistant_message.web_citations ?? [],
        search_queries: res.assistant_message.search_queries ?? [],
        grounding_status: res.assistant_message.grounding_status ?? 'sources_only',
      });
      handlers.onDone?.(res);
      return res;
    }

    const token = getAuthToken();
    const res = await fetch(
      `${API_BASE_URL}/workspaces/${workspaceId}/conversations/${conversationId}/query/stream`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(payload),
        signal,
      }
    );
    if (!res.ok || !res.body) {
      const err = new CampusDocsApiError(
        { code: 'GEMINI_UPSTREAM_ERROR', message: `Streaming failed (${res.status}).` },
        res.status
      );
      handlers.onError?.(err);
      throw err;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let finalResult: QueryResponse | null = null;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split('\n\n');
      buffer = blocks.pop() ?? '';
      for (const block of blocks) {
        const lines = block.split('\n');
        const evLine = lines.find((l) => l.startsWith('event:'));
        const dataLine = lines.find((l) => l.startsWith('data:'));
        if (!evLine || !dataLine) continue;
        const eventName = evLine.slice(6).trim();
        const data = JSON.parse(dataLine.slice(5).trim());
        if (eventName === 'meta') handlers.onMeta?.(data);
        else if (eventName === 'token') handlers.onToken?.(data.delta ?? '');
        else if (eventName === 'citations') handlers.onCitations?.(data);
        else if (eventName === 'done') {
          finalResult = data as QueryResponse;
          handlers.onDone?.(finalResult);
        } else if (eventName === 'error') {
          const err = new CampusDocsApiError(data, 502);
          handlers.onError?.(err);
          throw err;
        }
      }
    }
    return finalResult;
  },

  // Persistent Notes & Summaries (C-06)
  async listNotes(workspaceId: string, kind?: string): Promise<StudyNote[]> {
    if (USE_MOCK_API) return [];
    const qs = kind ? `?kind=${encodeURIComponent(kind)}` : '';
    return requestJson<StudyNote[]>(`/workspaces/${workspaceId}/notes${qs}`);
  },

  async createNote(workspaceId: string, payload: StudyNoteCreate): Promise<StudyNote> {
    if (USE_MOCK_API) {
      const now = new Date().toISOString();
      return {
        id: `note-${Date.now()}`,
        workspace_id: workspaceId,
        note_kind: payload.note_kind ?? 'note',
        title: payload.title,
        blocks_json: payload.blocks_json ?? [],
        markdown_mirror: payload.markdown ?? '',
        citations_json: payload.citations_json ?? [],
        generation_config_json: {},
        version_group_id: null,
        version_number: 1,
        status: 'ready',
        error_message: null,
        indexed_document_id: null,
        created_at: now,
        updated_at: now,
      };
    }
    return requestJson<StudyNote>(`/workspaces/${workspaceId}/notes`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async getNote(workspaceId: string, noteId: string): Promise<StudyNote> {
    return requestJson<StudyNote>(`/workspaces/${workspaceId}/notes/${noteId}`);
  },

  async updateNote(workspaceId: string, noteId: string, patch: StudyNoteUpdate): Promise<StudyNote> {
    return requestJson<StudyNote>(`/workspaces/${workspaceId}/notes/${noteId}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  async deleteNote(workspaceId: string, noteId: string): Promise<void> {
    if (USE_MOCK_API) return;
    return requestJson<void>(`/workspaces/${workspaceId}/notes/${noteId}`, { method: 'DELETE' });
  },

  async setNoteIndexed(workspaceId: string, noteId: string, enabled: boolean): Promise<StudyNote> {
    return requestJson<StudyNote>(`/workspaces/${workspaceId}/notes/${noteId}/index-as-source`, {
      method: 'POST',
      body: JSON.stringify({ enabled }),
    });
  },

  async exportNoteMarkdown(workspaceId: string, noteId: string): Promise<string> {
    const token = getAuthToken();
    const res = await fetch(`${API_BASE_URL}/workspaces/${workspaceId}/notes/${noteId}/export/markdown`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error('Could not export note.');
    return res.text();
  },

  async generateSummary(workspaceId: string, payload: SummaryGenerateRequest): Promise<StudyNote> {
    return requestJson<StudyNote>(`/workspaces/${workspaceId}/summaries/generate`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Audio Overview & Explainer Videos (Phase 5 live endpoints)
  async getAudioVoices(workspaceId: string, signal?: AbortSignal): Promise<AudioVoices> {
    if (USE_MOCK_API) return { voices: [], default_voice_id: null };
    return requestJson(`/workspaces/${workspaceId}/audio-voices`, { signal });
  },

  async generateWorkspaceOverview(
    workspaceId: string,
    focus: string,
    voiceId?: string,
    signal?: AbortSignal
  ): Promise<AudioOverviewPayload> {
    if (USE_MOCK_API) return mockAdapter.generateWorkspaceOverview(workspaceId, focus);
    return requestJson(`/workspaces/${workspaceId}/audio-overview`, {
      method: 'POST',
      body: JSON.stringify({ focus, voice_id: voiceId }),
      signal,
    });
  },

  async generateAudioOverview(
    workspaceId: string,
    messageId: string,
    voiceId?: string,
    signal?: AbortSignal
  ): Promise<AudioOverviewPayload> {
    const query = voiceId ? `?voice_id=${encodeURIComponent(voiceId)}` : '';
    return USE_MOCK_API
      ? mockAdapter.generateAudioOverview(workspaceId, messageId)
      : requestJson<AudioOverviewPayload>(
          `/workspaces/${workspaceId}/messages/${messageId}/audio-overview${query}`,
          { method: 'POST', signal }
        );
  },

  async fetchOverviewWav(workspaceId: string, artifactId: string, signal: AbortSignal): Promise<Blob> {
    const token = getAuthToken();
    if (!token) throw new CampusDocsApiError({code: 'AUTH_UNAUTHORIZED', message: 'Sign in again to play audio.'}, 401);
    const res = await fetch(`${API_BASE_URL}/workspaces/${workspaceId}/media/${artifactId}/download`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
      signal,
    });
    if (!res.ok) {
      throw new CampusDocsApiError({
        code: res.status === 401 ? 'AUTH_UNAUTHORIZED' : 'MEDIA_NOT_FOUND',
        message: res.status === 401 ? 'Sign in again to play audio.' :
          res.status === 403 ? 'You no longer have access to this recording.' : 'Recording unavailable. Try again.',
      }, res.status);
    }
    const audio = await res.blob();
    if (audio.type !== 'audio/wav' || audio.size <= 44) throw new Error('Invalid audio file. Try again.');
    return audio;
  },

  async getMediaArtifacts(workspaceId: string): Promise<MediaArtifact[]> {
    if (USE_MOCK_API) {
      return mockAdapter.getMediaArtifacts(workspaceId);
    }
    const items = await requestJson<MediaArtifact[]>(`/workspaces/${workspaceId}/media`);
    return items.map((item) => hydrateMediaArtifact(item));
  },

  async createExplainerVideo(
    workspaceId: string,
    topic: string,
    messageId?: string | null
  ): Promise<MediaArtifact> {
    if (USE_MOCK_API) {
      return mockAdapter.createExplainerVideo(workspaceId, topic, messageId);
    }
    const artifact = await requestJson<MediaArtifact>(
      `/workspaces/${workspaceId}/explainer-videos`,
      {
        method: 'POST',
        body: JSON.stringify({
          topic,
          message_id: messageId ?? null,
        }),
      }
    );
    return hydrateMediaArtifact(artifact);
  },

  async getMediaArtifact(workspaceId: string, artifactId: string, signal?: AbortSignal): Promise<MediaArtifact> {
    if (USE_MOCK_API) {
      return mockAdapter.getMediaArtifact(workspaceId, artifactId);
    }
    const artifact = await requestJson<MediaArtifact>(
      `/workspaces/${workspaceId}/media/${artifactId}`, { signal }
    );
    return hydrateMediaArtifact(artifact);
  },

  getMediaDownloadUrl(workspaceId: string, artifactId: string): string {
    return appendAccessToken(`${API_BASE_URL}/workspaces/${workspaceId}/media/${artifactId}/download`);
  },

  // Health & Quota
  async getHealth(): Promise<HealthStatus> {
    return USE_MOCK_API ? mockAdapter.getHealth() : requestJson<HealthStatus>('/health');
  },

  async getQuota(): Promise<QuotaSnapshot> {
    return USE_MOCK_API ? mockAdapter.getQuota() : requestJson<QuotaSnapshot>('/usage/quota');
  },
};
