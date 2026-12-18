import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  Columns2,
  FileText,
  Film,
  Lock,
  MessageSquare,
  Moon,
  Plus,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Sun,
  X,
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
import type { PlaybackSpeed } from '../../hooks/useAudioPlayer';
import { CampusDocsWaveMark } from '../dashboard/WorkspaceArtwork';
import { DashboardSettingsPopover } from '../dashboard/DashboardSettingsPopover';
import { PdfViewerPane } from '../viewer/PdfViewerPane';
import { NotebookSourcesPanel } from './NotebookSourcesPanel';
import { NotebookChatPanel } from './NotebookChatPanel';
import { NotebookStudioPanel, type SavedStudyNote } from './NotebookStudioPanel';

interface NotebookStudioSectionProps {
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
  onRequestAudioOverview: (messageId: string) => Promise<void>;
  onToggleSource: (docId: string, selected: boolean) => void;
  onBulkToggleSources: (selected: boolean) => void;
  onOpenDocumentInPdf: (docId: string) => void;
  onOpenDocumentsView: () => void;
  onOpenUpload: () => void;
  onOpenExplainerStudio: (prefillTopic?: string) => void;
  onOpenSettings: () => void;
  initialSplitPdfOpen?: boolean;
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
  onNotify: (msg: string, tone?: 'success' | 'warning' | 'error' | 'info') => void;
}

