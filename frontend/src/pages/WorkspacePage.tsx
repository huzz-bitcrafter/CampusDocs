import { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, FileText, MessageSquare } from 'lucide-react';
import type {
  Citation,
  Conversation,
  DocumentItem,
  Message,
  QuerySelectedContext,
  QuotaSnapshot,
  VoiceState,
  Workspace,
} from '../types/api';
import { ConversationSidebar } from '../components/layout/ConversationSidebar';
import { TopHeaderBar } from '../components/layout/TopHeaderBar';
import { PdfViewerPane } from '../components/viewer/PdfViewerPane';
import { ChatPanel } from '../components/chat/ChatPanel';
import type { PlaybackSpeed } from '../hooks/useAudioPlayer';

interface WorkspacePageProps {
  workspaces: Workspace[];
  activeWorkspace: Workspace;
  onSelectWorkspace: (workspaceId: string) => void;
  onCreateWorkspace: () => void;
  conversations: Conversation[];
  activeConversationId: string | null;
  onSelectConversation: (id: string) => void;
  onNewConversation: () => void;
  onDeleteConversation: (id: string) => void;
  documents: DocumentItem[];
  activeSourceCount: number;
  activeDocument: DocumentItem | null;
  activePageNumber: number;
  highlightedCitation: Citation | null;
  onClearHighlightedCitation: () => void;
  onSelectDocumentToView: (docId: string, page?: number) => void;
  onChangePage: (page: number) => void;
  onToggleSource: (docId: string, selected: boolean) => void;
  onBulkToggleSources: (selected: boolean) => void;
  messages: Message[];
  composerValue: string;
  onComposerChange: (val: string) => void;
  onSubmitQuery: (overrideQuestion?: string, selectedCtx?: QuerySelectedContext) => void;
  onCitationJump: (citation: Citation) => void;
  onRateMessage: (messageId: string, rating: 'up' | 'down') => void;
  onRequestAudioOverview: (messageId: string) => Promise<void>;
  onCreateExplainerFromMessage: (message: Message) => void;
  isSubmitting: boolean;
  voiceState: VoiceState;
  interimTranscript: string;
  voiceError: string | null;
  onToggleVoice: () => void;
  audioPlayer: {
    activeId: string | null;
    isPlaying: boolean;
    isPaused: boolean;
    speed: PlaybackSpeed;
    progress: number;
    play: (id: string, text: string, durationSec?: number) => void;
    pause: () => void;
    resume: () => void;
    replay: () => void;
    stop: () => void;
    changeSpeed: (speed: PlaybackSpeed) => void;
  };
  quota: QuotaSnapshot | null;
  rateLimitBanner: { message: string; countdown: number } | null;
  onDismissRateLimit: () => void;
  onOpenDocumentsView: () => void;
  onOpenUpload: () => void;
  onToggleStudio: () => void;
  studioOpen: boolean;
  onOpenSettings: () => void;
  onCopySuccess: (msg: string) => void;
}

