import { demoImport } from './demoSources';
import { textPages } from './mockText';
import {
  CampusDocsApiError,
  type AudioOverviewPayload,
  type AuthResponse,
  type Citation,
  type Conversation, type ConversationUpdate,
  type DocumentErrorCode,
  type DocumentItem,
  type DocumentPageContent,
  type HealthStatus,
  type MediaArtifact,
  type Message,
  type QueryRequest,
  type QueryResponse,
  type QuotaSnapshot,
  type StoryboardSlide,
  type UploadRejection,
  type UploadResponse,
  type User,
  type Workspace,
  type NewPage,
  type Space,
  type SpacePatch,
  type ProfilePatch,
  type HomeSummary,
  type SourceSegment,
  type SourcePatch,
  type LibraryFile,
  type FileFilters,
} from '../types/api';
import {
  buildQueryCacheKey,
  countActiveSelectedSources,
  isLikelyOutOfScopeQuery,
  validateUploadCandidate,
} from '../utils/ragLogic';
import {
  DEMO_USER,
  INITIAL_CONVERSATIONS,
  INITIAL_DOCUMENT_PAGES,
  INITIAL_DOCUMENTS,
  INITIAL_MEDIA_ARTIFACTS,
  INITIAL_MESSAGES,
  INITIAL_WORKSPACES,
} from './mockData';

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let currentUser: User | null = { ...DEMO_USER };
let workspaces: Workspace[] = INITIAL_WORKSPACES.map((w) => ({ ...w }));
let documents: DocumentItem[] = INITIAL_DOCUMENTS.map((d) => ({ ...d }));
let documentPages: Record<string, DocumentPageContent[]> = structuredClone(INITIAL_DOCUMENT_PAGES);
let conversations: Conversation[] = INITIAL_CONVERSATIONS.map((c) => ({ ...c }));
let messagesByConv: Record<string, Message[]> = structuredClone(INITIAL_MESSAGES);
let mediaArtifacts: MediaArtifact[] = structuredClone(INITIAL_MEDIA_ARTIFACTS);
const queryCache = new Map<string, { answer: string; citations: Citation[]; insufficient: boolean }>();

let spaces: Space[] = [];
const segments = new Map<string, SourceSegment[]>();
function requireSource(wid: string, did: string) {
  requirePage(wid);
  const source = documents.find(doc => doc.workspace_id === wid && doc.id === did);
  if (!source) throw new Error('Source not found.');
  return source;
}
const uploads = new Map<string, File>();
function requirePage(id: string) {
  const page = workspaces.find(w => w.id === id);
  if (!page || !currentUser) throw new CampusDocsApiError({ code: 'WORKSPACE_FORBIDDEN', message: 'Page not found.' }, 404);
  return page;
}

function writable(id: string, ai = false) {
  const page = requirePage(id);
  if (page.is_locked) throw new CampusDocsApiError({ code: 'WORKSPACE_LOCKED', message: 'Unlock this page to edit it.' }, 423);
  if (ai && page.ai_enabled === false) throw new CampusDocsApiError({ code: 'AI_DISABLED', message: 'AI is disabled on this page.' }, 403);
}

function validateLocation(space?: string | null, parent?: string | null) {
  if (space && !spaces.some(s => s.id === space)) throw new Error('Space not found.');
  if (parent && (requirePage(parent).space_id ?? null) !== (space ?? null)) throw new Error('Parent belongs to another space.');
}

function directoryKey() {
  return 'campusdocs_mock_directory:' + currentUser?.email.toLowerCase();
}
function saveDirectory() {
  if (!currentUser) return;
  try {
    localStorage.setItem(directoryKey(), JSON.stringify({ spaces, workspaces, user: currentUser }));
  } catch { /* The demo works in memory if storage is unavailable. */ }
}
function restoreDirectory() {
  uploads.clear();
  segments.clear();
  queryCache.clear();
  documents = structuredClone(INITIAL_DOCUMENTS);
  documentPages = structuredClone(INITIAL_DOCUMENT_PAGES);
  conversations = structuredClone(INITIAL_CONVERSATIONS);
  messagesByConv = structuredClone(INITIAL_MESSAGES);
  mediaArtifacts = structuredClone(INITIAL_MEDIA_ARTIFACTS);
  try {
    const saved = JSON.parse(localStorage.getItem(directoryKey()) || 'null');
    if (saved?.user?.email === currentUser?.email && Array.isArray(saved.spaces) && Array.isArray(saved.workspaces)) {
      spaces = saved.spaces;
      workspaces = saved.workspaces;
      currentUser = saved.user;
      for (const w of workspaces) w.doc_count = documents.filter(d => d.workspace_id === w.id).length;
      return;
    }
  } catch { /* Ignore damaged or disabled storage. */ }
  spaces = [];
  workspaces = INITIAL_WORKSPACES.map(w => ({ ...w, user_id: currentUser?.id ?? w.user_id }));
}
restoreDirectory();

let simulate429Mode = false;

let quotaState: QuotaSnapshot = {
  model: 'gemini-2.5-flash',
  tier: 'Free Tier',
  rpm_used: 3,
  rpm_limit: 15,
  rpd_used: 24,
  rpd_limit: 1500,
  tpm_used: 18_400,
  tpm_limit: 250_000,
  cache_hit_rate: 0.34,
  last_429_at: null,
};

function syncWorkspaceDocCounts(onlyWorkspaceId?: string) {
  workspaces = workspaces.map((ws) => {
    if (onlyWorkspaceId && ws.id !== onlyWorkspaceId) return ws;
    return {
      ...ws,
      doc_count: documents.filter((d) => d.workspace_id === ws.id).length,
    };
  });
}

