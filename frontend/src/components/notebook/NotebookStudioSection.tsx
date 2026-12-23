import { useEffect, useRef, useState } from 'react';
import {
  CalendarClock, ChevronDown, Columns2, Copy, Download, Ellipsis, FolderInput, Lock,
  LockOpen, Moon, Plus, Settings, SlidersHorizontal, Sparkles, Star, Sun, Trash2, X,
  type LucideIcon,
} from 'lucide-react';
import type {
  Citation,
  DocumentItem,
  MediaArtifact,
  Message,
  QuerySelectedContext,
  QuotaSnapshot,
  User,
  VoiceState,
  Workspace,
} from '../../types/api';
import type { ThemeMode } from '../../hooks/useTheme';
import type { OverviewPlayer } from '../../hooks/useAudioOverviews';
import { WorkspaceTactileIcon } from '../dashboard/WorkspaceArtwork';
import { NavigationDialog, navigateMenu } from '../layout/NavigationDialog';
import { PanelFocusControls, PanelTabs, useWorkspaceLayout, WorkspacePanels } from '../layout/WorkspacePanels';
import { sourceFormat } from '../../utils/ragLogic';
import { BrandLogo } from '../common/BrandLogo';
import { DashboardSettingsPopover } from '../dashboard/DashboardSettingsPopover';
import { PdfViewerPane } from '../viewer/PdfViewerPane';
import { NotebookSourcesPanel } from './NotebookSourcesPanel';
import { NotebookChatPanel } from './NotebookChatPanel';
import { PageStart } from './PageStart';
import { NotebookStudioPanel, type SavedStudyNote } from './NotebookStudioPanel';

type PageAction = 'star' | 'lock' | 'move' | 'duplicate' | 'export' | 'delete' | 'due' | 'properties';

interface NotebookStudioSectionProps {
  spaceName?: string;
  onRenamePage: (name: string) => Promise<void>;
  notesByWorkspace: Record<string, SavedStudyNote[]>;
  setNotesByWorkspace: React.Dispatch<React.SetStateAction<Record<string, SavedStudyNote[]>>>;
  onPageAction: (action: PageAction) => void;
  user: User;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onGoHome: () => void;
  onLogout: () => void;
  workspaces: Workspace[];
  activeWorkspace: Workspace;
  onSelectWorkspace: (workspaceId: string) => void;
  onCreateWorkspace: () => void;
  onOpenCustomize: (focusTitle?: boolean) => void;
  documents: DocumentItem[];
  activeDocument: DocumentItem | null;
  activeDocumentId: string | null;
  activePageNumber: number;
  highlightedCitation: Citation | null;
  onClearHighlightedCitation: () => void;
  onChangePage: (page: number) => void;
  onSelectionAction: (ctx: QuerySelectedContext) => void;
  activeSourceCount: number;
  messages: Message[];
  mediaArtifacts: MediaArtifact[];
  composerValue: string;
  onComposerChange: (val: string) => void;
  onSubmitQuery: (overrideQuestion?: string) => void;
  onClearConversation: () => void;
  onCitationJump: (citation: Citation) => void;
  onRateMessage: (messageId: string, rating: 'up' | 'down') => void;
  onToggleSource: (docId: string, selected: boolean) => void;
  onBulkToggleSources: (selected: boolean) => void;
  onOpenDocumentInPdf: (docId: string) => void;
  onOpenDocumentsView: () => void;
  onRefresh: () => Promise<void>;
  onDeleteSource: (doc: DocumentItem) => Promise<void>;
  onOpenUpload: () => void;
  onOpenExplainerStudio: (prefillTopic?: string) => void;
  onOpenSettings: () => void;
  initialSplitPdfOpen?: boolean;
  isSubmitting: boolean;
  voiceState: VoiceState;
  interimTranscript: string;
  voiceError: string | null;
  onToggleVoice: () => void;
  audioPlayer: OverviewPlayer;
  quota: QuotaSnapshot | null;
  rateLimitBanner: { message: string; countdown: number } | null;
  onDismissRateLimit: () => void;
  onNotify: (msg: string, tone?: 'success' | 'warning' | 'error' | 'info') => void;
}

