import type { SearchHit } from './api/expansionTypes';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiClient, getAuthToken } from './api/client';
import {
  CampusDocsApiError,
  type Citation,
  type Conversation,
  type DocumentItem,
  type MediaArtifact,
  type Message,
  type QuerySelectedContext,
  type QuotaSnapshot,
  type ToastItem,
  type UploadRejection,
  type User,
  type Workspace,
  type Space,
  type ChatModelOption,
  type ConversationUpdate,
  type LibraryFile,
  type NewPage,
} from './types/api';
import type { WorkspaceCustomization } from './types/workspace';
import { savedStudyNote } from './utils/studyNote';
import { countActiveSelectedSources } from './utils/ragLogic';
import { useTheme } from './hooks/useTheme';
import { useAudioOverviews } from './hooks/useAudioOverviews';
import { useVoiceInput } from './hooks/useVoiceInput';
import { useDocumentPolling } from './hooks/useDocumentPolling';
import { WorkspaceNav } from './components/layout/WorkspaceNav';
import { WorkspaceActions, type WorkspaceActionsProps } from './components/layout/WorkspaceActions';
import { workspaceTree } from './components/layout/workspaceTree';
import { PageDetailsDialog } from './components/workspaces/PageDetailsDialog';
const FilesPage = lazy(() => import('./pages/FilesPage').then(module => ({ default: module.FilesPage })));
import { readLocation, viewPath, saveBlob, type View } from './utils/pageLocation';
import { ToastContainer } from './components/common/ToastContainer';
import { SettingsModal } from './components/common/SettingsModal';
import { CreateWorkspaceModal } from './components/common/CreateWorkspaceModal';
import { CustomizeWorkspaceModal } from './components/workspaces/CustomizeWorkspaceModal';
import { AddSourceDialog } from './components/documents/AddSourceDialog';
import { UploadDropzone } from './components/documents/UploadDropzone';
const StudioDrawer = lazy(() => import('./components/media/StudioDrawer').then(module => ({ default: module.StudioDrawer })));
import { AuthPage } from './pages/AuthPage';
const WorkspacePage = lazy(() => import('./pages/WorkspacePage').then(module => ({ default: module.WorkspacePage })));
const DocumentsManagerPage = lazy(() => import('./pages/DocumentsManagerPage').then(module => ({ default: module.DocumentsManagerPage })));
const WorkspacesHomePage = lazy(() => import('./pages/WorkspacesHomePage').then(module => ({ default: module.WorkspacesHomePage })));
import type { SavedStudyNote } from './components/notebook/NotebookStudioPanel';
const NotebookStudioSection = lazy(() => import('./components/notebook/NotebookStudioSection').then(module => ({ default: module.NotebookStudioSection })));

const PublicPage = lazy(() => import('./pages/PublicPage').then(m => ({ default: m.PublicPage })));
const CalendarPage = lazy(() => import('./pages/CalendarPage').then(m => ({ default: m.CalendarPage })));
const CanvasPage = lazy(() => import('./pages/CanvasPage').then(m => ({ default: m.CanvasPage })));
const ChannelsPage = lazy(() => import('./pages/ChannelsPage').then(m => ({ default: m.ChannelsPage })));
const SearchPalette = lazy(() => import('./components/community/SearchPalette').then(m => ({ default: m.SearchPalette })));
const NotificationsPanel = lazy(() => import('./components/community/NotificationsPanel').then(m => ({ default: m.NotificationsPanel })));
const ShareDialog = lazy(() => import('./components/community/ShareDialog').then(m => ({ default: m.ShareDialog })));
const StudyToolsDrawer = lazy(() => import('./components/study/StudyToolsDrawer').then(m => ({ default: m.StudyToolsDrawer })));
const loadingView = <div role="status" className="ui-page">Opening workspace…</div>;