function makeFallbackPage(doc: DocumentItem, pageNumber: number): DocumentPageContent {
  return {
    document_id: doc.id,
    file_name: doc.original_filename,
    page_number: pageNumber,
    total_pages: Math.max(1, doc.page_count),
    course_header: `${doc.original_filename} · Indexed Academic Source`,
    section_title: `Page ${pageNumber} — Extracted Course Material`,
    quality_flag: doc.status === 'low_quality_warning' ? 'sparse' : 'ok',
    cleaned_text: `Extracted page ${pageNumber} of ${doc.original_filename}. Contains verified course definitions, derivations, and syllabus checkpoints indexed into ChromaDB with preserved page metadata.`,
    paragraphs: [
      {
        id: `${doc.id}_p${pageNumber}_1`,
        heading: `Section ${pageNumber}.1 — Core Syllabus Notes`,
        text: `This page from ${doc.original_filename} (Page ${pageNumber} of ${doc.page_count}) has been extracted via PyMuPDF with exact page numbering preserved and chunked into 900-character overlapping segments with 120-character overlap.`,
      },
      {
        id: `${doc.id}_p${pageNumber}_2`,
        heading: `Section ${pageNumber}.2 — Key Takeaways & Exam Reference`,
        text: `Highlight any sentence on this page to trigger the floating Explain, Summarise, or Key Points quick bar, or click any inline [1] citation chip in the chat panel to jump directly to the supporting paragraph.`,
      },
    ],
  };
}

function tokenize(input: string): string[] {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);
}

