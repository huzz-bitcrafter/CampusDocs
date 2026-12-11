import {
  CampusDocsApiError,
  type AppErrorPayload,
  type AudioOverviewPayload,
  type AuthResponse,
  type Conversation,
  type DocumentErrorCode,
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
} from '../types/api';
import type { WorkspaceCustomization } from '../types/workspace';
import { mockAdapter } from './mockAdapter';

export const API_BASE_URL: string =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1';

export const USE_MOCK_API: boolean =
  (import.meta.env.VITE_USE_MOCK_API ?? 'true').toLowerCase() !== 'false';

const TOKEN_KEY = 'campusdocs_access_token';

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
    if (USE_MOCK_API) {
      await mockAdapter.logout();
    } else {
      await requestJson<void>('/auth/logout', { method: 'POST', body: '{}' });
    }
    setAuthToken(null);
  },

  async me(): Promise<User> {
    return USE_MOCK_API ? mockAdapter.me() : requestJson<User>('/auth/me');
  },

  // Workspaces
  async getWorkspaces(): Promise<Workspace[]> {
    return USE_MOCK_API ? mockAdapter.getWorkspaces() : requestJson<Workspace[]>('/workspaces');
  },

  async createWorkspace(payload: {
    name: string;
    subject_code: string;
    description?: string;
  }): Promise<Workspace> {
    return USE_MOCK_API
      ? mockAdapter.createWorkspace(payload)
      : requestJson<Workspace>('/workspaces', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
  },

  async updateWorkspace(
    workspaceId: string,
    payload: { name?: string; subject_code?: string; description?: string }
  ): Promise<Workspace> {
    return USE_MOCK_API
      ? mockAdapter.updateWorkspace(workspaceId, payload)
      : requestJson<Workspace>(`/workspaces/${workspaceId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
  },

  async updateWorkspaceCustomization(
    workspaceId: string,
    payload: WorkspaceCustomization
  ): Promise<Workspace> {
    return USE_MOCK_API
      ? mockAdapter.updateWorkspace(workspaceId, payload)
      : requestJson<Workspace>(`/workspaces/${workspaceId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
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
    return requestJson<{ cover_image_url: string }>(`/workspaces/${workspaceId}/cover`, {
      method: 'POST',
      body: form,
    });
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
    return `${API_BASE_URL}/workspaces/${workspaceId}/documents/${documentId}/file`;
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

  // Audio Overview & Explainer Videos
  async generateAudioOverview(
    workspaceId: string,
    messageId: string
  ): Promise<AudioOverviewPayload> {
    return USE_MOCK_API
      ? mockAdapter.generateAudioOverview(workspaceId, messageId)
      : requestJson<AudioOverviewPayload>(
          `/workspaces/${workspaceId}/messages/${messageId}/audio-overview`,
          { method: 'POST', body: '{}' }
        );
  },

  async getMediaArtifacts(workspaceId: string): Promise<MediaArtifact[]> {
    return USE_MOCK_API
      ? mockAdapter.getMediaArtifacts(workspaceId)
      : requestJson<MediaArtifact[]>(`/workspaces/${workspaceId}/media`);
  },

  async createExplainerVideo(
    workspaceId: string,
    topic: string,
    messageId?: string | null
  ): Promise<MediaArtifact> {
    return USE_MOCK_API
      ? mockAdapter.createExplainerVideo(workspaceId, topic, messageId)
      : requestJson<MediaArtifact>(`/workspaces/${workspaceId}/explainer-videos`, {
          method: 'POST',
          body: JSON.stringify({ topic, message_id: messageId }),
        });
  },

  async getMediaArtifact(workspaceId: string, artifactId: string): Promise<MediaArtifact> {
    return USE_MOCK_API
      ? mockAdapter.getMediaArtifact(workspaceId, artifactId)
      : requestJson<MediaArtifact>(`/workspaces/${workspaceId}/media/${artifactId}`);
  },

  getMediaDownloadUrl(workspaceId: string, artifactId: string): string {
    return `${API_BASE_URL}/workspaces/${workspaceId}/media/${artifactId}/download`;
  },

  // Health & Quota
  async getHealth(): Promise<HealthStatus> {
    return USE_MOCK_API ? mockAdapter.getHealth() : requestJson<HealthStatus>('/health');
  },

  async getQuota(): Promise<QuotaSnapshot> {
    return USE_MOCK_API ? mockAdapter.getQuota() : requestJson<QuotaSnapshot>('/usage/quota');
  },
};