export function NotebookStudioSection({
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
  onRequestAudioOverview,
  onToggleSource,
  onBulkToggleSources,
  onOpenDocumentInPdf,
  onOpenDocumentsView,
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
  const [sourcesCollapsed, setSourcesCollapsed] = useState(false);
  const [studioCollapsed, setStudioCollapsed] = useState(false);
  const [splitPdfOpen, setSplitPdfOpen] = useState(initialSplitPdfOpen);
  const [mobileTab, setMobileTab] = useState<'sources' | 'chat' | 'pdf' | 'studio'>('chat');
  const [wsMenuOpen, setWsMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const settingsBtnRef = useRef<HTMLButtonElement | null>(null);
  const deepDiveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (deepDiveTimerRef.current !== null) {
        window.clearTimeout(deepDiveTimerRef.current);
        deepDiveTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    setSplitPdfOpen(initialSplitPdfOpen);
  }, [initialSplitPdfOpen, activeWorkspace.id]);

  const [notesByWorkspace, setNotesByWorkspace] = useState<Record<string, SavedStudyNote[]>>({});
  const [deepDiveByWorkspace, setDeepDiveByWorkspace] = useState<
    Record<
      string,
      {
        status: 'idle' | 'generating' | 'ready';
        script: string;
        durationSec: number;
        customFocus: string;
      }
    >
  >({});

  const workspaceNotes = notesByWorkspace[activeWorkspace.id] ?? [];
  const deepDiveAudio = deepDiveByWorkspace[activeWorkspace.id] ?? {
    status: 'idle',
    script: '',
    durationSec: 45,
    customFocus: '',
  };

  const quotaNearLimit =
    Boolean(rateLimitBanner) || (quota ? quota.rpm_used >= quota.rpm_limit - 2 : false);

  const initials = user.full_name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const activateSplitPdf = () => {
    setSplitPdfOpen(true);
    setMobileTab('pdf');
    if (window.innerWidth < 1560) {
      setStudioCollapsed(true);
    }
  };

  const handleToggleSplitPdf = () => {
    if (splitPdfOpen) {
      setSplitPdfOpen(false);
      setStudioCollapsed(false);
    } else {
      activateSplitPdf();
    }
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
        content: `Key concepts captured from ${activeSourceCount} active PDFs in ${activeWorkspace.name}. Review citations before exam viva.`,
      },
      study_guide: {
        title: `${activeWorkspace.subject_code} Exam Study Guide`,
        content:
          activeWorkspace.subject_code === 'CS302'
            ? '1. TCP Tahoe vs Reno congestion window resets (Unit3_TCP.pdf p.7)\n2. AIMD additive increase (+1 MSS/RTT) & multiplicative decrease (cwnd/2)\n3. Dijkstra Link-State shortest-path tree relaxation (Unit4_Routing.pdf p.4)'
            : activeWorkspace.subject_code === 'CS304'
              ? '1. 3NF vs BCNF decomposition criteria (DBMS_Normalization.pdf p.4)\n2. ACID atomicity & write-ahead logging recovery\n3. Strict 2PL lock retention until commit'
              : `Structured revision outline compiled from ${activeSourceCount} active PDF sources in ${activeWorkspace.name}.`,
      },
      briefing_doc: {
        title: `${activeWorkspace.name} — Briefing Doc`,
        content: `Executive overview synthesizing core theorems, algorithmic tradeoffs, and definitions across your ${activeSourceCount} selected ${activeWorkspace.subject_code} PDFs.`,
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

  const handleGenerateDeepDive = (customFocus: string) => {
    if (activeSourceCount === 0) {
      onNotify('Select at least one PDF source first', 'warning');
      return;
    }
    const wsId = activeWorkspace.id;
    setDeepDiveByWorkspace((prev) => ({
      ...prev,
      [wsId]: {
        status: 'generating',
        script: '',
        durationSec: 48,
        customFocus,
      },
    }));
    onNotify('Generating Deep Dive Audio Overview…', 'info');

    if (deepDiveTimerRef.current !== null) {
      window.clearTimeout(deepDiveTimerRef.current);
    }
    deepDiveTimerRef.current = window.setTimeout(() => {
      deepDiveTimerRef.current = null;
      const focusLine = customFocus ? ` Focusing specifically on ${customFocus}.` : '';
      const script =
        activeWorkspace.subject_code === 'CS302'
          ? `Welcome to your CampusDocs Deep Dive for Computer Networks.${focusLine} Today we unpack Unit 3 TCP congestion control across your active lecture PDFs. Notice the core contrast between TCP Tahoe and TCP Reno: on three duplicate acknowledgements, Tahoe resets the congestion window all the way back to one MSS, whereas Reno enters Fast Recovery and halves the window to ssthresh—preserving pipeline throughput.`
          : `Welcome to your CampusDocs Deep Dive for ${activeWorkspace.name}.${focusLine} Based strictly on your ${activeSourceCount} selected PDF sources, this briefing connects the foundational definitions, step-by-step algorithms, and exam-critical edge cases covered in your syllabus.`;

      setDeepDiveByWorkspace((prev) => ({
        ...prev,
        [wsId]: {
          status: 'ready',
          script,
          durationSec: 48,
          customFocus,
        },
      }));
      audioPlayer.play(`deep_dive_${wsId}`, script, 48);
      onNotify('Deep Dive Audio Overview ready', 'success');
    }, 950);
  };

  const nonFeaturedWorkspaces = workspaces.filter((w) => !w.is_featured);

  return (
    <div
      className="flex-1 min-w-0 h-full flex flex-col overflow-hidden bg-[var(--bg-obsidian-canvas)] text-[var(--text-primary)] selection:bg-[#2563EB]/30 transition-colors"
      onClick={() => {
        if (wsMenuOpen) setWsMenuOpen(false);
      }}
    >
      {/* Top Bar (56px, px-4) */}
      <header className="h-[56px] px-3 sm:px-4 bg-[var(--bg-obsidian-canvas)] flex items-center justify-between gap-2 sm:gap-3 shrink-0">
        {/* Left: CampusDocs Wave Logo (Back Home) + Editable Workspace Title + CS302 / Private Pill */}
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={onGoHome}
            aria-label="Back to CampusDocs Workspaces Home"
            title="Back to Workspaces Dashboard"
            className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--bg-tile)] transition-colors shrink-0"
          >
            <CampusDocsWaveMark className="w-[26px] h-[26px]" />
          </button>

          <button
            type="button"
            onClick={() => onOpenCustomize(true)}
            title="Click to rename or customize workspace"
            className="text-[15px] sm:text-[18px] font-medium tracking-[-0.015em] text-[var(--text-primary)] hover:bg-[var(--bg-tile)] px-2 py-1 -ml-1 rounded-lg truncate max-w-[165px] sm:max-w-[320px] md:max-w-[380px] transition-colors text-left"
          >
            {activeWorkspace.name}
          </button>

          {/* Subtle CS302 / Private pill badge + quick workspace switcher */}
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
              <Lock className="w-3 h-3 text-[var(--text-muted)]" />
              <span className="font-mono-code text-[var(--text-primary)]">
                {activeWorkspace.subject_code}
              </span>
              <span className="text-[var(--text-muted)]">·</span>
              <span className="text-[var(--text-muted)]">Private</span>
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

        {/* Right: Gemini Free Tier, Quota: OK, Split PDF, Customize, Theme Toggle, Settings Gear, Avatar */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div
            className="hidden xl:inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-[var(--bg-island)] border border-[var(--border-subtle)] text-[12px] font-medium text-[var(--text-secondary)] whitespace-nowrap"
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
                backgroundColor: quotaNearLimit ? 'var(--status-warning)' : 'var(--status-success)',
              }}
              aria-hidden="true"
            />
            <span className="font-mono-code text-[11.5px]">
              {quotaNearLimit ? 'Quota: Cooldown' : 'Quota: OK'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleToggleSplitPdf}
            aria-pressed={splitPdfOpen}
            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-full border text-[12.5px] font-medium whitespace-nowrap transition-colors ${
              splitPdfOpen
                ? 'bg-[var(--accent-soft)] border-[var(--accent-sky)]/40 text-[var(--accent-sky)]'
                : 'bg-[var(--bg-island)] hover:bg-[var(--bg-tile)] border-[var(--border-subtle)] text-[var(--text-primary)]'
            }`}
          >
            <Columns2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Split PDF</span>
            <span className="sm:hidden">PDF</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenCustomize(false)}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-[var(--bg-island)] hover:bg-[var(--bg-tile)] border border-[var(--border-subtle)] text-[12.5px] font-medium text-[var(--text-primary)] whitespace-nowrap transition-colors"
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
            className="w-8 h-8 rounded-full flex items-center justify-center bg-[var(--bg-island)] hover:bg-[var(--bg-tile)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors shrink-0"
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

      {/* Mobile / Tablet Tab Switcher (< 1024px) */}
      <div
        role="tablist"
        aria-label="Workspace mobile panels"
        className="lg:hidden mx-3 mb-2 grid grid-cols-4 p-1 rounded-full bg-[var(--bg-island)] border border-[var(--border-subtle)] shrink-0"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'sources'}
          onClick={() => setMobileTab('sources')}
          className={`py-1.5 rounded-full text-[12px] font-medium flex items-center justify-center gap-1.5 transition-colors ${
            mobileTab === 'sources'
              ? 'bg-[var(--bg-tile)] text-[var(--text-primary)]'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>Sources</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'chat'}
          onClick={() => setMobileTab('chat')}
          className={`py-1.5 rounded-full text-[12px] font-medium flex items-center justify-center gap-1.5 transition-colors ${
            mobileTab === 'chat'
              ? 'bg-[var(--bg-tile)] text-[var(--text-primary)]'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>Chat</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'pdf'}
          onClick={() => setMobileTab('pdf')}
          className={`py-1.5 rounded-full text-[12px] font-medium flex items-center justify-center gap-1.5 transition-colors ${
            mobileTab === 'pdf'
              ? 'bg-[var(--bg-tile)] text-[var(--text-primary)]'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>PDF</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'studio'}
          onClick={() => setMobileTab('studio')}
          className={`py-1.5 rounded-full text-[12px] font-medium flex items-center justify-center gap-1.5 transition-colors ${
            mobileTab === 'studio'
              ? 'bg-[var(--bg-tile)] text-[var(--text-primary)]'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Film className="w-3.5 h-3.5" />
          <span>Studio</span>
        </button>
      </div>

      {/* Desktop Floating Island Stage */}
      <div className="hidden lg:flex flex-1 min-h-0 gap-3 px-3 pb-3 overflow-hidden">
        <NotebookSourcesPanel
          workspace={activeWorkspace}
          documents={documents}
          activeDocumentId={activeDocumentId}
          collapsed={sourcesCollapsed}
          onToggleCollapse={() => setSourcesCollapsed((c) => !c)}
          onToggleSource={onToggleSource}
          onBulkToggleSources={onBulkToggleSources}
          onOpenDocumentInPdf={handleInlineOpenDocInPdf}
          onOpenUpload={onOpenUpload}
          onOpenDocumentsManager={onOpenDocumentsView}
        />

        {splitPdfOpen ? (
          <div className="flex-1 min-w-0 flex gap-3 overflow-hidden">
            {/* Inline Split PDF Floating Island (48%) */}
            <div className="w-[48%] min-w-[340px] h-full rounded-[20px] bg-[var(--bg-island)] border border-[var(--border-hairline)] overflow-hidden flex flex-col">
              <div className="px-4 py-2.5 flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-island)] shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <Columns2 className="w-4 h-4 text-[var(--accent-sky)] shrink-0" />
                  <span className="text-[13.5px] font-medium text-[var(--text-primary)] truncate">
                    {activeDocument ? activeDocument.original_filename : 'Source PDF Viewer'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSplitPdfOpen(false);
                    setStudioCollapsed(false);
                  }}
                  aria-label="Close Split PDF pane"
                  title="Close Split PDF pane"
                  className="p-1.5 rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-tile)] transition-colors shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 min-h-0 flex overflow-hidden">
                <PdfViewerPane
                  workspaceId={activeWorkspace.id}
                  document={activeDocument}
                  pageNumber={activePageNumber}
                  highlightedCitation={highlightedCitation}
                  onClearHighlightedCitation={onClearHighlightedCitation}
                  onChangePage={onChangePage}
                  onSelectionAction={onSelectionAction}
                  onOpenUpload={onOpenUpload}
                />
              </div>
            </div>

            {/* Chat Island (52%) */}
            <div className="flex-1 min-w-0 h-full flex overflow-hidden">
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
                onRequestAudioOverview={onRequestAudioOverview}
                onSaveToNote={handleSaveToNote}
                onTriggerStudioAudio={() => {
                  setStudioCollapsed(false);
                  if (deepDiveAudio.status === 'idle') {
                    handleGenerateDeepDive('');
                  } else if (deepDiveAudio.status === 'ready') {
                    audioPlayer.play(
                      `deep_dive_${activeWorkspace.id}`,
                      deepDiveAudio.script,
                      deepDiveAudio.durationSec
                    );
                  }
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
            </div>
          </div>
        ) : (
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
            onRequestAudioOverview={onRequestAudioOverview}
            onSaveToNote={handleSaveToNote}
            onTriggerStudioAudio={() => {
              setStudioCollapsed(false);
              if (deepDiveAudio.status === 'idle') {
                handleGenerateDeepDive('');
              } else if (deepDiveAudio.status === 'ready') {
                audioPlayer.play(
                  `deep_dive_${activeWorkspace.id}`,
                  deepDiveAudio.script,
                  deepDiveAudio.durationSec
                );
              }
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
        )}

        <NotebookStudioPanel
          workspace={activeWorkspace}
          activeSourceCount={activeSourceCount}
          artifacts={mediaArtifacts}
          notes={workspaceNotes}
          collapsed={studioCollapsed}
          onToggleCollapse={() => setStudioCollapsed((c) => !c)}
          onAddQuickNote={handleAddQuickNote}
          onDeleteNote={handleDeleteNote}
          onOpenExplainerStudio={onOpenExplainerStudio}
          audioPlayer={audioPlayer}
          deepDiveAudio={deepDiveAudio}
          onGenerateDeepDive={handleGenerateDeepDive}
        />
      </div>

      {/* Mobile Active Floating Island */}
      <div className="lg:hidden flex-1 min-h-0 px-3 pb-3 overflow-hidden flex">
        {mobileTab === 'sources' && (
          <NotebookSourcesPanel
            workspace={activeWorkspace}
            documents={documents}
            activeDocumentId={activeDocumentId}
            collapsed={false}
            onToggleCollapse={() => {}}
            onToggleSource={onToggleSource}
            onBulkToggleSources={onBulkToggleSources}
            onOpenDocumentInPdf={handleInlineOpenDocInPdf}
            onOpenUpload={onOpenUpload}
            onOpenDocumentsManager={onOpenDocumentsView}
          />
        )}

        {mobileTab === 'chat' && (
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
            onRequestAudioOverview={onRequestAudioOverview}
            onSaveToNote={handleSaveToNote}
            onTriggerStudioAudio={() => {
              setMobileTab('studio');
              if (deepDiveAudio.status === 'idle') {
                handleGenerateDeepDive('');
              }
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
        )}

        {mobileTab === 'pdf' && (
          <div className="flex-1 min-w-0 h-full rounded-[20px] bg-[var(--bg-island)] border border-[var(--border-hairline)] overflow-hidden flex">
            <PdfViewerPane
              workspaceId={activeWorkspace.id}
              document={activeDocument}
              pageNumber={activePageNumber}
              highlightedCitation={highlightedCitation}
              onClearHighlightedCitation={onClearHighlightedCitation}
              onChangePage={onChangePage}
              onSelectionAction={(ctx) => {
                onSelectionAction(ctx);
                setMobileTab('chat');
              }}
              onOpenUpload={onOpenUpload}
            />
          </div>
        )}

        {mobileTab === 'studio' && (
          <NotebookStudioPanel
            workspace={activeWorkspace}
            activeSourceCount={activeSourceCount}
            artifacts={mediaArtifacts}
            notes={workspaceNotes}
            collapsed={false}
            onToggleCollapse={() => {}}
            onAddQuickNote={handleAddQuickNote}
            onDeleteNote={handleDeleteNote}
            onOpenExplainerStudio={onOpenExplainerStudio}
            audioPlayer={audioPlayer}
            deepDiveAudio={deepDiveAudio}
            onGenerateDeepDive={handleGenerateDeepDive}
          />
        )}
      </div>
    </div>
  );
}