function retrieveMockChunks(
  workspaceId: string,
  activeDocs: DocumentItem[],
  question: string,
  selectedDocId?: string,
  selectedPage?: number
): { doc: DocumentItem; page: DocumentPageContent; paraId: string; excerpt: string; score: number }[] {
  const qTokens = tokenize(question);
  const candidates: {
    doc: DocumentItem;
    page: DocumentPageContent;
    paraId: string;
    excerpt: string;
    score: number;
  }[] = [];

  for (const doc of activeDocs) {
    if (doc.workspace_id !== workspaceId) continue;
    const pages = documentPages[doc.id] ?? [makeFallbackPage(doc, 1)];
    for (const page of pages) {
      const scope = doc.scope_range_json;
      if (scope && (page.page_number < (scope.page_start ?? 1) || page.page_number > (scope.page_end ?? Infinity))) continue;
      const stamp = segments.get(doc.id)?.[page.page_number - 1];
      if (stamp && scope && (stamp.start_sec >= (scope.end_sec ?? Infinity) || stamp.end_sec <= (scope.start_sec ?? 0))) continue;
      for (const para of page.paragraphs) {
        const hay = `${page.section_title} ${para.heading ?? ''} ${para.text} ${doc.original_filename}`.toLowerCase();
        let hits = 0;
        for (const t of qTokens) {
          if (hay.includes(t)) hits += 1;
        }
        let score = qTokens.length > 0 ? Math.min(0.97, 0.52 + (hits / Math.max(2, qTokens.length)) * 0.45) : 0.62;
        if (selectedDocId === doc.id && selectedPage === page.page_number) {
          score = Math.min(0.98, score + 0.25);
        }
        if (hits > 0 || (selectedDocId === doc.id && selectedPage === page.page_number)) {
          candidates.push({
            doc,
            page,
            paraId: para.id,
            excerpt: para.text,
            score: Number(score.toFixed(2)),
          });
        }
      }
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  const deduped: typeof candidates = [];
  const seen = new Set<string>();
  for (const c of candidates) {
    const key = `${c.doc.id}:${c.page.page_number}`;
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(c);
    }
    if (deduped.length >= 3) break;
  }
  return deduped;
}

export const mockAdapter = {
  setSimulate429(enabled: boolean) {
    simulate429Mode = enabled;
  },

  getSimulate429(): boolean {
    return simulate429Mode;
  },

  async register(email: string, full_name: string, _password: string): Promise<AuthResponse> {
    await delay(260);
    currentUser = {
      id: `usr_${Date.now()}`,
      email: email.trim(),
      full_name: full_name.trim() || 'CampusDocs Student',
      department: 'Computer Science & Engineering',
      semester: 'Semester 7 · B.Tech',
      created_at: new Date().toISOString(),
    };
    restoreDirectory();
    return { user: currentUser, access_token: 'mock_jwt_campusdocs_demo' };
  },

  async login(email: string, _password: string): Promise<AuthResponse> {
    await delay(240);
    if (email.toLowerCase() === DEMO_USER.email.toLowerCase()) {
      currentUser = { ...DEMO_USER };
    } else {
      currentUser = {
        ...DEMO_USER,
        id: 'mock_' + email.trim().toLowerCase(),
        email: email.trim(),
        full_name: email.split('@')[0].replace(/[._]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      };
    }
    restoreDirectory();
    return { user: currentUser, access_token: 'mock_jwt_campusdocs_demo' };
  },

  async logout(): Promise<void> {
    await delay(100);
    currentUser = null;
  },

  async me(): Promise<User> {
    await delay(80);
    if (!currentUser) {
      throw new CampusDocsApiError(
        { code: 'AUTH_UNAUTHORIZED', message: 'Please sign in to access your workspaces.' },
        401
      );
    }
    return { ...currentUser };
  },

  async updateProfile(patch: ProfilePatch): Promise<User> {
    if (!currentUser) throw new Error('Sign in first.');
    currentUser = { ...currentUser, ...patch };
    saveDirectory();
    return { ...currentUser };
  },

  async getHomeSummary(): Promise<HomeSummary> {
    const recent = workspaces.filter(w => w.last_opened_at)
      .sort((a, b) => Date.parse(b.last_opened_at!) - Date.parse(a.last_opened_at!) || a.id.localeCompare(b.id))
      .slice(0, 10).map(w => ({ ...w }));
    return { recent, counts: {
      pages: workspaces.length, spaces: spaces.length,
      files: documents.filter(d => workspaces.some(w => w.id === d.workspace_id)).length,
    } };
  },

  async getSpaces(): Promise<Space[]> {
    return spaces.map(s => ({ ...s })).sort((a, b) => a.sort_order - b.sort_order);
  },

  async getSpace(id: string): Promise<Space> {
    const space = spaces.find(s => s.id === id);
    if (!space) throw new Error('Space not found.');
    return { ...space };
  },

  async createSpace(patch: SpacePatch & { name: string }): Promise<Space> {
    const now = new Date().toISOString();
    const space: Space = {
      id: crypto.randomUUID(), user_id: currentUser?.id ?? DEMO_USER.id, description: '', icon: null,
      is_open: true, is_default: false, sort_order: spaces.length, home_workspace_id: null,
      created_at: now, updated_at: now, ...patch,
    };
    if (space.is_default) spaces.forEach(s => { s.is_default = false; });
    spaces.push(space);
    saveDirectory();
    return { ...space };
  },

  async updateSpace(id: string, patch: SpacePatch): Promise<Space> {
    const current = await this.getSpace(id);
    if (patch.home_workspace_id && requirePage(patch.home_workspace_id).space_id !== id) throw new Error('Choose a page in this space.');
    const updated = { ...current, ...patch, updated_at: new Date().toISOString() };
    spaces = spaces.map(s => s.id === id ? updated : patch.is_default ? { ...s, is_default: false } : s);
    saveDirectory();
    return updated;
  },

  async deleteSpace(id: string): Promise<void> {
    await this.getSpace(id);
    spaces = spaces.filter(s => s.id !== id);
    workspaces = workspaces.map(w => w.space_id === id ? { ...w, space_id: null, visibility: 'private' } : w);
    saveDirectory();
  },

  async touchWorkspace(id: string): Promise<Workspace> {
    const page = workspaces.find(w => w.id === id);
    if (!page) throw new Error('Page not found.');
    page.last_opened_at = new Date().toISOString();
    saveDirectory();
    return { ...page };
  },

  async duplicateWorkspace(id: string): Promise<Workspace> {
    const { name, subject_code, space_id, parent_id, description, page_type, due_at, properties_json,
      icon, cover_variant, use_custom_summary, custom_summary, ai_enabled } = requirePage(id);
    const copy = await this.createWorkspace({ name: name.slice(0, 153) + ' (copy)', subject_code,
      space_id, parent_id, description, page_type, due_at, properties_json: structuredClone(properties_json) });
    return this.updateWorkspace(copy.id, { icon, cover_variant, use_custom_summary, custom_summary, ai_enabled });
  },

  async downloadDocument(workspaceId: string, documentId: string): Promise<Blob> {
    requirePage(workspaceId);
    const file = uploads.get(documentId);
    if (file && documents.some(d => d.workspace_id === workspaceId && d.id === documentId)) return file;
    throw new Error('The original file is unavailable for this demo source.');
  },

  async exportMarkdown(id: string): Promise<Blob> {
    const page = workspaces.find(w => w.id === id);
    if (!page) throw new Error('Page not found.');
    const text = conversations.filter(c => c.workspace_id === id)
      .flatMap(c => (messagesByConv[c.id] ?? []).map(m => m.content));
    return new Blob([['# ' + page.name, page.description, ...text].join('\n\n')], { type: 'text/markdown' });
  },

  async getFiles(filters: FileFilters): Promise<LibraryFile[]> {
    const result: LibraryFile[] = [];
    for (const doc of documents) {
      const workspace = workspaces.find(w => w.id === doc.workspace_id);
      if (!workspace) continue;
      if (filters.source_type && filters.source_type !== 'all' && filters.source_type !== (doc.source_type ?? 'pdf')) continue;
      const day = doc.created_at.slice(0, 10);
      if ((filters.from_date && day < filters.from_date) || (filters.to_date && day > filters.to_date)) continue;
      const status = ['pending', 'extracting', 'indexing'].includes(doc.status) ? 'processing'
        : doc.status === 'low_quality_warning' ? 'ready' : doc.status;
      if (filters.status && filters.status !== 'all' && filters.status !== status) continue;
      if (filters.q && !(doc.original_filename + ' ' + workspace.name).toLowerCase().includes(filters.q.toLowerCase())) continue;
      result.push({ ...doc, workspace_name: workspace.name, display_name: doc.display_name ?? null, source_type: doc.source_type ?? 'pdf', source_url: doc.source_url ?? null });
    }
    return result;
  },

  async getWorkspaces(): Promise<Workspace[]> {
    await delay(100);
    if (!workspaces.length) await this.createWorkspace({ name: 'General Coursework', subject_code: 'STUDY101' });
    return workspaces.map((w) => ({ ...w }));
  },

  async createWorkspace(payload: NewPage): Promise<Workspace> {
    await delay(180);
    const now = new Date().toISOString();
    validateLocation(payload.space_id, payload.parent_id);
    const siblings = workspaces.filter(w => (w.parent_id ?? null) === (payload.parent_id ?? null)
      && (w.space_id ?? null) === (payload.space_id ?? null));
    const icons: Workspace['icon'][] = ['scroll', 'satellite', 'rocket', 'matrix', 'clapper', 'circuit', 'waveform', 'sigma'];
    const ws: Workspace = {
      ...payload,
      is_starred: false, is_locked: false, ai_enabled: true,
      sort_order: payload.sort_order ?? siblings.length, visibility: payload.space_id ? 'space' : 'private',
      id: crypto.randomUUID(),
      user_id: currentUser?.id ?? DEMO_USER.id,
      name: payload.name.trim(),
      subject_code: payload.subject_code.trim().toUpperCase() || 'SUB101',
      description: payload.description?.trim() || 'Subject-specific academic workspace.',
      doc_count: 0,
      max_docs: 50,
      icon: icons[workspaces.length % icons.length],
      is_featured: false,
      created_at: now,
      updated_at: now,
    };
    workspaces = [ws, ...workspaces];
    saveDirectory();
    return { ...ws };
  },

  async updateWorkspace(
    workspaceId: string,
    payload: Partial<Workspace>
  ): Promise<Workspace> {
    await delay(140);
    const idx = workspaces.findIndex((w) => w.id === workspaceId);
    if (idx === -1) {
      throw new CampusDocsApiError({ code: 'WORKSPACE_FORBIDDEN', message: 'Workspace not found.' }, 404);
    }
    const previous = workspaces[idx];
    if (Object.keys(payload).some(key => !['is_locked', 'is_starred'].includes(key))) writable(workspaceId);
    const moving = 'space_id' in payload || 'parent_id' in payload || 'sort_order' in payload;
    const descendants = new Set([workspaceId]);
    if (moving) {
      const next = { ...previous, ...payload };
      validateLocation(next.space_id, next.parent_id);
      for (const id of descendants) {
        for (const page of workspaces) if (page.parent_id === id) descendants.add(page.id);
      }
      if (payload.parent_id && descendants.has(payload.parent_id)) throw new Error('Cannot nest a page under itself.');
    }
    workspaces[idx] = {
      ...workspaces[idx],
      ...payload,
      updated_at: new Date().toISOString(),
    };
    if (moving) {
      const page = workspaces[idx];
      for (const item of workspaces) {
        if (descendants.has(item.id)) {
          item.space_id = page.space_id;
          item.visibility = page.space_id ? 'space' : 'private';
        }
      }
      const siblings = workspaces.filter(w => w.id !== page.id && (w.space_id ?? null) === (page.space_id ?? null)
        && (w.parent_id ?? null) === (page.parent_id ?? null)).sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
      siblings.splice(payload.sort_order ?? siblings.length, 0, page);
      siblings.forEach((p, i) => { p.sort_order = i; });
    }
    saveDirectory();
    return { ...workspaces[idx] };
  },

  async uploadWorkspaceCover(workspaceId: string, file: File): Promise<{ cover_image_url: string }> {
    writable(workspaceId);
    await delay(160);
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ''));
      reader.onerror = () => reject(new Error('Failed to read cover image file.'));
      reader.readAsDataURL(file);
    });
    const idx = workspaces.findIndex((w) => w.id === workspaceId);
    if (idx !== -1) {
      workspaces[idx] = {
        ...workspaces[idx],
        cover_image_url: dataUrl,
        updated_at: new Date().toISOString(),
      };
    }
    return { cover_image_url: dataUrl };
  },

  async deleteWorkspace(workspaceId: string): Promise<void> {
    writable(workspaceId);
    await delay(160);
    workspaces = workspaces.filter(w => w.id !== workspaceId).map(w => w.parent_id === workspaceId ? { ...w, parent_id: null } : w);
    spaces = spaces.map(s => s.home_workspace_id === workspaceId ? { ...s, home_workspace_id: null } : s);
    saveDirectory();
    documents = documents.filter((d) => d.workspace_id !== workspaceId);
    conversations = conversations.filter((c) => c.workspace_id !== workspaceId);
    mediaArtifacts = mediaArtifacts.filter((m) => m.workspace_id !== workspaceId);
  },

  async getDocuments(workspaceId: string): Promise<DocumentItem[]> {
    await delay(90);
    return documents
      .filter((d) => d.workspace_id === workspaceId)
      .map((d) => ({ ...d }));
  },

  async uploadDocuments(
    workspaceId: string,
    files: File[],
    simulatedFailureCode?: DocumentErrorCode | null
  ): Promise<UploadResponse> {
    writable(workspaceId);
    await delay(240);
    const wsDocs = documents.filter((d) => d.workspace_id === workspaceId);
    let count = wsDocs.length;
    const uploaded: DocumentItem[] = [];
    const rejected: UploadRejection[] = [];

    for (const file of files) {
      if (simulatedFailureCode) {
        const failedMessages: Record<DocumentErrorCode, string> = {
          INVALID_TEXT: 'Use a UTF-8 text file without binary data.',
          TEXT_EMPTY: 'The text file has no content.',
          TEXT_EXTRACTION_FAILED: 'Could not read this text file.',
          PDF_ENCRYPTED: 'This PDF is password-protected. Please upload an unlocked copy.',
          PDF_SCANNED_NO_TEXT:
            'Image-only scanned PDF detected (0 selectable text characters). OCR is not enabled in MVP.',
          PDF_EMPTY: 'The uploaded PDF contains 0 extractable pages or is empty.',
          UNSUPPORTED_FILE_TYPE: 'Choose a PDF, TXT or Markdown file.',
          FILE_TOO_LARGE: 'File exceeds the 25 MB maximum upload size per file.',
          WORKSPACE_LIMIT_REACHED: 'Workspace limit of 50 files reached.',
        };
        const failedDoc: DocumentItem = {
          id: `doc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          workspace_id: workspaceId,
          original_filename: file.name,
          file_size_bytes: Math.max(1024, file.size),
          page_count: simulatedFailureCode === 'PDF_EMPTY' ? 0 : 8,
          status: 'failed',
          is_selected: false,
          error_code: simulatedFailureCode,
          error_message: failedMessages[simulatedFailureCode],
          chunk_count: 0,
          created_at: new Date().toISOString(),
          indexed_at: null,
        };
        documents = [failedDoc, ...documents];
        rejected.push({
          filename: file.name,
          error_code: simulatedFailureCode,
          error_message: failedMessages[simulatedFailureCode],
        });
        count += 1;
        continue;
      }

      const check = validateUploadCandidate(file, count);
      if (!check.valid && check.errorCode && check.errorMessage) {
        rejected.push({
          filename: file.name,
          error_code: check.errorCode,
          error_message: check.errorMessage,
        });
        continue;
      }

      const docId = `doc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const extension = file.name.split('.').pop()?.toLowerCase();
      const sourceType = extension === 'md' ? 'markdown' : extension === 'txt' ? 'text' : 'pdf';
      let pages: DocumentPageContent[] | undefined;
      if (sourceType !== 'pdf') {
        try {
          const data = await file.arrayBuffer();
          if (new TextDecoder().decode(data.slice(0, 1024)).trimStart().startsWith('%PDF-')) {
            rejected.push({ filename: file.name, error_code: 'UNSUPPORTED_FILE_TYPE', error_message: 'Use the PDF extension for PDF files.' });
            continue;
          }
          pages = textPages(data, docId, file.name);
        } catch {
          rejected.push({ filename: file.name, error_code: 'INVALID_TEXT', error_message: 'Choose UTF-8 text without binary data.' });
          continue;
        }
        if (!pages.length) {
          rejected.push({ filename: file.name, error_code: 'TEXT_EMPTY', error_message: 'The text file has no content.' });
          continue;
        }
      }
      const estimatedPages = pages?.length ?? Math.max(4, Math.min(36, Math.round(file.size / 140_000) || 10));
      const newDoc: DocumentItem = {
        id: docId,
        workspace_id: workspaceId,
        source_type: sourceType,
        original_filename: file.name,
        file_size_bytes: file.size,
        page_count: estimatedPages,
        status: 'pending',
        indexing_progress: 10,
        is_selected: true,
        error_code: null,
        error_message: null,
        chunk_count: 0,
        created_at: new Date().toISOString(),
        indexed_at: null,
      };
      uploads.set(docId, file);
      documents = [newDoc, ...documents];
      documentPages[docId] = pages ?? Array.from({ length: Math.min(4, estimatedPages) }, (_, i) =>
        makeFallbackPage(newDoc, i + 1)
      );
      uploaded.push({ ...newDoc });
      count += 1;

      // Simulate background PyMuPDF extraction -> Sentence Transformers + ChromaDB indexing
      setTimeout(() => {
        documents = documents.map((d) =>
          d.id === docId ? { ...d, status: 'extracting', indexing_progress: 38 } : d
        );
      }, 900);
      setTimeout(() => {
        documents = documents.map((d) =>
          d.id === docId ? { ...d, status: 'indexing', indexing_progress: 72 } : d
        );
      }, 1900);
      setTimeout(() => {
        documents = documents.map((d) =>
          d.id === docId
            ? {
                ...d,
                status: 'ready',
                indexing_progress: 100,
                chunk_count: estimatedPages * 4,
                indexed_at: new Date().toISOString(),
              }
            : d
        );
      }, 3100);
    }

    syncWorkspaceDocCounts();
    return { uploaded, rejected };
  },

  async importSource(wid: string, url: string, transcript?: string): Promise<DocumentItem> {
    writable(wid);
    const { doc, segments: lines } = demoImport(wid, url, transcript);
    const content = lines.length ? lines.map(s => s.text) : ['Demo link saved. Connect the live API to read this article.'];
    documentPages[doc.id] = content.map((text, i) => ({
      ...makeFallbackPage(doc, i + 1), cleaned_text: text, paragraphs: [{ id: doc.id + '_' + i, text }],
    }));
    documents.unshift(doc);
    segments.set(doc.id, lines);
    syncWorkspaceDocCounts(wid);
    return { ...doc };
  },

  async updateSource(wid: string, did: string, patch: SourcePatch): Promise<DocumentItem> {
    writable(wid);
    const doc = requireSource(wid, did);
    Object.assign(doc, patch);
    queryCache.clear();
    return { ...doc };
  },

  async reprocessSource(wid: string, did: string): Promise<DocumentItem> {
    writable(wid);
    const doc = requireSource(wid, did);
    doc.indexed_at = new Date().toISOString();
    queryCache.clear();
    return { ...doc };
  },

  async getSegments(wid: string, did: string): Promise<SourceSegment[]> {
    requireSource(wid, did);
    return structuredClone(segments.get(did) ?? []);
  },

  async updateSegment(wid: string, did: string, id: string, text: string): Promise<SourceSegment[]> {
    writable(wid);
    const rows = (await this.getSegments(wid, did)).filter(s => s.segment_kind === 'transcript');
    const row = rows.find(r => r.id === id);
    if (!row || !text.trim()) throw new Error('Provide transcript text.');
    row.text = text.trim();
    const page = documentPages[did][row.sort_order];
    page.cleaned_text = page.paragraphs[0].text = row.text;
    segments.set(did, rows);
    queryCache.clear();
    return this.getSegments(wid, did);
  },

  async generateChapters(wid: string, did: string): Promise<SourceSegment[]> {
    writable(wid, true);
    const lines = (await this.getSegments(wid, did)).filter(s => s.segment_kind === 'transcript');
    if (!lines.length) throw new Error('A transcript is required.');
    const chapters = lines.filter((_, i) => i % 5 === 0).map((line, i) => ({
      ...line, id: crypto.randomUUID(), segment_kind: 'chapter' as const, sort_order: i,
      end_sec: lines[Math.min(i * 5 + 4, lines.length - 1)].end_sec,
      title: line.text.slice(0, 64), summary: line.text,
    }));
    segments.set(did, [...lines, ...chapters]);
    return this.getSegments(wid, did);
  },

  async toggleDocumentSelection(
    workspaceId: string,
    documentId: string,
    is_selected: boolean
  ): Promise<DocumentItem> {
    writable(workspaceId);
    await delay(60);
    const idx = documents.findIndex((d) => d.id === documentId && d.workspace_id === workspaceId);
    if (idx === -1) {
      throw new CampusDocsApiError({ code: 'WORKSPACE_FORBIDDEN', message: 'Document not found.' }, 404);
    }
    documents[idx] = { ...documents[idx], is_selected };
    return { ...documents[idx] };
  },

  async bulkSelectDocuments(workspaceId: string, is_selected: boolean): Promise<DocumentItem[]> {
    writable(workspaceId);
    await delay(80);
    documents = documents.map((d) =>
      d.workspace_id === workspaceId && (d.status === 'ready' || d.status === 'low_quality_warning')
        ? { ...d, is_selected }
        : d
    );
    return documents.filter((d) => d.workspace_id === workspaceId).map((d) => ({ ...d }));
  },

  async getDocumentPage(
    workspaceId: string,
    documentId: string,
    pageNumber: number
  ): Promise<DocumentPageContent> {
    await delay(40);
    const doc = documents.find((d) => d.id === documentId && d.workspace_id === workspaceId);
    if (!doc) {
      throw new CampusDocsApiError({ code: 'WORKSPACE_FORBIDDEN', message: 'Document not found.' }, 404);
    }
    const pages = documentPages[documentId] ?? [];
    const exact = pages.find((p) => p.page_number === pageNumber);
    if (exact) return structuredClone(exact);
    return makeFallbackPage(doc, Math.max(1, Math.min(pageNumber, Math.max(1, doc.page_count))));
  },

  async deleteDocument(workspaceId: string, documentId: string): Promise<void> {
    writable(workspaceId);
    await delay(160);
    documents = documents.filter((d) => !(d.id === documentId && d.workspace_id === workspaceId));
    segments.delete(documentId);
    uploads.delete(documentId);
    delete documentPages[documentId];
    syncWorkspaceDocCounts();
  },

  async getConversations(workspaceId: string): Promise<Conversation[]> {
    await delay(70);
    return conversations
      .filter((c) => c.workspace_id === workspaceId)
      .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
      .map((c) => ({ ...c }));
  },

  async createConversation(workspaceId: string, title?: string): Promise<Conversation> {
    writable(workspaceId);
    await delay(100);
    const now = new Date().toISOString();
    const conv: Conversation = {
      id: `conv_${Date.now()}`,
      workspace_id: workspaceId,
      title: title?.trim() || 'New Study Conversation',
      created_at: now,
      updated_at: now,
    };
    conversations = [conv, ...conversations];
    messagesByConv[conv.id] = [];
    return { ...conv };
  },

  async updateConversation(workspaceId: string, id: string, patch: ConversationUpdate): Promise<Conversation> {
    writable(workspaceId);
    const row = conversations.find(c => c.workspace_id === workspaceId && c.id === id);
    if (!row) throw new Error('Conversation not found.');
    Object.assign(row, patch, { updated_at: new Date().toISOString() });
    return { ...row };
  },

  async deleteConversation(workspaceId: string, conversationId: string): Promise<void> {
    writable(workspaceId);
    await delay(100);
    conversations = conversations.filter(
      (c) => !(c.id === conversationId && c.workspace_id === workspaceId)
    );
    delete messagesByConv[conversationId];
  },

  async getMessages(workspaceId: string, conversationId: string): Promise<Message[]> {
    await delay(60);
    const conv = conversations.find((c) => c.id === conversationId && c.workspace_id === workspaceId);
    if (!conv) return [];
    return structuredClone(messagesByConv[conversationId] ?? []);
  },

  async queryConversation(
    workspaceId: string,
    conversationId: string,
    payload: QueryRequest
  ): Promise<QueryResponse> {
    writable(workspaceId, true);
    const wsDocs = documents.filter((d) => d.workspace_id === workspaceId);
    const activeCount = countActiveSelectedSources(wsDocs);

    if (activeCount === 0) {
      throw new CampusDocsApiError(
        {
          code: 'NO_ACTIVE_SOURCES',
          message:
            'No active sources are selected in this workspace. Check at least one indexed source to run a grounded query.',
        },
        400
      );
    }

    if (simulate429Mode) {
      await delay(300);
      quotaState = {
        ...quotaState,
        rpm_used: quotaState.rpm_limit,
        last_429_at: new Date().toISOString(),
      };
      throw new CampusDocsApiError(
        {
          code: 'GEMINI_RATE_LIMITED',
          message:
            'Gemini Free-Tier rate limit reached (15 RPM). Cooling down before retrying automatically.',
          details: { retry_after_seconds: 12 },
        },
        429
      );
    }

    const activeDocs = wsDocs.filter(
      (d) => d.is_selected && (d.status === 'ready' || d.status === 'low_quality_warning')
    );

    const cacheKey = buildQueryCacheKey(
      workspaceId,
      activeDocs.map((d) => d.id),
      payload.selected_context
        ? `${payload.selected_context.action}:${payload.selected_context.excerpt}:${payload.question}`
        : payload.question
    );

    const nowUser = new Date().toISOString();
    const userMsg: Message = {
      id: `msg_u_${Date.now()}`,
      conversation_id: conversationId,
      role: 'user',
      input_mode: payload.input_mode,
      content: payload.question,
      citations: [],
      insufficient_evidence: false,
      created_at: nowUser,
    };

    await delay(520);

    let answerText = '';
    let citations: Citation[] = [];
    let insufficient = false;
    let wasCached = false;

    const cachedEntry = queryCache.get(cacheKey);
    if (cachedEntry) {
      answerText = cachedEntry.answer;
      citations = cachedEntry.citations;
      insufficient = cachedEntry.insufficient;
      wasCached = true;
    } else if (isLikelyOutOfScopeQuery(payload.question)) {
      insufficient = true;
      citations = [];
      answerText =
        'Not covered in your selected workspace sources. CampusDocs searched your active subject sources and found insufficient evidence (similarity below threshold) to answer this question without speculating outside your uploaded notes.';
    } else {
      const hits = retrieveMockChunks(
        workspaceId,
        activeDocs,
        payload.selected_context
          ? `${payload.question} ${payload.selected_context.excerpt}`
          : payload.question,
        payload.selected_context?.document_id,
        payload.selected_context?.page_number
      );

      if (hits.length === 0) {
        insufficient = true;
        citations = [];
        answerText =
          'Not covered in your selected workspace sources. None of your currently checked sources contain sufficient passages matching this query. Try enabling additional workspace documents or asking about topics covered in your lecture notes.';
      } else {
        citations = hits.map((h, i) => ({
          index: i + 1,
          document_id: h.doc.id,
          file_name: h.doc.display_name || h.doc.original_filename,
          source_type: h.doc.source_type,
          start_sec: segments.get(h.doc.id)?.[h.page.page_number - 1]?.start_sec,
          end_sec: segments.get(h.doc.id)?.[h.page.page_number - 1]?.end_sec,
          page_number: h.page.page_number,
          chunk_id: `${h.doc.id}_p${h.page.page_number}_c${i}`,
          paragraph_id: h.paraId,
          excerpt: h.excerpt,
          score: h.score,
        }));

        if (payload.selected_context?.action === 'Summarise') {
          answerText = `Concise summary of the highlighted passage from ${payload.selected_context.file_name} (p. ${payload.selected_context.page_number}) [1]:\n\n${hits[0].excerpt} [1]${
            hits[1]
              ? `\n\nSupporting context from ${hits[1].doc.original_filename} (p. ${hits[1].page.page_number}) further clarifies that ${hits[1].excerpt.charAt(0).toLowerCase()}${hits[1].excerpt.slice(1)} [2]`
              : ''
          }`;
        } else if (payload.selected_context?.action === 'Key Points') {
          answerText = `Key exam takeaways grounded in ${hits[0].doc.original_filename} (p. ${hits[0].page.page_number}) [1]:\n\n• Core Concept: ${hits[0].page.section_title} — ${hits[0].excerpt.slice(0, 170)}... [1]${
            hits[1]
              ? `\n• Cross-Document Link: ${hits[1].doc.original_filename} (p. ${hits[1].page.page_number}) highlights ${hits[1].page.section_title} [2]`
              : ''
          }\n• Verification: Click any inline citation chip above to jump straight to the source paragraph in the source viewer.`;
        } else {
          answerText = `Grounded in your workspace sources\n\n${hits[0].excerpt} [1]${
            hits[1]
              ? `\n\nAdditionally, ${hits[1].doc.original_filename} (p. ${hits[1].page.page_number}) explains: ${hits[1].excerpt} [2]`
              : ''
          }${
            hits[2]
              ? `\n\nRelated checkpoint in ${hits[2].doc.original_filename} (p. ${hits[2].page.page_number}): ${hits[2].excerpt.slice(0, 160)}... [3]`
              : ''
          }`;
        }

        queryCache.set(cacheKey, { answer: answerText, citations, insufficient: false });
        quotaState = {
          ...quotaState,
          rpm_used: Math.min(quotaState.rpm_limit, quotaState.rpm_used + 1),
          rpd_used: quotaState.rpd_used + 1,
          tpm_used: quotaState.tpm_used + 1_180,
        };
      }
    }

    const assistantMsg: Message = {
      id: `msg_a_${Date.now() + 1}`,
      conversation_id: conversationId,
      role: 'assistant',
      input_mode: 'text',
      content: answerText,
      citations,
      insufficient_evidence: insufficient,
      cached: wasCached,
      helpful: null,
      audio_overview: null,
      created_at: new Date().toISOString(),
    };

    const existing = messagesByConv[conversationId] ?? [];
    messagesByConv[conversationId] = [...existing, userMsg, assistantMsg];

    conversations = conversations.map((c) => {
      if (c.id !== conversationId) return c;
      const shouldRename = c.title === 'New Study Conversation' && existing.length === 0;
      return {
        ...c,
        title: shouldRename ? payload.question.slice(0, 44) : c.title,
        updated_at: assistantMsg.created_at,
      };
    });

    return {
      user_message: userMsg,
      assistant_message: assistantMsg,
      cached: wasCached,
    };
  },

  async generateWorkspaceOverview(workspaceId: string, focus: string): Promise<AudioOverviewPayload> {
    writable(workspaceId, true);
    const sources = documents.filter(d => d.workspace_id === workspaceId && d.is_selected &&
      (d.status === 'ready' || d.status === 'low_quality_warning'));
    if (!sources.length) throw new Error('Select at least one indexed source.');
    const names = sources.slice(0, 3).map(d => d.original_filename.replace(/\.pdf$/i, '').replace(/_/g, ' '));
    return {
      artifact_id: `demo_${Date.now()}`,
      message_id: null,
      script_text: `Demo audio overview. You selected ${sources.length} sources, including ${names.join(', ')}. ${focus ? 'Topic: ' + focus + '.' : ''} Connect to the live API to hear a summary of these documents.`,
      duration_estimate_sec: 12,
      source_count: sources.length,
      cached: false,
      created_at: new Date().toISOString(),
    };
  },

  async generateAudioOverview(
    workspaceId: string,
    messageId: string
  ): Promise<AudioOverviewPayload> {
    writable(workspaceId, true);
    await delay(360);
    let targetMsg: Message | undefined;
    for (const convId of Object.keys(messagesByConv)) {
      const found = messagesByConv[convId].find((m) => m.id === messageId);
      if (found) {
        targetMsg = found;
        break;
      }
    }
    if (targetMsg?.audio_overview) {
      return { ...targetMsg.audio_overview, cached: true };
    }

    const cleanBody = (targetMsg?.content ?? 'Summary of your workspace notes.')
      .replace(/\[\d+\]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    const uniqueFiles = new Set((targetMsg?.citations ?? []).map((c) => c.file_name));
    const scriptText = `CampusDocs Audio Overview. ${cleanBody.slice(0, 340)}${
      uniqueFiles.size > 0
        ? ` Verified across ${uniqueFiles.size} workspace ${uniqueFiles.size === 1 ? 'source' : 'sources'}.`
        : ''
    }`;

    const payload: AudioOverviewPayload = {
      artifact_id: `aud_${Date.now()}`,
      message_id: messageId,
      script_text: scriptText,
      duration_estimate_sec: Math.max(24, Math.min(75, Math.round(scriptText.split(' ').length / 2.4))),
      source_count: Math.max(1, uniqueFiles.size),
      cached: false,
      created_at: new Date().toISOString(),
    };

    if (targetMsg) {
      targetMsg.audio_overview = payload;
    }
    void workspaceId;
    return payload;
  },

  async getMediaArtifacts(workspaceId: string): Promise<MediaArtifact[]> {
    await delay(70);
    return mediaArtifacts
      .filter((a) => a.workspace_id === workspaceId)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .map((a) => structuredClone(a));
  },

  async createExplainerVideo(
    workspaceId: string,
    topic: string,
    messageId?: string | null
  ): Promise<MediaArtifact> {
    writable(workspaceId, true);
    await delay(200);
    const wsDocs = documents.filter(
      (d) =>
        d.workspace_id === workspaceId &&
        d.is_selected &&
        (d.status === 'ready' || d.status === 'low_quality_warning')
    );

    if (wsDocs.length === 0) {
      throw new CampusDocsApiError(
        {
          code: 'NO_ACTIVE_SOURCES',
          message: 'Select at least one indexed source before generating a source-grounded explainer video.',
        },
        400
      );
    }

    const hits = retrieveMockChunks(workspaceId, wsDocs, topic);
    const primary = hits[0] ?? {
      doc: wsDocs[0],
      page: (documentPages[wsDocs[0].id] ?? [makeFallbackPage(wsDocs[0], 1)])[0],
      paraId: 'p1',
      excerpt: `Core academic material extracted from ${wsDocs[0].original_filename}.`,
      score: 0.89,
    };
    const secondary = hits[1] ?? primary;

    const citations: Citation[] = (hits.length > 0 ? hits : [primary]).map((h, i) => ({
      index: i + 1,
      document_id: h.doc.id,
      file_name: h.doc.original_filename,
      page_number: h.page.page_number,
      chunk_id: `${h.doc.id}_p${h.page.page_number}_vid${i}`,
      excerpt: h.excerpt,
      score: h.score,
    }));

    const slides: StoryboardSlide[] = [
      {
        slide_number: 1,
        title: topic,
        subtitle: `Grounded Academic Explainer · ${primary.doc.original_filename}`,
        bullets: [
          `Primary Section: ${primary.page.section_title}`,
          primary.excerpt.slice(0, 125) + (primary.excerpt.length > 125 ? '…' : ''),
          `Source Reference: ${primary.doc.original_filename} (p. ${primary.page.page_number})`,
        ],
        caption: `Introduction grounded directly in ${primary.doc.original_filename}, page ${primary.page.page_number}.`,
        narration_script: `Welcome to your CampusDocs explainer on ${topic}. According to ${primary.doc.original_filename} page ${primary.page.page_number}, ${primary.excerpt}`,
        duration_sec: 22,
        cited_sources: [{ file_name: primary.doc.original_filename, page_number: primary.page.page_number }],
      },
      {
        slide_number: 2,
        title: 'Key Mechanism & Exam Distinctions',
        subtitle: secondary.page.section_title,
        bullets: [
          secondary.excerpt.slice(0, 130) + (secondary.excerpt.length > 130 ? '…' : ''),
          'Verified strictly against selected workspace chunks (top-k semantic retrieval)',
          'Zero external general-knowledge speculation added',
        ],
        caption: `Detailed mechanism synthesized from ${secondary.doc.original_filename}, page ${secondary.page.page_number}.`,
        narration_script: `Next, let's examine the core mechanism from ${secondary.doc.original_filename} page ${secondary.page.page_number}. ${secondary.excerpt}`,
        duration_sec: 24,
        cited_sources: [{ file_name: secondary.doc.original_filename, page_number: secondary.page.page_number }],
      },
      {
        slide_number: 3,
        title: 'Source Attribution Slide',
        subtitle: 'Verified Workspace Provenance',
        bullets: citations.map(
          (c) => `[${c.index}] ${c.file_name} — Page ${c.page_number} (Similarity ${(c.score * 100).toFixed(0)}%)`
        ),
        caption: 'All slides, narration scripts, and captions verified by CampusDocs CitationValidator.',
        narration_script: `This concludes your revision explainer on ${topic}. All facts were verified directly against ${citations
          .map((c) => `${c.file_name} page ${c.page_number}`)
          .join(' and ')}.`,
        duration_sec: 18,
        is_attribution_slide: true,
        cited_sources: citations.map((c) => ({ file_name: c.file_name, page_number: c.page_number })),
      },
    ];

    const artifactId = `vid_${Date.now()}`;
    const artifact: MediaArtifact = {
      id: artifactId,
      workspace_id: workspaceId,
      message_id: messageId ?? null,
      artifact_type: 'explainer_video',
      topic: topic.trim(),
      status: 'generating',
      pipeline_step: 'storyboard',
      duration_seconds: slides.reduce((sum, s) => sum + s.duration_sec, 0),
      citations,
      storyboard: slides,
      download_url: null,
      error_message: null,
      created_at: new Date().toISOString(),
    };

    mediaArtifacts = [artifact, ...mediaArtifacts];

    // 4-step pipeline progression: Storyboard -> Slides -> Narration -> FFmpeg MP4 -> ready
    setTimeout(() => {
      mediaArtifacts = mediaArtifacts.map((a) =>
        a.id === artifactId ? { ...a, pipeline_step: 'slides' } : a
      );
    }, 900);
    setTimeout(() => {
      mediaArtifacts = mediaArtifacts.map((a) =>
        a.id === artifactId ? { ...a, pipeline_step: 'narration' } : a
      );
    }, 1800);
    setTimeout(() => {
      mediaArtifacts = mediaArtifacts.map((a) =>
        a.id === artifactId ? { ...a, pipeline_step: 'ffmpeg_mp4' } : a
      );
    }, 2700);
    setTimeout(() => {
      mediaArtifacts = mediaArtifacts.map((a) =>
        a.id === artifactId
          ? { ...a, status: 'ready', pipeline_step: 'done', download_url: '#mock-mp4' }
          : a
      );
    }, 3600);

    return structuredClone(artifact);
  },

  async getMediaArtifact(workspaceId: string, artifactId: string): Promise<MediaArtifact> {
    await delay(50);
    const found = mediaArtifacts.find((a) => a.id === artifactId && a.workspace_id === workspaceId);
    if (!found) {
      throw new CampusDocsApiError({ code: 'WORKSPACE_FORBIDDEN', message: 'Artifact not found.' }, 404);
    }
    return structuredClone(found);
  },

  async getHealth(): Promise<HealthStatus> {
    await delay(50);
    return {
      status: 'ok',
      db: 'mock',
      chroma: 'mock',
      ffmpeg: 'simulated',
      gemini_configured: true,
      mode: 'mock',
    };
  },

  async getQuota(): Promise<QuotaSnapshot> {
    await delay(50);
    return { ...quotaState };
  },
};