export function WorkspacePage({
  workspaces,
  activeWorkspace,
  onSelectWorkspace,
  onCreateWorkspace,
  conversations,
  activeConversationId,
  onSelectConversation,
  onNewConversation,
  onDeleteConversation,
  documents,
  activeSourceCount,
  activeDocument,
  activePageNumber,
  highlightedCitation,
  onClearHighlightedCitation,
  onSelectDocumentToView,
  onChangePage,
  onToggleSource,
  onBulkToggleSources,
  messages,
  composerValue,
  onComposerChange,
  onSubmitQuery,
  onCitationJump,
  onRateMessage,
  onRequestAudioOverview,
  onCreateExplainerFromMessage,
  isSubmitting,
  voiceState,
  interimTranscript,
  voiceError,
  onToggleVoice,
  audioPlayer,
  quota,
  rateLimitBanner,
  onDismissRateLimit,
  onOpenDocumentsView,
  onOpenUpload,
  onToggleStudio,
  studioOpen,
  onOpenSettings,
  onCopySuccess,
}: WorkspacePageProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [pdfWidthPct, setPdfWidthPct] = useState(48);
  const [mobileTab, setMobileTab] = useState<'sources' | 'pdf' | 'chat'>('chat');
  const stageRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const usableDocs = documents.filter(
    (d) => d.status === 'ready' || d.status === 'low_quality_warning'
  );

  // Draggable 4px split divider
  const handleDividerPointerDown = useCallback(() => {
    draggingRef.current = true;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  }, []);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!draggingRef.current || !stageRef.current) return;
      const rect = stageRef.current.getBoundingClientRect();
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      setPdfWidthPct(Math.max(30, Math.min(68, pct)));
    };
    const onUp = () => {
      if (!draggingRef.current) return;
      draggingRef.current = false;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  const handleSelectionAction = (ctx: QuerySelectedContext) => {
    const prompt = `${ctx.action ?? 'Explain'} this passage from ${ctx.file_name} (p. ${ctx.page_number}): "${ctx.excerpt.slice(0, 140)}..."`;
    onSubmitQuery(prompt, ctx);
    setMobileTab('chat');
  };

  const handleCitationJumpMobileSafe = (citation: Citation) => {
    onCitationJump(citation);
    if (window.innerWidth < 1024) {
      setMobileTab('pdf');
    }
  };

  return (
    <div className="flex-1 flex min-w-0 h-full overflow-hidden">
      {/* Desktop Collapsible 256px Conversation & Sources Sidebar */}
      {!sidebarCollapsed && (
        <ConversationSidebar
          workspace={activeWorkspace}
          conversations={conversations}
          activeConversationId={activeConversationId}
          onSelectConversation={onSelectConversation}
          onNewConversation={onNewConversation}
          onDeleteConversation={onDeleteConversation}
          documents={documents}
          activeDocumentId={activeDocument?.id ?? null}
          onSelectDocumentToView={(id) => onSelectDocumentToView(id, 1)}
          onToggleSource={onToggleSource}
          onBulkToggleSources={onBulkToggleSources}
          onOpenUpload={onOpenUpload}
          onCollapse={() => setSidebarCollapsed(true)}
          className="hidden lg:flex"
        />
      )}

      {/* Right Main Area: Top Header + Split Stage */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <TopHeaderBar
          workspaces={workspaces}
          activeWorkspace={activeWorkspace}
          onSelectWorkspace={onSelectWorkspace}
          onCreateWorkspace={onCreateWorkspace}
          activeSourceCount={activeSourceCount}
          quota={quota}
          activeDocument={activeDocument}
          availableDocuments={usableDocs}
          onSelectActiveDocument={(id) => onSelectDocumentToView(id, 1)}
          onOpenDocumentsView={onOpenDocumentsView}
          onToggleStudio={onToggleStudio}
          studioOpen={studioOpen}
          onOpenSettings={onOpenSettings}
          sidebarCollapsed={sidebarCollapsed}
          onExpandSidebar={() => setSidebarCollapsed(false)}
          rateLimitActive={Boolean(rateLimitBanner)}
        />

        {/* Mobile / Tablet 3-Tab Switcher (< 1024px) */}
        <div
          role="tablist"
          aria-label="Workspace mobile sections"
          className="lg:hidden grid grid-cols-3 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === 'sources'}
            onClick={() => setMobileTab('sources')}
            className={`py-2.5 text-[12.5px] font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
              mobileTab === 'sources'
                ? 'border-[var(--accent-primary)] text-[var(--accent-primary)]'
                : 'border-transparent text-[var(--text-secondary)]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            Sources ({activeSourceCount})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === 'pdf'}
            onClick={() => setMobileTab('pdf')}
            className={`py-2.5 text-[12.5px] font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
              mobileTab === 'pdf'
                ? 'border-[var(--accent-primary)] text-[var(--accent-primary)]'
                : 'border-transparent text-[var(--text-secondary)]'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            PDF Viewer
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === 'chat'}
            onClick={() => setMobileTab('chat')}
            className={`py-2.5 text-[12.5px] font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
              mobileTab === 'chat'
                ? 'border-[var(--accent-primary)] text-[var(--accent-primary)]'
                : 'border-transparent text-[var(--text-secondary)]'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            Chat
          </button>
        </div>

        {/* Desktop Locked Split Stage (48% PDF + 4px Divider + 52% Chat) */}
        <div ref={stageRef} className="hidden lg:flex flex-1 min-h-0 overflow-hidden">
          <div style={{ width: `${pdfWidthPct}%` }} className="h-full min-w-0">
            <PdfViewerPane
              workspaceId={activeWorkspace.id}
              document={activeDocument}
              pageNumber={activePageNumber}
              highlightedCitation={highlightedCitation}
              onClearHighlightedCitation={onClearHighlightedCitation}
              onChangePage={onChangePage}
              onSelectionAction={handleSelectionAction}
              onOpenUpload={onOpenUpload}
            />
          </div>

          {/* 4px Resizable Split Divider */}
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize PDF viewer and chat panels"
            onMouseDown={handleDividerPointerDown}
            className="w-[4px] shrink-0 cursor-col-resize bg-[var(--border-subtle)] hover:bg-[var(--accent-primary)] transition-colors"
            title="Drag to resize PDF viewer and Chat panel"
          />

          <div style={{ width: `${100 - pdfWidthPct}%` }} className="h-full min-w-0">
            <ChatPanel
              workspace={activeWorkspace}
              messages={messages}
              activeSourceCount={activeSourceCount}
              composerValue={composerValue}
              onComposerChange={onComposerChange}
              onSubmitQuery={(q) => onSubmitQuery(q)}
              onClearConversation={onNewConversation}
              onCitationJump={handleCitationJumpMobileSafe}
              onRateMessage={onRateMessage}
              onRequestAudioOverview={onRequestAudioOverview}
              onCreateExplainerFromMessage={onCreateExplainerFromMessage}
              onSelectAllSources={() => onBulkToggleSources(true)}
              isSubmitting={isSubmitting}
              voiceState={voiceState}
              interimTranscript={interimTranscript}
              voiceError={voiceError}
              onToggleVoice={onToggleVoice}
              audioPlayer={audioPlayer}
              rateLimitBanner={rateLimitBanner}
              onDismissRateLimit={onDismissRateLimit}
              onCopySuccess={onCopySuccess}
            />
          </div>
        </div>

        {/* Mobile / Tablet Active Tab Stage */}
        <div className="flex-1 min-h-0 overflow-hidden lg:hidden">
          {mobileTab === 'sources' && (
            <ConversationSidebar
              workspace={activeWorkspace}
              conversations={conversations}
              activeConversationId={activeConversationId}
              onSelectConversation={(id) => {
                onSelectConversation(id);
                setMobileTab('chat');
              }}
              onNewConversation={() => {
                onNewConversation();
                setMobileTab('chat');
              }}
              onDeleteConversation={onDeleteConversation}
              documents={documents}
              activeDocumentId={activeDocument?.id ?? null}
              onSelectDocumentToView={(id) => {
                onSelectDocumentToView(id, 1);
                setMobileTab('pdf');
              }}
              onToggleSource={onToggleSource}
              onBulkToggleSources={onBulkToggleSources}
              onOpenUpload={onOpenUpload}
              className="w-full border-r-0"
            />
          )}

          {mobileTab === 'pdf' && (
            <PdfViewerPane
              workspaceId={activeWorkspace.id}
              document={activeDocument}
              pageNumber={activePageNumber}
              highlightedCitation={highlightedCitation}
              onClearHighlightedCitation={onClearHighlightedCitation}
              onChangePage={onChangePage}
              onSelectionAction={handleSelectionAction}
              onOpenUpload={onOpenUpload}
            />
          )}

          {mobileTab === 'chat' && (
            <ChatPanel
              workspace={activeWorkspace}
              messages={messages}
              activeSourceCount={activeSourceCount}
              composerValue={composerValue}
              onComposerChange={onComposerChange}
              onSubmitQuery={(q) => onSubmitQuery(q)}
              onClearConversation={onNewConversation}
              onCitationJump={handleCitationJumpMobileSafe}
              onRateMessage={onRateMessage}
              onRequestAudioOverview={onRequestAudioOverview}
              onCreateExplainerFromMessage={onCreateExplainerFromMessage}
              onSelectAllSources={() => onBulkToggleSources(true)}
              isSubmitting={isSubmitting}
              voiceState={voiceState}
              interimTranscript={interimTranscript}
              voiceError={voiceError}
              onToggleVoice={onToggleVoice}
              audioPlayer={audioPlayer}
              rateLimitBanner={rateLimitBanner}
              onDismissRateLimit={onDismissRateLimit}
              onCopySuccess={onCopySuccess}
            />
          )}
        </div>
      </div>
    </div>
  );
}