export function editedTime(updatedAt: string, now = Date.now()) {
  const edited = Date.parse(updatedAt);
  if (!Number.isFinite(edited)) return '';
  const minutes = Math.floor((now - edited) / 60000);
  if (minutes <= 0) return 'Edited just now';
  if (minutes < 60) return `Edited ${minutes}m ago`;
  if (minutes < 1440) return `Edited ${Math.floor(minutes / 60)}h ago`;
  return `Edited ${Math.floor(minutes / 1440)}d ago`;
}

export function PageTitle({
  page, breadcrumb, onRename, onError,
}: {
  page: Workspace;
  breadcrumb: string;
  onRename: (name: string) => Promise<void>;
  onError: (message: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  const submit = async (draft: string) => {
    setEditing(false);
    const name = draft.trim();
    if (!name) return onError('Page title cannot be empty.');
    if (name === page.name || page.is_locked) return;
    setSaving(true);
    try {
      await onRename(name);
    } catch {
      onError('Could not rename this page. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const edited = editedTime(page.updated_at, now);
  return (
    <div className="min-w-0 flex-1">
      {editing && !page.is_locked ? (
        <input
          autoFocus
          maxLength={160}
          aria-label="Page title"
          defaultValue={page.name}
          onFocus={(event) => event.target.select()}
          onBlur={(event) => void submit(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === 'Escape') event.currentTarget.value = page.name;
            if (event.key === 'Escape' || event.key === 'Enter') {
              event.preventDefault();
              event.stopPropagation();
              event.currentTarget.blur();
            }
          }}
          className="w-full py-0.5 rounded px-1 bg-[var(--bg-tile)] text-[15px] font-medium"
        />
      ) : (
        <button
          type="button"
          onClick={() => setEditing(true)}
          disabled={saving || page.is_locked}
          aria-label={`${page.is_locked ? 'Locked page' : 'Rename page'} ${page.name}`}
          title={page.name}
          className="flex items-center gap-1 max-w-full text-[15px] font-medium rounded enabled:hover:bg-[var(--bg-tile)]"
        >
          {page.is_locked && <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
          {page.is_starred && <Star className="w-3.5 h-3.5 shrink-0 fill-current text-[var(--status-warning)]" aria-hidden="true" />}
          <span className="truncate">{page.name}</span>
        </button>
      )}
      <div className="flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
        <span className="hidden sm:inline truncate" title={breadcrumb}>{breadcrumb}</span>
        {edited && <span className="hidden sm:inline" aria-hidden="true">·</span>}
        {saving ? <span role="status">Saving…</span> : edited && (
          <time className="shrink-0" dateTime={page.updated_at} title={new Date(page.updated_at).toLocaleString()}>
            {edited}
          </time>
        )}
      </div>
    </div>
  );
}

function PageMenu({
  page, onAction, onFocus, focused,
}: {
  page: Workspace;
  onAction: (action: PageAction) => void;
  onFocus?: () => void;
  focused: boolean;
}) {
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  const actions: [PageAction | 'focus', string, LucideIcon, boolean?][] = [
    ['star', page.is_starred ? 'Unstar page' : 'Star page', Star],
    ['lock', page.is_locked ? 'Unlock page' : 'Lock page', page.is_locked ? LockOpen : Lock],
    ['move', 'Move page…', FolderInput, page.is_locked],
    ['duplicate', 'Duplicate page', Copy],
    ['export', 'Export Markdown', Download],
    ['due', 'Set due date…', CalendarClock, page.is_locked],
    ['properties', 'Page properties…', SlidersHorizontal, page.is_locked],
    ['focus', focused ? 'Restore layout' : 'Focus mode', Columns2],
    ['delete', 'Delete page…', Trash2, page.is_locked],
  ];
  return (
    <>
      <button
        type="button"
        aria-label="Page actions"
        aria-expanded={Boolean(anchor)}
        aria-haspopup="menu"
        onClick={(event) => setAnchor(event.currentTarget.getBoundingClientRect())}
        className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-[var(--bg-tile)]"
      >
        <Ellipsis size={18} aria-hidden="true" />
      </button>
      {anchor && (
        <NavigationDialog title="Page actions" anchor={anchor} onDismiss={() => setAnchor(null)}>
          <div role="menu" aria-label="Page actions" onKeyDown={navigateMenu} className="p-1.5">
            {actions.map(([action, label, Icon, disabled]) => {
              if (action === 'focus' && !onFocus) return null;
              return (
                <button
                  type="button"
                  key={action}
                  role="menuitem"
                  disabled={disabled}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-lg enabled:hover:bg-[var(--bg-tile)] disabled:opacity-50"
                  onClick={() => {
                    setAnchor(null);
                    if (action === 'focus') onFocus?.();
                    else onAction(action);
                  }}
                >
                  <Icon aria-hidden="true" size={15} />
                  {label}
                </button>
              );
            })}
          </div>
        </NavigationDialog>
      )}
    </>
  );
}

export function NotebookStudioSection({
  spaceName,
  onRenamePage,
  onPageAction,
  notesByWorkspace,
  setNotesByWorkspace,
  user,
  theme,
  onToggleTheme,
  onGoHome,
  onLogout,
  workspaces,
  activeWorkspace,
  onSelectWorkspace,
  onCreateWorkspace,
  onOpenCustomize,
  documents,
  activeDocument,
  activeDocumentId,
  activePageNumber,
  highlightedCitation,
  onClearHighlightedCitation,
  onChangePage,
  onSelectionAction,
  activeSourceCount,
  messages,
  mediaArtifacts,
  composerValue,
  onComposerChange,
  onSubmitQuery,
  onClearConversation,
  onCitationJump,
  onRateMessage,
  onToggleSource,
  onBulkToggleSources,
  onOpenDocumentInPdf,
  onOpenDocumentsView,
  onRefresh,
  onDeleteSource,
  onOpenUpload,
  onOpenExplainerStudio,
  onOpenSettings,
  initialSplitPdfOpen = false,
  isSubmitting,
  voiceState,
  interimTranscript,
  voiceError,
  onToggleVoice,
  audioPlayer,
  quota,
  rateLimitBanner,
  onDismissRateLimit,
  onNotify,
}: NotebookStudioSectionProps) {
  const { ref, width, layout, update, compact } = useWorkspaceLayout(
    'notebook', user.id, activeWorkspace.id, initialSplitPdfOpen
  );
  const { sourcesCollapsed, focus, mobileTab, splitPdfOpen } = layout;
  // Make room for the PDF without overwriting the normal three-panel preference.
  const autoHideStudio = splitPdfOpen && width > 0 && width < 1340 && !sourcesCollapsed;
  const studioCollapsed = layout.studioCollapsed || autoHideStudio;
  const showStudio = () => {
    if (compact) update({ mobileTab: 'studio' });
    else update({
      focus: 'split', studioCollapsed: false, sourcesCollapsed: sourcesCollapsed || autoHideStudio,
    });
  };
  const [wsMenuOpen, setWsMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const settingsBtnRef = useRef<HTMLButtonElement | null>(null);

  const workspaceNotes = notesByWorkspace[activeWorkspace.id] ?? [];

  const quotaNearLimit =
    Boolean(rateLimitBanner) || (quota ? quota.rpm_used >= quota.rpm_limit - 2 : false);

  const initials = user.full_name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const activateSplitPdf = () => {
    if (compact) update({ mobileTab: 'pdf' });
    else update({ splitPdfOpen: true, focus: 'split' });
  };

  const handleToggleSplitPdf = () => {
    if (splitPdfOpen && focus === 'split') update({ splitPdfOpen: false });
    else activateSplitPdf();
  };

  const handleInlineCitationJump = (citation: Citation) => {
    onCitationJump(citation);
    activateSplitPdf();
  };

  const handleInlineOpenDocInPdf = (docId: string) => {
    onOpenDocumentInPdf(docId);
    activateSplitPdf();
  };

  const handleSaveToNote = (title: string, content: string, citations: Citation[]) => {
    const newNote: SavedStudyNote = {
      id: `note_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      workspace_id: activeWorkspace.id,
      kind: 'note',
      title: title || `${activeWorkspace.subject_code} Study Note`,
      content,
      citations,
      created_at: new Date().toISOString(),
    };
    setNotesByWorkspace((prev) => ({
      ...prev,
      [activeWorkspace.id]: [newNote, ...(prev[activeWorkspace.id] ?? [])],
    }));
    onNotify('Saved note to Studio', 'success');
  };

  const handleAddQuickNote = (kind: SavedStudyNote['kind']) => {
    const templates: Record<SavedStudyNote['kind'], { title: string; content: string }> = {
      note: {
        title: `${activeWorkspace.subject_code} Revision Note`,
        content: `Key concepts captured from ${activeSourceCount} active sources in ${activeWorkspace.name}. Review citations before exam viva.`,
      },
      study_guide: {
        title: `${activeWorkspace.subject_code} Exam Study Guide`,
        content:
          activeWorkspace.subject_code === 'CS302'
            ? '1. TCP Tahoe vs Reno congestion window resets (Unit3_TCP.pdf p.7)\n2. AIMD additive increase (+1 MSS/RTT) & multiplicative decrease (cwnd/2)\n3. Dijkstra Link-State shortest-path tree relaxation (Unit4_Routing.pdf p.4)'
            : activeWorkspace.subject_code === 'CS304'
              ? '1. 3NF vs BCNF decomposition criteria (DBMS_Normalization.pdf p.4)\n2. ACID atomicity & write-ahead logging recovery\n3. Strict 2PL lock retention until commit'
              : `Structured revision outline compiled from ${activeSourceCount} active sources in ${activeWorkspace.name}.`,
      },
      briefing_doc: {
        title: `${activeWorkspace.name} — Briefing Doc`,
        content: `Executive overview synthesizing core theorems, algorithmic tradeoffs, and definitions across your ${activeSourceCount} selected ${activeWorkspace.subject_code} sources.`,
      },
      faq: {
        title: `${activeWorkspace.subject_code} High-Yield Exam FAQ`,
        content:
          activeWorkspace.subject_code === 'CS302'
            ? 'Q: Why does TCP Reno avoid dropping cwnd to 1 MSS on 3 duplicate ACKs?\nA: Duplicate ACKs confirm packets are still leaving the network, so Fast Recovery halves cwnd to ssthresh instead of restarting Slow Start.'
            : `Frequently asked exam questions grounded strictly in ${activeWorkspace.name} course handouts.`,
      },
    };

    const tpl = templates[kind];
    const newNote: SavedStudyNote = {
      id: `note_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      workspace_id: activeWorkspace.id,
      kind,
      title: tpl.title,
      content: tpl.content,
      citations: [],
      created_at: new Date().toISOString(),
    };
    setNotesByWorkspace((prev) => ({
      ...prev,
      [activeWorkspace.id]: [newNote, ...(prev[activeWorkspace.id] ?? [])],
    }));
    onNotify(`Created ${kind.replace('_', ' ')} in Studio`, 'success');
  };

  const handleDeleteNote = (noteId: string) => {
    setNotesByWorkspace((prev) => ({
      ...prev,
      [activeWorkspace.id]: (prev[activeWorkspace.id] ?? []).filter((n) => n.id !== noteId),
    }));
    onNotify('Note removed from Studio', 'info');
  };

  const nonFeaturedWorkspaces = workspaces.filter((w) => !w.is_featured);

  const viewerLabel = sourceFormat(activeDocument);
  const parent = workspaces.find((ws) => ws.id === activeWorkspace.parent_id);
  const breadcrumb = [spaceName || 'Private', parent?.name].filter(Boolean).join(' / ');
  const sources = (
    <NotebookSourcesPanel
      onRefresh={onRefresh}
      onDeleteSource={onDeleteSource}
      workspace={activeWorkspace}
      documents={documents}
      activeDocumentId={activeDocumentId}
      className={compact ? 'w-full!' : ''}
      collapsed={!compact && sourcesCollapsed}
      onToggleCollapse={() => update(compact ? { mobileTab: 'chat' } : { sourcesCollapsed: !sourcesCollapsed })}
      onToggleSource={onToggleSource}
      onBulkToggleSources={onBulkToggleSources}
      onOpenDocumentInPdf={handleInlineOpenDocInPdf}
      onOpenUpload={onOpenUpload}
      onOpenDocumentsManager={onOpenDocumentsView}
    />
  );
  const studio = (
    <NotebookStudioPanel
      activeSourceCount={activeSourceCount}
      artifacts={mediaArtifacts}
      notes={workspaceNotes}
      className={compact ? 'w-full!' : ''}
      collapsed={!compact && studioCollapsed}
      onToggleCollapse={() => {
        if (compact) update({ mobileTab: 'chat' });
        else if (studioCollapsed) showStudio();
        else update({ studioCollapsed: true });
      }}
      onAddQuickNote={handleAddQuickNote}
      onDeleteNote={handleDeleteNote}
      onOpenExplainerStudio={onOpenExplainerStudio}
      audioPlayer={audioPlayer}
    />
  );
  const pdf = (
    <div className="flex-1 min-w-0 h-full rounded-[20px] bg-[var(--bg-island)] border border-[var(--border-hairline)] overflow-hidden flex flex-col">
      <div className="px-4 py-2.5 flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-island)] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Columns2 className="w-4 h-4 text-[var(--accent-sky)] shrink-0" />
          <span className="text-[13.5px] font-medium text-[var(--text-primary)] truncate">
            {activeDocument ? activeDocument.original_filename : 'Source viewer'}
          </span>
        </div>
        <button
          type="button"
          onClick={() => update(compact ? { mobileTab: 'chat' } : { splitPdfOpen: false, focus: 'split' })}
          aria-label={`Close Split ${viewerLabel} pane`}
          title={`Close Split ${viewerLabel} pane`}
          className="p-1.5 rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-tile)] transition-colors shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="flex-1 min-h-0 flex overflow-hidden [&>*]:flex-1">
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
          onSelectionAction={(context) => {
            onSelectionAction(context);
            if (compact) update({ mobileTab: 'chat' });
            else if (focus === 'pdf') update({ focus: 'split' });
          }}
          onOpenUpload={onOpenUpload}
        />
      </div>
    </div>
  );
  const chat = (
    <NotebookChatPanel
      workspace={activeWorkspace}
      messages={messages}
      activeSourceCount={activeSourceCount}
      composerValue={composerValue}
      onComposerChange={onComposerChange}
      onSubmitQuery={onSubmitQuery}
      onClearConversation={onClearConversation}
      onCitationJump={handleInlineCitationJump}
      onRateMessage={onRateMessage}
      onSaveToNote={handleSaveToNote}
      onTriggerStudioAudio={() => {
        showStudio();
        audioPlayer.toggle(null);
      }}
      onOpenCustomize={() => onOpenCustomize(false)}
      onSelectAllSources={() => onBulkToggleSources(true)}
      isSubmitting={isSubmitting}
      voiceState={voiceState}
      interimTranscript={interimTranscript}
      voiceError={voiceError}
      onToggleVoice={onToggleVoice}
      audioPlayer={audioPlayer}
      rateLimitBanner={rateLimitBanner}
      onDismissRateLimit={onDismissRateLimit}
      onCopySuccess={(msg) => onNotify(msg, 'success')}
    />
  );

  return (
    <div
      ref={ref}
      className="flex-1 min-w-0 h-full flex flex-col overflow-hidden bg-[var(--bg-obsidian-canvas)] text-[var(--text-primary)] selection:bg-[#2563EB]/30 transition-colors"
      onClick={() => {
        if (wsMenuOpen) setWsMenuOpen(false);
      }}
    >
      {/* Top Bar (56px, px-4) */}
      <header className="h-[56px] px-3 sm:px-4 bg-[var(--bg-obsidian-canvas)] flex items-center justify-between gap-2 sm:gap-3 shrink-0">
        {/* Home, editable workspace title and subject code */}
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={onGoHome}
            aria-label="Back to CampusDocs Workspaces Home"
            title="Back to Workspaces Dashboard"
            className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--bg-tile)] transition-colors shrink-0"
          >
            <BrandLogo size={26} />
          </button>

          {!compact && (
            <button
              type="button"
              disabled={activeWorkspace.is_locked}
              aria-label="Customize page icon"
              onClick={() => onOpenCustomize(false)}
              className="shrink-0"
            >
              <WorkspaceTactileIcon icon={activeWorkspace.icon} size={24} />
            </button>
          )}
          <PageTitle
            key={activeWorkspace.id}
            page={activeWorkspace}
            breadcrumb={breadcrumb}
            onRename={onRenamePage}
            onError={(message) => onNotify(message, 'error')}
          />

          <div className="relative hidden md:flex items-center shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSettingsOpen(false);
                setWsMenuOpen((o) => !o);
              }}
              aria-label="Switch subject workspace"
              aria-expanded={wsMenuOpen}
              className="h-7 px-2.5 rounded-full bg-[var(--bg-island)] hover:bg-[var(--bg-tile)] border border-[var(--border-subtle)] inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[var(--text-secondary)] transition-colors"
            >
              <span className="max-w-20 truncate font-mono-code text-[var(--text-primary)]">
                {activeWorkspace.subject_code}
              </span>
              <ChevronDown className="w-3 h-3 text-[var(--text-muted)]" />
            </button>

            {wsMenuOpen && (
              <div
                onClick={(e) => e.stopPropagation()}
                role="menu"
                className="absolute left-0 top-[calc(100%+8px)] w-[270px] py-1.5 rounded-[16px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] z-50"
                style={{ boxShadow: 'var(--shadow-popover)' }}
              >
                <div className="px-3.5 py-1.5 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  Switch Subject Workspace
                </div>
                <div className="max-h-[240px] overflow-y-auto">
                  {nonFeaturedWorkspaces.map((ws) => (
                    <button
                      key={ws.id}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setWsMenuOpen(false);
                        onSelectWorkspace(ws.id);
                      }}
                      className={`w-full px-3.5 py-2 text-left text-[13px] hover:bg-[var(--bg-tile)] flex items-center justify-between gap-2 transition-colors ${
                        ws.id === activeWorkspace.id
                          ? 'bg-[var(--accent-soft)] text-[var(--accent-sky)] font-medium'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      <span className="truncate">{ws.name}</span>
                      <span className="font-mono-code text-[10.5px] text-[var(--text-muted)] shrink-0">
                        {ws.subject_code}
                      </span>
                    </button>
                  ))}
                </div>
                <div className="border-t border-[var(--border-subtle)] my-1" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setWsMenuOpen(false);
                    onCreateWorkspace();
                  }}
                  className="w-full px-3.5 py-2 text-left text-[13px] text-[var(--accent-sky)] hover:bg-[var(--bg-tile)] flex items-center gap-2"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New subject workspace</span>
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-0.5 sm:gap-2 shrink-0">
          <div
            className="hidden 2xl:inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-[var(--bg-island)] border border-[var(--border-subtle)] text-[12px] font-medium text-[var(--text-secondary)] whitespace-nowrap"
            title="Sole LLM provider: Google Gemini Free Tier"
          >
            <Sparkles className="w-3.5 h-3.5 text-[var(--accent-sky)]" />
            <span>Gemini · Free Tier</span>
          </div>

          <button
            type="button"
            onClick={onOpenSettings}
            className="hidden xl:inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-[var(--bg-island)] hover:bg-[var(--bg-tile)] border border-[var(--border-subtle)] text-[12px] font-medium text-[var(--text-primary)] whitespace-nowrap transition-colors"
            title="View Gemini Free-Tier RPM/RPD quota"
          >
            <span
              className="w-2 h-2 rounded-full"
              style={{
                backgroundColor: quotaNearLimit ? 'var(--status-warning)' : quota ? 'var(--status-success)' : 'var(--text-muted)',
              }}
              aria-hidden="true"
            />
            <span className="font-mono-code text-[11.5px]">
              {quotaNearLimit ? 'Quota: Cooldown' : quota ? 'Quota: OK' : 'Quota'}
            </span>
          </button>

          {!compact && (
            <>
              <PanelFocusControls viewerLabel={viewerLabel} focus={focus} onFocus={(next) => update({ focus: next })} />
              <button
                type="button"
                onClick={handleToggleSplitPdf}
                aria-pressed={splitPdfOpen && focus === 'split'}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full border text-[12.5px] font-medium whitespace-nowrap bg-[var(--bg-island)] hover:bg-[var(--bg-tile)] border-[var(--border-subtle)] aria-pressed:bg-[var(--accent-soft)] aria-pressed:text-[var(--accent-sky)]"
              >
                <Columns2 className="w-3.5 h-3.5" />
                Split {viewerLabel}
              </button>
            </>
          )}
          <PageMenu
            key={activeWorkspace.id}
            page={activeWorkspace}
            onAction={onPageAction}
            focused={focus !== 'split'}
            onFocus={compact ? undefined : () => update({ focus: focus === 'split' ? 'chat' : 'split' })}
          />
          <button
            type="button"
            onClick={() => onOpenCustomize(false)}
            disabled={activeWorkspace.is_locked}
            aria-label="Customize"
            className="inline-flex items-center gap-1.5 h-8 px-2 sm:px-3 disabled:opacity-50 rounded-full bg-[var(--bg-island)] hover:bg-[var(--bg-tile)] border border-[var(--border-subtle)] text-[12.5px] font-medium text-[var(--text-primary)] whitespace-nowrap transition-colors"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
            <span className="hidden sm:inline">Customize</span>
          </button>

          {/* Quick Theme Switcher */}
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="hidden sm:flex w-8 h-8 rounded-full items-center justify-center bg-[var(--bg-island)] hover:bg-[var(--bg-tile)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors shrink-0"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-[#FDD663]" />
            ) : (
              <Moon className="w-4 h-4 text-[#1B57D0]" />
            )}
          </button>

          {/* Settings Gear + Popover */}
          <div className="relative">
            <button
              ref={settingsBtnRef}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setWsMenuOpen(false);
                setSettingsOpen((o) => !o);
              }}
              aria-label="Open workspace settings"
              aria-expanded={settingsOpen}
              className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                settingsOpen
                  ? 'bg-[var(--bg-tile)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-tile)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Settings className="w-[17px] h-[17px]" />
            </button>

            <DashboardSettingsPopover
              isOpen={settingsOpen}
              onClose={() => setSettingsOpen(false)}
              quota={quota}
              theme={theme}
              onToggleTheme={onToggleTheme}
              onOpenDiagnosticsModal={onOpenSettings}
              onNotify={onNotify}
              anchorRef={settingsBtnRef}
            />
          </div>

          {/* User Avatar (32px emerald-ringed pill) */}
          <button
            type="button"
            onClick={onLogout}
            title={`${user.full_name} (${user.email}) — Click to sign out`}
            aria-label={`Account ${user.full_name}`}
            className="w-8 h-8 rounded-full bg-[var(--bg-island)] text-[var(--text-primary)] text-[11.5px] font-semibold flex items-center justify-center shrink-0 ring-2 ring-[#00C896] hover:opacity-90 transition-opacity"
          >
            {initials}
          </button>
        </div>
      </header>
      <PageStart page={activeWorkspace} hasSources={documents.length > 0}
        onUpload={onOpenUpload} onEdit={() => onPageAction('properties')} />

      {compact ? (
        <>
          <PanelTabs
            viewerLabel={viewerLabel}
            view="notebook"
            active={mobileTab}
            onChange={(tab) => update({ mobileTab: tab })}
            sourceCount={activeSourceCount}
          />
          <div
            role="tabpanel"
            id="active-mobile-panel"
            aria-labelledby={`panel-tab-${mobileTab}`}
            className="flex-1 min-h-0 px-2 pb-2 overflow-hidden flex"
          >
            {({ sources, studio, chat, pdf })[mobileTab]}
          </div>
        </>
      ) : (
        <div className="flex flex-1 min-h-0 gap-3 px-3 pb-3 overflow-hidden">
          {focus === 'split' && sources}
          <WorkspacePanels
            viewerLabel={viewerLabel}
            layout={layout}
            onResize={(pdfWidthPct) => update({ pdfWidthPct })}
            pdf={pdf}
            chat={chat}
          />
          {focus === 'split' && studio}
        </div>
      )}
    </div>
  );
}