export default function App() {
  const { theme, setTheme, toggleTheme } = useTheme();

  const [user, setUser] = useState<User | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [activeView, setActiveView] = useState<View>('home');
  const [messageTarget, setMessageTarget] = useState<string>();
  const [studyTarget, setStudyTarget] = useState<{ tab: 'home'|'notes'|'flashcards'|'quiz'|'slides'; id?: string; cardId?: string }>({ tab: 'home' });
  const [overlay, setOverlay] = useState<"search" | "notifications" | "share" | null>(null);
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [createTarget, setCreateTarget] = useState<Pick<NewPage, 'space_id'|'parent_id'|'page_type'>>({});
  const [pageDialog, setPageDialog] = useState<'due' | 'properties' | 'move' | 'delete' | null>(null);
  const directoryVersion = useRef(0);
  const session = useRef(0);
  const [bootError, setBootError] = useState('');

  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null);
  const [notesByWorkspace, setNotesByWorkspace] = useState<Record<string, SavedStudyNote[]>>({});
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const selectedSources = documents
    .filter(doc => doc.is_selected && (doc.status === 'ready' || doc.status === 'low_quality_warning'))
    .map(doc => JSON.stringify([doc.id, doc.scope_range_json, doc.display_name, doc.indexed_at])).sort().join(',');
  const audioPlayer = useAudioOverviews(
    user?.id, activeWorkspaceId, activeConversationId, selectedSources,
    activeView === 'notebook' || activeView === 'study' || activeView === 'workspace', setMessages
  );
  const [mediaArtifacts, setMediaArtifacts] = useState<MediaArtifact[]>([]);
  const [quota, setQuota] = useState<QuotaSnapshot | null>(null);

  const [activeDocumentId, setActiveDocumentId] = useState<string | null>(null);
  const [activePageNumber, setActivePageNumber] = useState(1);
  const [highlightedCitation, setHighlightedCitation] = useState<Citation | null>(null);

  const [composerValue, setComposerValue] = useState('');
  const streamRequest = useRef<AbortController | null>(null);
  const [chatModels, setChatModels] = useState<ChatModelOption[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [sourceTarget, setSourceTarget] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [studioPrefillTopic, setStudioPrefillTopic] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [createWsOpen, setCreateWsOpen] = useState(false);
  const [customizeModal, setCustomizeModal] = useState<{
    workspace: Workspace;
    focusTitle: boolean;
  } | null>(null);
  const [notebookSplitPdfInit, setNotebookSplitPdfInit] = useState(false);

  const [autoSpeakVoice, setAutoSpeakVoice] = useState(true);
  const [simulate429, setSimulate429] = useState(false);
  const [rateLimitBanner, setRateLimitBanner] = useState<{
    message: string;
    countdown: number;
  } | null>(null);

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const pendingRetryRef = useRef<{ question: string; mode: 'text' | 'voice' } | null>(null);
  const toggleQueueRef = useRef<Map<string, Promise<void>>>(new Map());
  const navigation = useRef(0);

  const addToast = useCallback(
    (message: string, tone: ToastItem['tone'] = 'success') => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshQuota = useCallback(async () => {
    try {
      const version = session.current;
      const q = await apiClient.getQuota();
      if (version === session.current) setQuota(q);
    } catch {
      // Ignore transient quota poll errors
    }
  }, []);

  const loadWorkspaceData = useCallback(
    async (workspaceId: string, locked = false) => {
      streamRequest.current?.abort();
      setIsSubmitting(false);
      const version = ++navigation.current;
      setComposerValue('');
      setStudioPrefillTopic('');
      setActiveDocumentId(null);
      setRateLimitBanner(null);
      pendingRetryRef.current = null;
      setMessages([]);
      setActiveConversationId(null);
      setConversations([]);
      setDocuments([]);
      setMediaArtifacts([]);
      const [docs, convs, media, notes] = await Promise.all([
        apiClient.getDocuments(workspaceId),
        apiClient.getConversations(workspaceId),
        apiClient.getMediaArtifacts(workspaceId),
        apiClient.listNotes(workspaceId).catch(() => {
          if (version === navigation.current) addToast('Notes could not load. Open the study library to retry.', 'warning');
          return [];
        }),
      ]);

      if (version !== navigation.current) return;
      setDocuments(docs);
      setConversations(convs);
      setMediaArtifacts(media);
      setNotesByWorkspace(prev => ({ ...prev, [workspaceId]: notes.map(savedStudyNote) }));
      setHighlightedCitation(null);

      const firstUsable = docs.find(
        (d) => d.status === 'ready' || d.status === 'low_quality_warning'
      );
      setActiveDocumentId(firstUsable?.id ?? null);
      setActivePageNumber(1);

      if (convs.length > 0) {
        const firstConv = convs[0];
        setActiveConversationId(firstConv.id);
        const msgs = await apiClient.getMessages(workspaceId, firstConv.id);
        if (version === navigation.current) setMessages(msgs);
      } else if (!locked) {
        const created = await apiClient.createConversation(workspaceId, 'New Study Conversation');
        if (version !== navigation.current) return;
        setConversations([created]);
        setActiveConversationId(created.id);
        setMessages([]);
      }
    },
    []
  );

  const refreshDirectory = useCallback(async () => {
    const version = ++directoryVersion.current;
    const [pages, groups] = await Promise.all([apiClient.getWorkspaces(), apiClient.getSpaces()]);
    if (version !== directoryVersion.current) return;
    setWorkspaces(pages);
    setSpaces(groups);
    return pages;
  }, []);

  const openDirectory = useCallback(async (account: User) => {
    const pages = await refreshDirectory();
    if (!pages?.length) return;
    const route = readLocation(new URL(window.location.href), true);
    const requested = pages.find(page => page.id === route.id);
    const current = requested ?? pages.find(page => page.id === 'ws_cn_cs302') ?? pages[0];
    const missing = route.id && !requested;
    if (missing) addToast('This page is unavailable for this account.', 'warning');
    const view = missing ? 'home' : route.view === 'notebook' && current.page_type === 'canvas' ? 'canvas' : route.view;
    window.history.replaceState(null, '', viewPath(view, current.id));
    setUser(account);
    setBootError('');
    setActiveWorkspaceId(current.id);
    setActiveView(view);
    await Promise.all([loadWorkspaceData(current.id, current.is_locked), refreshQuota()]);
  }, [addToast, loadWorkspaceData, refreshDirectory, refreshQuota]);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        if (window.location.pathname.startsWith('/public/p/')) return;
        if (new URLSearchParams(location.search).get('view') === 'auth') return;
        if (!apiClient.isMockMode && !getAuthToken()) return;
        const me = await apiClient.me();
        if (active) await openDirectory(me);
      } catch (cause) {
        if (active && !(cause instanceof CampusDocsApiError && cause.status === 401)) {
          setBootError(cause instanceof Error ? cause.message : 'Could not open your workspaces.');
        }
      } finally {
        if (active) setAuthChecking(false);
      }
    }
    void init();
    return () => { active = false; directoryVersion.current++; };
  }, [openDirectory]);

  const handleAuthenticated = async (account: User) => {
    await openDirectory(account);
    addToast('Signed in as ' + account.full_name);
  };

  const handleLogout = async () => {
    audioPlayer.stop();
    streamRequest.current?.abort();
    navigation.current++;
    directoryVersion.current++;
    session.current++;
    setMessages([]);
    setDocuments([]);
    setConversations([]);
    setMediaArtifacts([]);
    setWorkspaces([]);
    setSpaces([]);
    setNotesByWorkspace({});
    setQuota(null);
    setActiveWorkspaceId(null);
    setActiveConversationId(null);
    setOverlay(null);
    setUser(null);
    setBootError('');
    setActiveView('home');
    setStudioOpen(false);
    setSettingsOpen(false);
    setUploadOpen(false);
    setSourceTarget(null);
    setPageDialog(null);
    setCreateWsOpen(false);
    setCustomizeModal(null);
    setCreateTarget({});
    setStudioPrefillTopic('');
    setToasts([]);
    setRateLimitBanner(null);
    pendingRetryRef.current = null;
    window.history.replaceState(null, '', '/');
    try { await apiClient.logout(); } catch { /* Client always clears its local session. */ }
  };

  const activeWorkspace = useMemo(
    () => workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0] ?? null,
    [workspaces, activeWorkspaceId]
  );

  const activeDocument = useMemo(
    () => documents.find((d) => d.id === activeDocumentId) ?? null,
    [documents, activeDocumentId]
  );

  const activeSourceCount = useMemo(() => countActiveSelectedSources(documents), [documents]);

  const currentChat = conversations.find(chat => chat.id === activeConversationId);
  useEffect(() => {
    if (!activeWorkspaceId || !user) return;
    let current = true;
    void apiClient.listChatModels(activeWorkspaceId).then(rows => { if (current) setChatModels(rows); }).catch(() => { if (current) setChatModels([]); });
    return () => { current = false; };
  }, [activeWorkspaceId, user?.id]);

  const updateChatOptions = async (patch: ConversationUpdate) => {
    if (!activeWorkspaceId || !activeConversationId) return;
    const version = navigation.current;
    try {
      const updated = await apiClient.updateConversation(activeWorkspaceId, activeConversationId, patch);
      if (version === navigation.current) setConversations(prev => prev.map(row => row.id === updated.id ? updated : row));
    } catch (error) { reportError(error); }
  };
  const chatControls = {
    chatMode: currentChat?.chat_mode ?? 'sources' as const,
    onChatModeChange: (chat_mode: import('./types/api').ChatMode) => void updateChatOptions({ chat_mode }),
    models: chatModels, selectedModel: currentChat?.model_name ?? chatModels[0]?.id,
    onModelChange: (model_name: string) => void updateChatOptions({ model_name }),
    onStopStreaming: isSubmitting ? () => streamRequest.current?.abort() : undefined,
  };

  // Live ingestion polling (pending -> extracting -> indexing -> ready)
  useDocumentPolling({
    workspaceId: activeWorkspace?.id ?? null,
    documents,
    onDocumentsUpdated: setDocuments,
    onDocumentIndexed: (doc) => {
      addToast(`${doc.original_filename} indexed (${doc.page_count} pages)`, 'success');
      if (!activeDocumentId) {
        setActiveDocumentId(doc.id);
        setActivePageNumber(1);
      }
    },
  });

  const reportError = useCallback((cause: unknown) => {
    addToast(cause instanceof Error ? cause.message : 'Could not complete that action.', 'error');
  }, [addToast]);

  const changeView = useCallback((view: View, id = activeWorkspaceId) => {
    const path = viewPath(view, id ?? undefined);
    if (window.location.pathname + window.location.search !== path) {
      window.history.pushState(null, '', path);
    }
    setActiveView(view);
  }, [activeWorkspaceId]);

  const closeStudy = () => {
    changeView('notebook');
    if (!activeWorkspaceId) return;
    const version = session.current;
    void apiClient.listNotes(activeWorkspaceId).then(rows => {
      if (version === session.current) setNotesByWorkspace(prev => ({ ...prev, [activeWorkspaceId]: rows.map(savedStudyNote) }));
    }).catch(reportError);
  };

  const handleSelectWorkspace = async (workspaceId: string, view: View = activeView) => {
    const page = workspaces.find(w => w.id === workspaceId);
    if (!page) return;
    changeView(view, page.id);
    if (page.id === activeWorkspaceId) return;
    audioPlayer.stop();
    setActiveWorkspaceId(page.id);
    await loadWorkspaceData(page.id, page.is_locked);
  };

  useEffect(() => {
    if (!user || !activeWorkspaceId || authChecking) return;
    setSourceTarget(current => current === activeWorkspaceId ? current : null);
    if (['home','files','calendar','channels'].includes(activeView)) return;
    const id = activeWorkspaceId;
    let active = true;
    void apiClient.touchWorkspace(id).then(page => {
      if (active) setWorkspaces(prev => prev.map(w => w.id === id ? { ...w, last_opened_at: page.last_opened_at } : w));
    }).catch(cause => { if (active) reportError(cause); });
    return () => { active = false; };
  }, [activeWorkspaceId, activeView, user?.id, authChecking, reportError]);

  useEffect(() => {
    function restoreView() {
      if (!user) return;
      const route = readLocation(new URL(window.location.href));
      const page = workspaces.find(w => w.id === route.id);
      setPageDialog(null);
      setNotebookSplitPdfInit(false);
      if (route.id && !page) {
        window.history.replaceState(null, '', '/');
        setActiveView('home');
        addToast('This page is unavailable for this account.', 'warning');
        return;
      }
      setActiveView(route.view);
      if (page && page.id !== activeWorkspaceId) {
        audioPlayer.stop();
        setActiveWorkspaceId(page.id);
        void loadWorkspaceData(page.id, page.is_locked).catch(reportError);
      }
    }
    window.addEventListener('popstate', restoreView);
    return () => window.removeEventListener('popstate', restoreView);
  }, [user, workspaces, activeWorkspaceId, loadWorkspaceData, addToast, reportError, audioPlayer.stop]);

  const openCreatedPage = async (page: Workspace) => {
    audioPlayer.stop();
    setWorkspaces(prev => [page, ...prev.filter(w => w.id !== page.id)]);
    setActiveWorkspaceId(page.id);
    setNotebookSplitPdfInit(false);
    changeView(page.page_type === 'canvas' ? 'canvas' : 'notebook', page.id);
    await Promise.all([loadWorkspaceData(page.id), refreshDirectory()]).catch(reportError);
  };

  const handleQuickCreate = async (payload: NewPage) => {
    const version = session.current;
    const page = await apiClient.createWorkspace(payload);
    if (session.current !== version) return;
    await openCreatedPage(page);
    if (session.current !== version) return;
    if (payload.page_type === 'quiz' || payload.page_type === 'flashcards') {
      setStudyTarget({ tab: payload.page_type });
      changeView('study', page.id);
    }
    else if (payload.properties_json?.pending_source_url) setSourceTarget(page.id);
    else if (payload.page_type === 'document') setUploadOpen(true);
  };

  const handleCreateWorkspace = async (payload: { name: string; subject_code: string; description: string }) => {
    const version = session.current;
    const created = await apiClient.createWorkspace({ ...payload, ...createTarget });
    if (version !== session.current) return;
    await openCreatedPage(created);
    addToast('Created “' + created.name + '”');
  };

  const handleSaveWorkspaceCustomization = async (
    workspaceId: string,
    customization: WorkspaceCustomization
  ) => {
    const updated = await apiClient.updateWorkspaceCustomization(workspaceId, customization);
    setWorkspaces((prev) => prev.map((w) => (w.id === workspaceId ? updated : w)));
    addToast(`Updated “${updated.name}”`, 'success');
  };

  const handleDeleteWorkspace = async (workspaceId: string) => {
    await apiClient.deleteWorkspace(workspaceId);
    setNotesByWorkspace(previous => {
      const remaining = { ...previous };
      delete remaining[workspaceId];
      return remaining;
    });
    const remaining = await refreshDirectory();
    if (!remaining) return;
    if (activeWorkspaceId === workspaceId) {
      audioPlayer.stop();
      const fallback = remaining.find(w => !w.is_featured) ?? remaining[0];
      changeView('home');
      setActiveWorkspaceId(fallback.id);
      await loadWorkspaceData(fallback.id, fallback.is_locked);
    }
    addToast('Page and its indexed sources deleted');
  };

  const handleOpenWorkspaceFromHome = async (
    workspaceId: string, targetView: 'notebook' | 'workspace' = 'notebook'
  ) => {
    setNotebookSplitPdfInit(targetView === 'workspace');
    await handleSelectWorkspace(workspaceId, workspaces.find(w => w.id === workspaceId)?.page_type === 'canvas' ? 'canvas' : 'notebook');
  };

  const openSearchResult = async (hit: SearchHit) => {
    setOverlay(null);
    if (!hit.workspace_id) return;
    const documentHit = hit.kind === 'document' || Boolean(hit.document_id);
    await handleOpenWorkspaceFromHome(hit.workspace_id, documentHit ? 'workspace' : 'notebook');
    if (['note','flashcard','quiz','slide_deck'].includes(hit.kind)) {
      const tab = hit.kind === 'note' ? 'notes' : hit.kind === 'flashcard' ? 'flashcards' : hit.kind === 'quiz' ? 'quiz' : 'slides';
      setStudyTarget({ tab, id: hit.deck_id || hit.id, cardId: hit.deck_id ? hit.id : undefined });
      changeView('study', hit.workspace_id);
    } else if (hit.kind === 'document' || hit.document_id) {
      const did = hit.document_id || hit.id;
      setActiveDocumentId(did);
      let page = hit.page_number || 1;
      if (hit.kind === 'segment') {
        const rows = await apiClient.getSegments(hit.workspace_id, did);
        const line = rows.find(row => row.id === hit.id) || rows.find(row => row.start_sec === hit.start_sec);
        page = line ? line.sort_order + 1 : 1;
      }
      setActivePageNumber(page);
      setHighlightedCitation(null);
    } else if (hit.conversation_id) {
      changeView('notebook', hit.workspace_id);
      await handleSelectConversation(hit.conversation_id, hit.workspace_id);
      setMessageTarget(hit.id);
    }
  };

  const actions: WorkspaceActionsProps = {
    onOpenSettings: () => setSettingsOpen(true),
    onCreatePage: (space_id, parent_id) => {
      setCreateTarget({ space_id, parent_id });
      setCreateWsOpen(true);
    },
    onCustomizeWorkspace: (workspace, focusTitle) => setCustomizeModal({ workspace, focusTitle }),
    onDeleteWorkspace: handleDeleteWorkspace,
    onUpdatePage: async (id, patch) => {
      const updated = await apiClient.updateWorkspace(id, patch);
      setWorkspaces(prev => prev.map(w => w.id === id ? updated : w));
      if (id === activeWorkspaceId && patch.is_locked === false && !activeConversationId) {
        await loadWorkspaceData(id);
      }
    },
    onMovePage: async (id, space_id, parent_id, sort_order) => {
      await apiClient.updateWorkspace(id, { space_id, parent_id, sort_order });
      await refreshDirectory();
    },
    onExportPage: async id => saveBlob(await apiClient.exportMarkdown(id), 'campusdocs-' + id + '.md'),
    onSaveSpace: async (id, name, description) => {
      if (id) await apiClient.updateSpace(id, { name, description });
      else await apiClient.createSpace({ name, description });
      await refreshDirectory();
    },
    onDeleteSpace: async id => {
      await apiClient.deleteSpace(id);
      await refreshDirectory();
    },
  };

  const handlePageAction = async (action: 'star'|'lock'|'move'|'delete'|'export'|'duplicate'|'properties'|'due') => {
    if (!activeWorkspace) return;
    const { id, is_locked, is_starred } = activeWorkspace;
    try {
      switch (action) {
        case 'star': await actions.onUpdatePage(id, { is_starred: !is_starred }); break;
        case 'lock': await actions.onUpdatePage(id, { is_locked: !is_locked }); break;
        case 'export': await actions.onExportPage(id); break;
        case 'duplicate': {
          const version = session.current;
          const copy = await apiClient.duplicateWorkspace(id);
          if (version !== session.current) return;
          await openCreatedPage(copy);
          addToast('Page settings copied. Sources and conversations stay on the original page.', 'info');
          break;
        }
        default: setPageDialog(action);
      }
    } catch (cause) { reportError(cause); }
  };

  // Conversations
  const handleSelectConversation = async (convId: string, wid = activeWorkspace?.id) => {
    if (!wid) return;
    audioPlayer.stop();
    streamRequest.current?.abort();
    setIsSubmitting(false);
    const version = ++navigation.current;
    setMessages([]);
    setActiveConversationId(convId);
    const msgs = await apiClient.getMessages(wid, convId);
    if (version === navigation.current) setMessages(msgs);
  };

  const handleNewConversation = async () => {
    if (!activeWorkspace) return;
    if (activeWorkspace.is_locked) return addToast('Unlock this page to start a new conversation.', 'warning');
    audioPlayer.stop();
    const version = ++navigation.current;
    const created = await apiClient.createConversation(
      activeWorkspace.id,
      'New Study Conversation'
    );
    if (version !== navigation.current) return;
    setConversations((prev) => [created, ...prev]);
    setActiveConversationId(created.id);
    setMessages([]);
    if (activeView === 'documents') {
      changeView('notebook');
    }
  };

  const handleDeleteConversation = async (convId: string) => {
    if (!activeWorkspace) return;
    await apiClient.deleteConversation(activeWorkspace.id, convId);
    const remaining = conversations.filter((c) => c.id !== convId);
    setConversations(remaining);
    if (activeConversationId === convId) {
      if (remaining.length > 0) {
        await handleSelectConversation(remaining[0].id);
      } else {
        await handleNewConversation();
      }
    }
    addToast('Conversation deleted', 'info');
  };

  // Document actions (serialized per-document so rapid clicks never resolve out of order)
  const handleToggleSource = async (docId: string, selected: boolean) => {
    if (!activeWorkspace) return;
    if (activeWorkspace.is_locked) return addToast('Unlock this page to change sources.', 'warning');
    const wid = activeWorkspace.id;
    const prevTask = toggleQueueRef.current.get(docId) ?? Promise.resolve();
    const nextTask = prevTask
      .catch(() => undefined)
      .then(async () => {
        const updated = await apiClient.toggleDocumentSelection(wid, docId, selected);
        setDocuments((prev) => prev.map((d) => (d.id === docId ? updated : d)));
      });
    toggleQueueRef.current.set(docId, nextTask);
    try { await nextTask; } catch (err) { reportError(err); }
    finally { if (toggleQueueRef.current.get(docId) === nextTask) toggleQueueRef.current.delete(docId); }
  };

  const handleBulkSelect = async (selected: boolean) => {
    if (!activeWorkspace) return;
    if (activeWorkspace.is_locked) return addToast('Unlock this page to change sources.', 'warning');
    const version = navigation.current;
    const wid = activeWorkspace.id;
    const pending = [...toggleQueueRef.current.values()];
    if (pending.length > 0) {
      await Promise.allSettled(pending);
    }
    try {
      const updated = await apiClient.bulkSelectDocuments(wid, selected);
      if (version === navigation.current) setDocuments(updated);
    } catch (cause) { reportError(cause); }
  };

  const handleUploadComplete = async (uploadedCount: number, rejections: UploadRejection[]) => {
    if (!activeWorkspace) return;
    const version = navigation.current;
    const latest = await apiClient.getDocuments(activeWorkspace.id);
    if (version !== navigation.current) return;
    setDocuments(latest);
    setWorkspaces((prev) =>
      prev.map((w) => (w.id === activeWorkspace.id ? { ...w, doc_count: latest.length } : w))
    );
    if (uploadedCount > 0) {
      addToast(
        `${uploadedCount} ${uploadedCount === 1 ? 'file' : 'files'} queued for indexing`,
        'info'
      );
    }
    if (rejections.length > 0) {
      addToast(`${rejections[0].filename}: ${rejections[0].error_code}`, 'error');
    }
  };

  const refreshSources = async () => {
    if (!activeWorkspace) return;
    const version = navigation.current;
    const items = await apiClient.getDocuments(activeWorkspace.id);
    if (version !== navigation.current) return;
    setDocuments(items);
    setWorkspaces(prev => prev.map(page => page.id === activeWorkspace.id ? { ...page, doc_count: items.length } : page));
  };

  const sourceAdded = (doc: DocumentItem) => {
    setSourceTarget(null);
    if (!activeWorkspace || activeWorkspace.id !== doc.workspace_id) return;
    setDocuments(prev => [doc, ...prev.filter(item => item.id !== doc.id)]);
    setActiveDocumentId(doc.id);
    setActivePageNumber(1);
    setHighlightedCitation(null);
    const props = activeWorkspace.properties_json;
    if (props?.pending_source_url && doc.source_url) {
      const newProps = { ...props };
      delete newProps.pending_source_url;
      void actions.onUpdatePage(doc.workspace_id, { properties_json: newProps }).catch(reportError);
    } else {
      setWorkspaces(prev => prev.map(page => page.id === doc.workspace_id ? { ...page, doc_count: page.doc_count + 1 } : page));
    }
    addToast('Source added. Open it in Sources to review its contents.');
    void refreshSources().catch(reportError);
  };

  const handleDeleteDocument = async (doc: DocumentItem) => {
    if (!activeWorkspace) return;
    const version = navigation.current;
    await apiClient.deleteDocument(activeWorkspace.id, doc.id);
    if (version !== navigation.current) return;
    const remaining = documents.filter((d) => d.id !== doc.id);
    setDocuments(remaining);
    setWorkspaces((prev) =>
      prev.map((w) => (w.id === activeWorkspace.id ? { ...w, doc_count: remaining.length } : w))
    );
    if (activeDocumentId === doc.id) {
      const next = remaining.find(
        (d) => d.status === 'ready' || d.status === 'low_quality_warning'
      );
      setActiveDocumentId(next?.id ?? null);
      setActivePageNumber(1);
    }
    addToast('Document & ChromaDB vectors deleted', 'success');
  };

  const handleCopyDocumentId = async (doc: DocumentItem) => {
    try {
      await navigator.clipboard.writeText(doc.id);
    } catch {
      // Fallback for sandboxed iframe clipboard
    }
    addToast('Document ID copied!', 'success');
  };

  // Query submission (text, selection quick action, or voice)
  const submitRagQuery = useCallback(
    async (
      questionText: string,
      inputMode: 'text' | 'voice' = 'text',
      selectedContext?: QuerySelectedContext
    ) => {
      if (activeWorkspace?.is_locked) return addToast('Unlock this page to ask a question.', 'warning');
      if (activeWorkspace?.ai_enabled === false) return addToast('Enable AI in Page properties to ask a question.', 'warning');
      if (!activeWorkspace || !activeConversationId) return;
      const cleaned = questionText.trim();
      if (!cleaned) return;
      const version = navigation.current;

      setIsSubmitting(true);
      setComposerValue('');
      setRateLimitBanner(null);

      streamRequest.current?.abort();
      const request = new AbortController();
      streamRequest.current = request;
      const key = 'pending-' + crypto.randomUUID();
      const question: Message = { id: key + '-user', conversation_id: activeConversationId,
        role: 'user', input_mode: inputMode, content: cleaned, citations: [],
        insufficient_evidence: false, created_at: new Date().toISOString() };
      const answer: Message = { ...question, id: key, role: 'assistant', content: '' };
      setMessages(previous => [...previous, question, answer]);
      try {
        const options = conversations.find(chat => chat.id === activeConversationId);
        const res = await apiClient.streamQueryConversation(activeWorkspace.id, activeConversationId, {
          question: cleaned, input_mode: inputMode, selected_context: selectedContext,
          chat_mode: options?.chat_mode ?? 'sources', model_name: options?.model_name,
          chat_settings: options?.chat_settings_json,
        }, {
          onToken: delta => {
            if (version === navigation.current && !request.signal.aborted) {
              setMessages(prev => prev.map(message => message.id === key ? { ...message, content: message.content + delta } : message));
            }
          },
          onCitations: data => {
            if (version === navigation.current && !request.signal.aborted)
              setMessages(prev => prev.map(message => message.id === key ? { ...message, ...data } : message));
          },
        }, request.signal);
        if (version !== navigation.current || request.signal.aborted) return;
        if (!res) throw new Error('The response ended early. Please try again.');
        setMessages(prev => [...prev.filter(m => m.id !== key && m.id !== key + '-user'), res.user_message, res.assistant_message]);
        const updatedConvs = await apiClient.getConversations(activeWorkspace.id);
        if (version !== navigation.current) return;
        setConversations(updatedConvs);
        await refreshQuota();

        if (
          inputMode === 'voice' &&
          version === navigation.current &&
          autoSpeakVoice &&
          !res.assistant_message.insufficient_evidence
        ) {
          const spoken = res.assistant_message.content.replace(/\[\d+\]/g, '');
          audioPlayer.play(res.assistant_message.id, spoken, 35);
        }
      } catch (err) {
        if (request.signal.aborted || version !== navigation.current) return;
        if (err instanceof CampusDocsApiError && err.code === 'GEMINI_RATE_LIMITED') {
          const waitSec = Number(err.details?.retry_after_seconds ?? 12);
          pendingRetryRef.current = { question: cleaned, mode: inputMode };
          setRateLimitBanner({ message: err.message, countdown: waitSec });
          addToast('Gemini Free-Tier 429 cooldown active', 'warning');
          await refreshQuota();
        } else {
          const message = err instanceof Error ? err.message : 'Query failed.';
          addToast(message, 'error');
        }
      } finally {
        setMessages(prev => prev.filter(m => m.id !== key && m.id !== key + '-user'));
        if (streamRequest.current === request) {
          streamRequest.current = null;
          setIsSubmitting(false);
        }
      }
    },
    [
      activeWorkspace,
      activeConversationId,
      conversations,
      addToast,
      audioPlayer,
      autoSpeakVoice,
      refreshQuota,
    ]
  );

  // Automatic countdown for Gemini 429 cooldown banner
  useEffect(() => {
    if (!rateLimitBanner || rateLimitBanner.countdown <= 0) return;
    const timer = window.setTimeout(() => {
      if (rateLimitBanner.countdown === 1) {
        setRateLimitBanner(null);
        // Disable simulated 429 automatically so the retry succeeds smoothly in demos
        if (simulate429) {
          setSimulate429(false);
          apiClient.setSimulate429(false);
        }
        const retry = pendingRetryRef.current;
        pendingRetryRef.current = null;
        if (retry) {
          void submitRagQuery(retry.question, retry.mode);
        }
      } else {
        setRateLimitBanner((prev) =>
          prev ? { ...prev, countdown: prev.countdown - 1 } : null
        );
      }
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [rateLimitBanner, simulate429, submitRagQuery]);

  // 5-state Voice Input hook
  const voice = useVoiceInput({
    isThinking: isSubmitting,
    isSpeaking: audioPlayer.isPlaying,
    onInterruptSpeech: audioPlayer.stop,
    onInterimTranscript: (txt) => setComposerValue(txt),
    onFinalTranscript: (transcript) => {
      void submitRagQuery(transcript, 'voice');
    },
  });

  useEffect(() => {
    if (!user) return;
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k'
          && !(event.target instanceof HTMLElement && event.target.closest('input,textarea,select,[contenteditable=true]'))) {
        event.preventDefault();
        setOverlay(value => value === 'search' ? null : 'search');
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [user]);

  // Citation click-to-jump
  const handleCitationJump = (citation: Citation) => {
    setActiveDocumentId(citation.document_id);
    setActivePageNumber(citation.page_number);
    setHighlightedCitation({ ...citation });
  };

  const handleRateMessage = (messageId: string, rating: 'up' | 'down') => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId ? { ...m, helpful: m.helpful === rating ? null : rating } : m
      )
    );
  };

  const handleCreateExplainerFromMessage = (msg: Message) => {
    const firstSentence = msg.content.replace(/\[\d+\]/g, '').split(/[.\n]/)[0].trim();
    setStudioPrefillTopic(firstSentence.slice(0, 68) || activeWorkspace?.name || 'Revision Topic');
    setStudioOpen(true);
  };

  const handleToggleSimulate429 = (enabled: boolean) => {
    setSimulate429(enabled);
    apiClient.setSimulate429(enabled);
    addToast(
      enabled
        ? 'Gemini 429 simulation armed for next query'
        : 'Gemini 429 simulation disabled',
      enabled ? 'warning' : 'info'
    );
  };

  const publishedSlug = /^\/public\/p\/([A-Za-z0-9_-]+)\/?$/.exec(window.location.pathname)?.[1];
  if (publishedSlug) return <Suspense fallback={loadingView}><PublicPage slug={publishedSlug} /></Suspense>;

  if (authChecking) {
    return (
      <div
        className="h-screen w-screen flex items-center justify-center text-[14px]"
        style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-secondary)' }}
      >
        Loading CampusDocs workspace…
      </div>
    );
  }

  if (bootError) {
    return <main className="p-8 text-[var(--text-primary)] bg-[var(--bg-canvas)] min-h-screen">
      <p role="alert">{bootError}</p>
      <button className="underline p-3" onClick={() => window.location.reload()}>Retry</button>
      <button className="underline p-3" onClick={handleLogout}>Sign out</button>
    </main>;
  }

  if (!user || !activeWorkspace) {
    return (
      <AuthPage
        onAuthenticated={handleAuthenticated}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
    );
  }

  return (
    <div
      className="h-screen w-screen flex overflow-hidden"
      style={{
        backgroundColor: 'var(--bg-obsidian-canvas)',
        color: 'var(--text-primary)',
      }}
    >
      <WorkspaceNav
        {...actions}
        workspaces={workspaces}
        activeWorkspace={activeWorkspace}
        spaces={spaces}
        onOpenWorkspace={id => void handleOpenWorkspaceFromHome(id).catch(reportError)}
        onSearch={() => setOverlay('search')}
        onNotifications={() => setOverlay('notifications')}
        onCalendar={() => changeView('calendar')}
        onChannels={() => changeView('channels')}
        onStudy={() => { setStudyTarget({tab:'home'}); changeView('study'); }}
        onShare={() => setOverlay('share')}
        activeView={activeView}
        onChangeView={view => changeView(view)}
        activeSourceCount={activeSourceCount}
        studioOpen={studioOpen}
        onToggleStudio={() => setStudioOpen((o) => !o)}
        onOpenUpload={() => setUploadOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        theme={theme}
        onToggleTheme={toggleTheme}
        user={user}
        onLogout={handleLogout}
      />

      {/* Primary View: Dashboard Home, Obsidian 3-Island Workspace, Legacy Split Workspace, OR Documents Manager */}
      <Suspense fallback={loadingView}>
      {activeView === 'calendar' ? (
        <CalendarPage workspaces={workspaces} onOpenWorkspace={id => void handleOpenWorkspaceFromHome(id).catch(reportError)} />
      ) : activeView === 'canvas' ? (
        <CanvasPage key={activeWorkspace.id} workspace={activeWorkspace} />
      ) : activeView === 'channels' ? (
        <ChannelsPage user={user} />
      ) : activeView === 'home' ? (
        <WorkspacesHomePage
          spaces={spaces}
          activeSpaceId={activeWorkspace.space_id ?? null}
          onOpenCalendar={() => changeView('calendar')}
          onQuickCreate={handleQuickCreate}
          onUpdatePage={actions.onUpdatePage}
          user={user}
          workspaces={workspaces}
          quota={quota}
          theme={theme}
          onToggleTheme={toggleTheme}
          onOpenWorkspace={(wsId, target) => void handleOpenWorkspaceFromHome(wsId, target).catch(reportError)}
          onCreateWorkspaceClick={() => setCreateWsOpen(true)}
          onCustomizeWorkspace={(ws, focusTitle = false) =>
            setCustomizeModal({ workspace: ws, focusTitle })
          }
          onDeleteWorkspace={handleDeleteWorkspace}
          onOpenDocumentsView={() => changeView('documents')}
          onOpenSettingsModal={() => setSettingsOpen(true)}
          onLogout={handleLogout}
          onNotify={addToast}
        />
      ) : activeView === 'files' ? (
        <FilesPage
          workspaces={workspaces}
          activeId={activeWorkspace.id}
          onOpen={async file => {
            await handleOpenWorkspaceFromHome(file.workspace_id, 'workspace');
            setActiveDocumentId(file.id);
            setActivePageNumber(1);
            setHighlightedCitation(null);
          }}
          onUpload={async id => {
            await handleSelectWorkspace(id);
            setUploadOpen(true);
          }}
          onDelete={async (file: LibraryFile) => {
            if (file.workspace_id === activeWorkspace.id) await handleDeleteDocument(file);
            else {
              await apiClient.deleteDocument(file.workspace_id, file.id);
              await refreshDirectory();
              addToast('File deleted');
            }
          }}
        />
      ) : activeView === 'notebook' || activeView === 'study' ? (
        <NotebookStudioSection
          messageTarget={messageTarget}
          onMessageLocated={() => setMessageTarget(undefined)}
          closeStudy={activeView === 'study' ? closeStudy : undefined}
          renderStudy={activeView === 'study' ? chat => (
            <StudyToolsDrawer key={[activeWorkspace.id, studyTarget.tab, studyTarget.id, studyTarget.cardId].join(':')}
              workspaceName={activeWorkspace.name} initialTab={studyTarget.tab} initialItemId={studyTarget.id} initialCardId={studyTarget.cardId}
              chat={chat} onNavigate={hit => void openSearchResult(hit).catch(reportError)}
              workspaceId={activeWorkspace.id} open onClose={closeStudy} onNotify={addToast} />
          ) : undefined}
          chatControls={chatControls}
          onRefresh={refreshSources}
          onDeleteSource={handleDeleteDocument}
          notesByWorkspace={notesByWorkspace}
          setNotesByWorkspace={setNotesByWorkspace}
          key={activeWorkspace.id}
          spaceName={spaces.find(space => space.id === activeWorkspace.space_id)?.name ?? 'Private'}
          onRenamePage={name => actions.onUpdatePage(activeWorkspace.id, { name })}
          onPageAction={handlePageAction}
          user={user}
          theme={theme}
          onToggleTheme={toggleTheme}
          onGoHome={() => changeView('home')}
          onLogout={handleLogout}
          workspaces={workspaces}
          activeWorkspace={activeWorkspace}
          onSelectWorkspace={id => void handleSelectWorkspace(id).catch(reportError)}
          onCreateWorkspace={() => setCreateWsOpen(true)}
          onOpenCustomize={(focusTitle = false) =>
            setCustomizeModal({ workspace: activeWorkspace, focusTitle })
          }
          documents={documents}
          activeDocument={activeDocument}
          activeDocumentId={activeDocumentId}
          activePageNumber={activePageNumber}
          highlightedCitation={highlightedCitation}
          onClearHighlightedCitation={() => setHighlightedCitation(null)}
          onChangePage={(page) => {
            setActivePageNumber(page);
            if (highlightedCitation && highlightedCitation.page_number !== page) {
              setHighlightedCitation(null);
            }
          }}
          onSelectionAction={(selectedCtx) => {
            const actionLabel =
              selectedCtx.action === 'Explain'
                ? 'Explain'
                : selectedCtx.action === 'Summarise'
                  ? 'Summarise'
                  : 'Extract key points from';
            void submitRagQuery(
              `${actionLabel} this passage from ${selectedCtx.file_name} (p.${selectedCtx.page_number}): "${selectedCtx.excerpt}"`,
              'text',
              selectedCtx
            );
          }}
          activeSourceCount={activeSourceCount}
          messages={messages}
          mediaArtifacts={mediaArtifacts}
          composerValue={composerValue}
          onComposerChange={setComposerValue}
          onSubmitQuery={(overrideQ) => void submitRagQuery(overrideQ ?? composerValue, 'text')}
          onClearConversation={handleNewConversation}
          onCitationJump={handleCitationJump}
          onRateMessage={handleRateMessage}
          onToggleSource={handleToggleSource}
          onBulkToggleSources={handleBulkSelect}
          onOpenDocumentInPdf={(docId) => {
            setActiveDocumentId(docId);
            setActivePageNumber(1);
            setHighlightedCitation(null);
          }}
          onOpenDocumentsView={() => changeView('documents')}
          onOpenUpload={() => setSourceTarget(activeWorkspace.id)}
          onOpenExplainerStudio={(prefillTopic) => {
            if (prefillTopic) setStudioPrefillTopic(prefillTopic);
            setStudioOpen(true);
          }}
          onOpenSettings={() => setSettingsOpen(true)}
          initialSplitPdfOpen={notebookSplitPdfInit}
          isSubmitting={isSubmitting}
          voiceState={voice.voiceState}
          interimTranscript={voice.interimText}
          voiceError={voice.errorMessage}
          onToggleVoice={voice.toggleListening}
          audioPlayer={audioPlayer}
          quota={quota}
          rateLimitBanner={rateLimitBanner}
          onDismissRateLimit={() => setRateLimitBanner(null)}
          onNotify={addToast}
        />
      ) : activeView === 'workspace' ? (
        <WorkspacePage
          onOpenStudy={() => { setStudyTarget({ tab: 'home' }); changeView('study'); }}
          chatControls={chatControls}
          onRefresh={refreshSources}
          workspaces={workspaces}
          activeWorkspace={activeWorkspace}
          onSelectWorkspace={id => void handleSelectWorkspace(id).catch(reportError)}
          onCreateWorkspace={() => setCreateWsOpen(true)}
          conversations={conversations}
          activeConversationId={activeConversationId}
          onSelectConversation={handleSelectConversation}
          onNewConversation={handleNewConversation}
          onDeleteConversation={handleDeleteConversation}
          documents={documents}
          activeSourceCount={activeSourceCount}
          activeDocument={activeDocument}
          activePageNumber={activePageNumber}
          highlightedCitation={highlightedCitation}
          onClearHighlightedCitation={() => setHighlightedCitation(null)}
          onSelectDocumentToView={(docId, page = 1) => {
            setActiveDocumentId(docId);
            setActivePageNumber(page);
            setHighlightedCitation(null);
          }}
          onChangePage={(page) => {
            setActivePageNumber(page);
            if (highlightedCitation && highlightedCitation.page_number !== page) {
              setHighlightedCitation(null);
            }
          }}
          onToggleSource={handleToggleSource}
          onBulkToggleSources={handleBulkSelect}
          messages={messages}
          composerValue={composerValue}
          onComposerChange={setComposerValue}
          onSubmitQuery={(overrideQ, selectedCtx) =>
            void submitRagQuery(overrideQ ?? composerValue, 'text', selectedCtx)
          }
          onCitationJump={handleCitationJump}
          onRateMessage={handleRateMessage}
          onCreateExplainerFromMessage={handleCreateExplainerFromMessage}
          isSubmitting={isSubmitting}
          voiceState={voice.voiceState}
          interimTranscript={voice.interimText}
          voiceError={voice.errorMessage}
          onToggleVoice={voice.toggleListening}
          audioPlayer={audioPlayer}
          quota={quota}
          rateLimitBanner={rateLimitBanner}
          onDismissRateLimit={() => setRateLimitBanner(null)}
          onOpenDocumentsView={() => changeView('documents')}
          onOpenUpload={() => setSourceTarget(activeWorkspace.id)}
          onToggleStudio={() => setStudioOpen((o) => !o)}
          studioOpen={studioOpen}
          onOpenSettings={() => setSettingsOpen(true)}
          onCopySuccess={(msg) => addToast(msg, 'success')}
        />
      ) : (
        <DocumentsManagerPage
          workspaces={workspaces}
          activeWorkspace={activeWorkspace}
          onSelectWorkspace={id => void handleSelectWorkspace(id).catch(reportError)}
          onCreateWorkspace={() => setCreateWsOpen(true)}
          documents={documents}
          onToggleSelect={handleToggleSource}
          onBulkSelect={handleBulkSelect}
          onOpenInChat={(docId) => {
            setActiveDocumentId(docId);
            setActivePageNumber(1);
            setNotebookSplitPdfInit(true);
            changeView('notebook');
          }}
          onOpenUpload={() => setUploadOpen(true)}
          onDeleteDocument={handleDeleteDocument}
          onCopyDocumentId={handleCopyDocumentId}
          onBackToChat={() => {
            setNotebookSplitPdfInit(false);
            changeView('notebook');
          }}
        />
      )}

      </Suspense>
      <Suspense fallback={null}>
      {overlay === 'search' && <SearchPalette onDismiss={() => setOverlay(null)}
        onOpenResult={hit => void openSearchResult(hit).catch(reportError)} />}
      {overlay === 'notifications' && <NotificationsPanel onDismiss={() => setOverlay(null)} onNavigate={path => {
        setOverlay(null);
        const route = readLocation(new URL(path, location.origin));
        if (route.id) void handleOpenWorkspaceFromHome(route.id).catch(reportError);
        else changeView(route.view);
      }} />}
      {overlay === 'share' && <ShareDialog workspace={activeWorkspace} onDismiss={() => setOverlay(null)} />}
      </Suspense>
      {/* Explainer Video Studio Drawer */}
      <Suspense fallback={null}>
      {studioOpen && <StudioDrawer
        isOpen={studioOpen}
        onClose={() => setStudioOpen(false)}
        workspace={activeWorkspace}
        artifacts={mediaArtifacts}
        activeSourceCount={activeSourceCount}
        prefilledTopic={studioPrefillTopic}
        onClearPrefilledTopic={() => setStudioPrefillTopic('')}
        onArtifactsUpdated={setMediaArtifacts}
        onNotify={addToast}
        onPlayNarration={(id, text, dur) => audioPlayer.play(id, text, dur)}
        onStopNarration={audioPlayer.stop}
        activeAudioId={audioPlayer.activeId}
        isAudioPlaying={audioPlayer.isPlaying}
      />}
      </Suspense>

      {sourceTarget === activeWorkspace.id && (
        <AddSourceDialog workspace={activeWorkspace}
          onDismiss={() => setSourceTarget(null)}
          onUpload={() => { setSourceTarget(null); setUploadOpen(true); }}
          onAdded={sourceAdded}
        />
      )}

      {/* Upload files */}
      <UploadDropzone
        isOpen={uploadOpen}
        onClose={() => setUploadOpen(false)}
        workspace={activeWorkspace}
        currentDocCount={documents.length}
        onUploadComplete={handleUploadComplete}
      />

      {/* Create Subject Workspace Modal */}
      <CreateWorkspaceModal
        isOpen={createWsOpen}
        onClose={() => { setCreateWsOpen(false); setCreateTarget({}); }}
        onCreate={handleCreateWorkspace}
      />

      {/* Customize Workspace Experience Modal */}
      <CustomizeWorkspaceModal
        isOpen={Boolean(customizeModal)}
        workspace={customizeModal?.workspace ?? null}
        focusTitleOnOpen={customizeModal?.focusTitle ?? false}
        onClose={() => setCustomizeModal(null)}
        onSave={handleSaveWorkspaceCustomization}
      />

      {/* Settings & Diagnostics Modal */}
      {(pageDialog === 'move' || pageDialog === 'delete') && (
        <WorkspaceActions
          initialMode={pageDialog}
          target={{ kind: 'page', page: activeWorkspace }}
          tree={workspaceTree(spaces, workspaces)}
          actions={actions}
          onDismiss={() => setPageDialog(null)}
          onNavigate={action => { setPageDialog(null); action(); }}
        />
      )}
      {(pageDialog === 'properties' || pageDialog === 'due') && (
        <PageDetailsDialog page={activeWorkspace} field={pageDialog}
          onUpdate={actions.onUpdatePage} onDismiss={() => setPageDialog(null)} />
      )}
      <SettingsModal
        user={user}
        onUpdateProfile={async patch => {
          const updated = await apiClient.updateProfile(patch);
          setUser(previous => previous?.id === updated.id ? updated : previous);
        }}
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        theme={theme}
        onSetTheme={setTheme}
        isSttSupported={voice.isSupported}
        isTtsSupported={audioPlayer.isTtsSupported}
        autoSpeakVoice={autoSpeakVoice}
        onToggleAutoSpeak={setAutoSpeakVoice}
        simulate429={simulate429}
        onToggleSimulate429={handleToggleSimulate429}
      />

      {/* Bottom-Right Floating Dark Toast Notifications */}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
