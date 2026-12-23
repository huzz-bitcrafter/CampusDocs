import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { PanelFocusControls, PanelTabs, useWorkspaceLayout, WorkspacePanels } from '../components/layout/WorkspacePanels';
import { StudyToolsDrawer } from '../components/study/StudyToolsDrawer';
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
import { sourceFormat } from '../utils/ragLogic';
import { ConversationSidebar } from '../components/layout/ConversationSidebar';
import { TopHeaderBar } from '../components/layout/TopHeaderBar';
import { PdfViewerPane } from '../components/viewer/PdfViewerPane';
import { ChatPanel } from '../components/chat/ChatPanel';
import type { OverviewPlayer } from '../hooks/useAudioOverviews';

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
  onCreateExplainerFromMessage: (message: Message) => void;
  isSubmitting: boolean;
  voiceState: VoiceState;
  interimTranscript: string;
  voiceError: string | null;
  onToggleVoice: () => void;
  audioPlayer: OverviewPlayer;
  quota: QuotaSnapshot | null;
  rateLimitBanner: { message: string; countdown: number } | null;
  onDismissRateLimit: () => void;
  onOpenDocumentsView: () => void;
  onRefresh: () => Promise<void>;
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
  onRefresh,
  onOpenUpload,
  onToggleStudio,
  studioOpen,
  onOpenSettings,
  onCopySuccess,
}: WorkspacePageProps) {
  const { ref, layout, update, compact } = useWorkspaceLayout(
    'workspace', activeWorkspace.user_id, activeWorkspace.id
  );
  const [toolsOpen, setToolsOpen] = useState(false);
  const { focus, mobileTab } = layout;
  const showSources = !compact && !layout.sourcesCollapsed && focus === 'split';
  const viewerLabel = sourceFormat(activeDocument);
  const usableDocs = documents.filter(
    (d) => d.status === 'ready' || d.status === 'low_quality_warning'
  );

  const handleSelectionAction = (ctx: QuerySelectedContext) => {
    const prompt = `${ctx.action ?? 'Explain'} this passage from ${ctx.file_name} (p. ${ctx.page_number}): "${ctx.excerpt.slice(0, 140)}..."`;
    onSubmitQuery(prompt, ctx);
    if (compact) update({ mobileTab: 'chat' });
    else if (focus === 'pdf') update({ focus: 'split' });
  };

  const revealPdf = () => {
    if (compact) update({ mobileTab: 'pdf' });
    else if (focus === 'chat') update({ focus: 'split' });
  };

  const showDocument = (id: string) => {
    onSelectDocumentToView(id, 1);
    revealPdf();
  };

  const handleCitationJumpMobileSafe = (citation: Citation) => {
    onCitationJump(citation);
    revealPdf();
  };

  const sources = (
    <ConversationSidebar
      workspace={activeWorkspace}
      conversations={conversations}
      activeConversationId={activeConversationId}
      onSelectConversation={(id) => {
        onSelectConversation(id);
        if (compact || focus === 'pdf') update({ mobileTab: 'chat', focus: 'split' });
      }}
      onNewConversation={() => {
        onNewConversation();
        if (compact || focus === 'pdf') update({ mobileTab: 'chat', focus: 'split' });
      }}
      onDeleteConversation={onDeleteConversation}
      documents={documents}
      activeDocumentId={activeDocument?.id ?? null}
      onSelectDocumentToView={showDocument}
      onToggleSource={onToggleSource}
      onBulkToggleSources={onBulkToggleSources}
      onOpenUpload={onOpenUpload}
      onCollapse={compact ? undefined : () => update({ sourcesCollapsed: true })}
      className={compact ? 'w-full! border-r-0' : ''}
    />
  );
  const pdf = (
    <PdfViewerPane
      onRefresh={onRefresh}
      locked={activeWorkspace.is_locked}
      aiEnabled={activeWorkspace.ai_enabled}
      workspaceId={activeWorkspace.id}
      document={activeDocument}
      pageNumber={activePageNumber}
      highlightedCitation={highlightedCitation}
      onClearHighlightedCitation={onClearHighlightedCitation}
      onChangePage={onChangePage}
      onSelectionAction={handleSelectionAction}
      onOpenUpload={onOpenUpload}
    />
  );
  const chat = (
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
  );

  return (
    <div ref={ref} className="flex-1 flex min-w-0 h-full overflow-hidden">
      {showSources && sources}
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
          onSelectActiveDocument={showDocument}
          onOpenDocumentsView={onOpenDocumentsView}
          onToggleStudio={onToggleStudio}
          studioOpen={studioOpen}
          onOpenSettings={onOpenSettings}
          sidebarCollapsed={!compact && !showSources}
          onExpandSidebar={() => update({ sourcesCollapsed: false, focus: 'split' })}
          rateLimitActive={Boolean(rateLimitBanner)}
        />

        {compact ? (
          <>
            <PanelTabs
              viewerLabel={viewerLabel}
              view="workspace"
              active={mobileTab}
              onChange={(tab) => update({ mobileTab: tab })}
              sourceCount={activeSourceCount}
            />
            <div
              role="tabpanel"
              id="active-mobile-panel"
              aria-labelledby={`panel-tab-${mobileTab}`}
              className="flex-1 min-h-0 overflow-hidden"
            >
              {mobileTab === 'sources' ? sources : mobileTab === 'pdf' ? pdf : chat}
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center justify-end gap-2 px-3 py-1 border-b border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => setToolsOpen(true)}
                aria-label="Open study tools"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-tile)] text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-primary)]"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Study Tools
              </button>
              <PanelFocusControls viewerLabel={viewerLabel} focus={focus} onFocus={(next) => update({ focus: next })} />
            </div>
            <WorkspacePanels
              viewerLabel={viewerLabel}
              layout={layout}
              onResize={(pdfWidthPct) => update({ pdfWidthPct })}
              pdf={pdf}
              chat={chat}
            />
          </>
        )}
      </div>
      <StudyToolsDrawer
        workspaceId={activeWorkspace.id}
        open={toolsOpen}
        onClose={() => setToolsOpen(false)}
        onNotify={(msg) => onCopySuccess(msg)}
      />
    </div>
  );
}
