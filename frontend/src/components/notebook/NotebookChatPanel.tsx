import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowUp,
  AudioLines,
  Check,
  Copy,
  CornerDownRight,
  Loader2,
  Mic,
  MicOff,
  Pin,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import type {
  Citation,
  Message,
  VoiceState,
  Workspace,
} from '../../types/api';
import { parseCitationSegments } from '../../utils/ragLogic';
import type { PlaybackSpeed } from '../../hooks/useAudioPlayer';
import { CitationChip } from '../chat/CitationChip';
import { AudioOverviewPlayer } from '../media/AudioOverviewPlayer';
import { ErrorBanner } from '../common/ErrorBanner';
import { WorkspaceHeroBanner } from '../workspaces/WorkspaceHeroBanner';

interface NotebookChatPanelProps {
  workspace: Workspace;
  messages: Message[];
  activeSourceCount: number;
  composerValue: string;
  onComposerChange: (val: string) => void;
  onSubmitQuery: (overrideQuestion?: string) => void;
  onClearConversation: () => void;
  onCitationJump: (citation: Citation) => void;
  onRateMessage: (messageId: string, rating: 'up' | 'down') => void;
  onRequestAudioOverview: (messageId: string) => Promise<void>;
  onSaveToNote: (title: string, content: string, citations: Citation[]) => void;
  onTriggerStudioAudio: () => void;
  onOpenCustomize: () => void;
  onSelectAllSources: () => void;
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
  rateLimitBanner: { message: string; countdown: number } | null;
  onDismissRateLimit: () => void;
  onCopySuccess: (msg: string) => void;
}

const WORKSPACE_EDITORIAL: Record<
  string,
  {
    summarySegments: { text: string; bold?: boolean }[];
    plainSummary: string;
    promptCards: string[];
  }
> = {
  CS302: {
    summarySegments: [
      { text: 'These indexed Computer Networks PDFs outline core transport and network-layer mechanics, including the ' },
      { text: 'TCP three-way handshake', bold: true },
      { text: ', receiver-side flow control via advertised windows, and the divergence between ' },
      { text: 'TCP Tahoe vs. Reno', bold: true },
      { text: ' during congestion events. Additional lecture chapters detail ' },
      { text: 'AIMD fairness', bold: true },
      { text: ', Fast Retransmit and Fast Recovery triggers, Wireshark packet captures, and ' },
      { text: 'Dijkstra link-state routing', bold: true },
      { text: ' with verified page-level citations.' },
    ],
    plainSummary:
      'These indexed Computer Networks PDFs outline core transport and network-layer mechanics, including the TCP three-way handshake, receiver-side flow control, TCP Tahoe vs. Reno congestion control, AIMD fairness, and Dijkstra link-state routing.',
    promptCards: [
      'How does TCP Reno Fast Recovery differ from TCP Tahoe on 3 duplicate ACKs?',
      'What triggers Slow Start versus Congestion Avoidance in the AIMD sawtooth?',
      'Walk through the step-by-step packet sequence of a TCP three-way handshake.',
    ],
  },
  CS304: {
    summarySegments: [
      { text: 'Your indexed DBMS course notes cover ' },
      { text: 'functional dependencies', bold: true },
      { text: ', lossless join decomposition for ' },
      { text: '3NF vs. BCNF', bold: true },
      { text: ', and storage engine internals including B+ Tree search bounds. Further sections detail ' },
      { text: 'ACID transaction guarantees', bold: true },
      { text: ', ARIES write-ahead logging, and ' },
      { text: 'strict two-phase locking', bold: true },
      { text: ' for serializable concurrency.' },
    ],
    plainSummary:
      'Your indexed DBMS course notes cover functional dependencies, 3NF vs. BCNF lossless decomposition, B+ Tree search bounds, ACID transaction guarantees, and strict two-phase locking.',
    promptCards: [
      'Compare 3NF and BCNF decomposition rules with a dependency-preserving example.',
      'How does strict two-phase locking prevent cascading aborts during recovery?',
      'Explain the four ACID transaction properties grounded in your lecture PDFs.',
    ],
  },
  CS306: {
    summarySegments: [
      { text: 'These Operating Systems materials synthesize kernel process scheduling, the four ' },
      { text: 'Coffman deadlock conditions', bold: true },
      { text: ', and ' },
      { text: 'Banker’s safety algorithm', bold: true },
      { text: ' for deadlock avoidance. Memory management chapters examine multi-level paging, TLB hit ratios, and ' },
      { text: 'LRU vs. FIFO page replacement', bold: true },
      { text: ' including Belady’s anomaly.' },
    ],
    plainSummary:
      'These Operating Systems materials synthesize process scheduling, the four Coffman deadlock conditions, Banker’s safety algorithm, and LRU vs. FIFO demand paging.',
    promptCards: [
      'List all four Coffman conditions required for a deadlock to occur.',
      'Step through Banker’s safety algorithm on an allocation matrix.',
      'Why does Belady’s anomaly occur in FIFO but never in LRU paging?',
    ],
  },
};

function renderEditorialSegment(text: string) {
  // Highlight **bold** markdown tokens cleanly without dangerouslySetInnerHTML
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={i} className="font-semibold text-[var(--text-emphasis)]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

export function NotebookChatPanel({
  workspace,
  messages,
  activeSourceCount,
  composerValue,
  onComposerChange,
  onSubmitQuery,
  onClearConversation,
  onCitationJump,
  onRateMessage,
  onRequestAudioOverview,
  onSaveToNote,
  onTriggerStudioAudio,
  onOpenCustomize,
  onSelectAllSources,
  isSubmitting,
  voiceState,
  interimTranscript,
  voiceError,
  onToggleVoice,
  audioPlayer,
  rateLimitBanner,
  onDismissRateLimit,
  onCopySuccess,
}: NotebookChatPanelProps) {
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const prevMsgCountRef = useRef(messages.length);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [loadingAudioId, setLoadingAudioId] = useState<string | null>(null);
  const [overviewSaved, setOverviewSaved] = useState(false);

  const editorial = WORKSPACE_EDITORIAL[workspace.subject_code] ?? {
    summarySegments: [
      { text: 'These indexed academic PDFs inside ' },
      { text: workspace.name, bold: true },
      { text: ' provide verified syllabus definitions, derivations, and exam-ready references. Ask conceptual questions below to inspect ' },
      { text: 'page-grounded citations', bold: true },
      { text: ' or generate a Deep Dive Audio Overview in Studio.' },
    ],
    plainSummary: `Indexed academic PDFs inside ${workspace.name} with page-grounded RAG citations.`,
    promptCards: [
      `Summarize the highest-yield exam concepts across ${workspace.name}.`,
      'List key formulas and definitions with exact PDF page citations.',
      'What are the most common conceptual mistakes tested in viva questions?',
    ],
  };

  useEffect(() => {
    if (messages.length > prevMsgCountRef.current || isSubmitting) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
    prevMsgCountRef.current = messages.length;
  }, [messages.length, isSubmitting]);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard fallback inside iframe
    }
    setCopiedId(id);
    onCopySuccess('Copied response to clipboard');
    window.setTimeout(() => setCopiedId(null), 1800);
  };

  const handleAudioClick = async (msg: Message) => {
    if (msg.audio_overview) {
      if (audioPlayer.activeId === msg.id && audioPlayer.isPlaying) {
        audioPlayer.pause();
      } else {
        audioPlayer.play(
          msg.id,
          msg.audio_overview.script_text,
          msg.audio_overview.duration_estimate_sec
        );
      }
      return;
    }
    setLoadingAudioId(msg.id);
    try {
      await onRequestAudioOverview(msg.id);
    } finally {
      setLoadingAudioId(null);
    }
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!composerValue.trim() || isSubmitting || activeSourceCount === 0) return;
    onSubmitQuery();
  };

  const isListening = voiceState === 'listening';
  const isSpeaking = voiceState === 'speaking';
  const isUnsupported = voiceState === 'unsupported';
  const canSend = Boolean(composerValue.trim()) && !isSubmitting && activeSourceCount > 0;

  return (
    <section
      aria-label="Chat island"
      className="flex-1 min-w-0 h-full rounded-[20px] bg-[var(--bg-island)] border border-[var(--border-hairline)] dark:border-transparent shadow-[var(--shadow-card)] dark:shadow-none flex flex-col overflow-hidden"
    >
      {/* Clean Island Header */}
      <div className="px-5 py-3 flex items-center justify-between border-b border-[var(--border-hairline)] shrink-0">
        <h2 className="text-[14.5px] font-medium tracking-[-0.01em] text-[var(--text-primary)]">
          Chat
        </h2>
        <button
          type="button"
          onClick={onClearConversation}
          aria-label="Start new chat session"
          title="Start fresh chat"
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-tile)] transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Reset chat</span>
        </button>
      </div>

      {/* Guardrail Banners */}
      {(activeSourceCount === 0 || rateLimitBanner) && (
        <div className="px-5 pt-3 space-y-2 shrink-0">
          {activeSourceCount === 0 && (
            <ErrorBanner
              tone="warning"
              code="NO_ACTIVE_SOURCES"
              title="No active PDF sources selected"
              message="Select at least one indexed PDF in the Sources panel to ground answers."
              actionLabel="Select all sources"
              onAction={onSelectAllSources}
            />
          )}
          {rateLimitBanner && (
            <ErrorBanner
              tone="warning"
              code="GEMINI_RATE_LIMITED"
              title="Gemini Free-Tier rate limit reached (429)"
              message={rateLimitBanner.message}
              countdownSeconds={rateLimitBanner.countdown}
              onDismiss={onDismissRateLimit}
            />
          )}
        </div>
      )}

      {/* Scrollable Unboxed Editorial Stream */}
      <div className="flex-1 overflow-y-auto px-5 sm:px-8 pt-6 pb-4">
        <div className="max-w-[740px] mx-auto space-y-6">
          {/* Editorial Workspace Hero Banner + Unboxed Overview Summary */}
          <div>
            <WorkspaceHeroBanner
              workspace={workspace}
              activeSourceCount={activeSourceCount}
              defaultSummarySegments={editorial.summarySegments}
              onOpenCustomize={onOpenCustomize}
            />

            {/* Minimalist Overview Action Strip */}
            <div className="mt-3.5 flex items-center gap-1 text-[var(--text-muted)]">
              <button
                type="button"
                onClick={() => {
                  onSaveToNote(
                    `${workspace.name} — Overview`,
                    workspace.use_custom_summary && workspace.custom_summary
                      ? workspace.custom_summary
                      : editorial.plainSummary,
                    []
                  );
                  setOverviewSaved(true);
                  window.setTimeout(() => setOverviewSaved(false), 2000);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full hover:bg-[var(--bg-tile)] hover:text-[var(--text-primary)] text-[12.5px] font-medium transition-colors"
              >
                {overviewSaved ? (
                  <Check className="w-3.5 h-3.5 text-[var(--status-success)]" />
                ) : (
                  <Pin className="w-3.5 h-3.5" />
                )}
                <span>{overviewSaved ? 'Saved' : 'Save to note'}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  handleCopy(
                    'overview',
                    workspace.use_custom_summary && workspace.custom_summary
                      ? workspace.custom_summary
                      : editorial.plainSummary
                  )
                }
                aria-label="Copy overview"
                title="Copy overview"
                className="w-8 h-8 rounded-full hover:bg-[var(--bg-tile)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors"
              >
                {copiedId === 'overview' ? (
                  <Check className="w-3.5 h-3.5 text-[var(--status-success)]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>

              <button
                type="button"
                onClick={onTriggerStudioAudio}
                aria-label="Play Audio Overview"
                title="Play Audio Overview"
                className="w-8 h-8 rounded-full hover:bg-[var(--bg-tile)] hover:text-[var(--accent-sky)] flex items-center justify-center transition-colors"
              >
                <AudioLines className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Grounded Q&A Stream (Unboxed Assistant Prose + Compact User Pills) */}
          {messages.length > 0 && (
            <div className="pt-2 border-t border-[var(--border-hairline)] space-y-6">
              {messages.map((msg) => {
                if (msg.role === 'user') {
                  return (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-[82%] bg-[var(--bg-tile)] border border-[var(--border-hairline)] dark:border-transparent text-[var(--text-primary)] px-4 py-2.5 rounded-2xl text-[14px] leading-relaxed">
                        {msg.input_mode === 'voice' && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-[var(--accent-sky)] mb-1 font-medium">
                            <Mic className="w-3 h-3" /> Voice question
                          </span>
                        )}
                        <p className="whitespace-pre-wrap">{msg.content}</p>
                      </div>
                    </div>
                  );
                }

                if (msg.insufficient_evidence) {
                  return (
                    <div
                      key={msg.id}
                      className="rounded-2xl bg-amber-50 border border-amber-200 dark:bg-[#25221B] dark:border-[#FDD663]/25 p-4 space-y-1.5"
                    >
                      <div className="flex items-center gap-2">
                        <ShieldAlert className="w-4 h-4 text-[var(--status-warning)] shrink-0" />
                        <span className="text-[13.5px] font-medium text-[var(--text-primary)]">
                          Insufficient Evidence in Selected Sources
                        </span>
                        <span className="font-mono-code text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-tile)] text-[var(--text-muted)]">
                          INSUFFICIENT_EVIDENCE
                        </span>
                      </div>
                      <p className="text-[13.5px] leading-[22px] text-[var(--text-secondary)]">
                        {msg.content}
                      </p>
                    </div>
                  );
                }

                const paragraphs = msg.content.split('\n\n').filter(Boolean);
                const isAudioLoading = loadingAudioId === msg.id;

                return (
                  <div key={msg.id} className="space-y-2.5">
                    {/* Unboxed Editorial Assistant Prose directly on island surface */}
                    <div className="text-[14.5px] leading-[24px] text-[var(--text-primary)] space-y-3">
                      {paragraphs.map((para, pIdx) => {
                        const segments = parseCitationSegments(para, msg.citations);
                        return (
                          <p key={pIdx} className="whitespace-pre-wrap">
                            {segments.map((seg, sIdx) => {
                              if (seg.type === 'citation' && seg.citationIndex !== undefined) {
                                const matched = msg.citations.find(
                                  (c) => c.index === seg.citationIndex
                                );
                                if (matched) {
                                  return (
                                    <CitationChip
                                      key={`${pIdx}-${sIdx}`}
                                      citation={matched}
                                      onJump={onCitationJump}
                                      obsidian
                                    />
                                  );
                                }
                              }
                              return (
                                <span key={`${pIdx}-${sIdx}`}>
                                  {renderEditorialSegment(seg.value)}
                                </span>
                              );
                            })}
                          </p>
                        );
                      })}
                    </div>

                    {/* Inline Audio Overview Player when generated */}
                    {msg.audio_overview && (
                      <div className="max-w-[560px]">
                        <AudioOverviewPlayer
                          overview={msg.audio_overview}
                          isCurrent={audioPlayer.activeId === msg.id}
                          isPlaying={audioPlayer.isPlaying}
                          isPaused={audioPlayer.isPaused}
                          speed={audioPlayer.speed}
                          progress={audioPlayer.progress}
                          onPlay={() =>
                            audioPlayer.play(
                              msg.id,
                              msg.audio_overview!.script_text,
                              msg.audio_overview!.duration_estimate_sec
                            )
                          }
                          onPause={audioPlayer.pause}
                          onResume={audioPlayer.resume}
                          onReplay={audioPlayer.replay}
                          onStop={audioPlayer.stop}
                          onChangeSpeed={audioPlayer.changeSpeed}
                        />
                      </div>
                    )}

                    {/* Minimalist Action Strip */}
                    <div className="flex flex-wrap items-center gap-1 pt-0.5 text-[var(--text-muted)]">
                      <button
                        type="button"
                        onClick={() =>
                          onSaveToNote(
                            msg.content.replace(/\[\d+\]/g, '').split(/[.\n]/)[0].slice(0, 56),
                            msg.content,
                            msg.citations
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full hover:bg-[var(--bg-tile)] hover:text-[var(--text-primary)] text-[12.5px] font-medium transition-colors"
                      >
                        <Pin className="w-3.5 h-3.5" />
                        <span>Save to note</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleCopy(msg.id, msg.content)}
                        aria-label="Copy response"
                        title="Copy"
                        className="w-8 h-8 rounded-full hover:bg-[var(--bg-tile)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors"
                      >
                        {copiedId === msg.id ? (
                          <Check className="w-3.5 h-3.5 text-[var(--status-success)]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleAudioClick(msg)}
                        disabled={isAudioLoading}
                        aria-label="Play Audio Overview for answer"
                        title="Audio Overview"
                        className="w-8 h-8 rounded-full hover:bg-[var(--bg-tile)] hover:text-[var(--accent-sky)] flex items-center justify-center transition-colors"
                      >
                        {isAudioLoading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent-sky)]" />
                        ) : (
                          <AudioLines className="w-3.5 h-3.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onRateMessage(msg.id, 'up')}
                        aria-label="Helpful"
                        title="Helpful"
                        className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                          msg.helpful === 'up'
                            ? 'text-[var(--accent-sky)] bg-[var(--accent-soft)]'
                            : 'hover:bg-[var(--bg-tile)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <ThumbsUp className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onRateMessage(msg.id, 'down')}
                        aria-label="Not helpful"
                        title="Not helpful"
                        className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                          msg.helpful === 'down'
                            ? 'text-[var(--status-error)] bg-[var(--bg-tile)]'
                            : 'hover:bg-[var(--bg-tile)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <ThumbsDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {isSubmitting && (
            <div className="inline-flex items-center gap-2.5 text-[13.5px] text-[var(--text-muted)] py-1">
              <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-sky)]" />
              <span>Retrieving grounded passages from {activeSourceCount} PDFs…</span>
            </div>
          )}

          <div ref={bottomRef} />
        </div>
      </div>

      {/* Bottom Dock: 3-Column Prompt Cards + Floating Pill Composer */}
      <div className="px-5 sm:px-8 pt-2 pb-3.5 shrink-0 bg-[var(--bg-island)]">
        <div className="max-w-[740px] mx-auto space-y-3">
          {/* 3-Column Suggested Question Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {editorial.promptCards.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={isSubmitting || activeSourceCount === 0}
                onClick={() => onSubmitQuery(prompt)}
                className="bg-[var(--bg-tile)] hover:bg-[var(--bg-tile-hover)] border border-[var(--border-hairline)] dark:border-transparent rounded-2xl p-3.5 text-left flex flex-col justify-between min-h-[100px] transition-colors disabled:opacity-45 group"
              >
                <span className="text-[12.5px] leading-[18px] text-[var(--text-secondary)] group-hover:text-[var(--text-primary)] line-clamp-3">
                  {prompt}
                </span>
                <CornerDownRight className="w-3.5 h-3.5 text-[var(--text-muted)] group-hover:text-[var(--text-primary)] mt-2 shrink-0" />
              </button>
            ))}
          </div>

          {/* Live Voice Interim Banner */}
          {(isListening || voiceError) && (
            <div>
              {isListening && (
                <div className="flex items-center justify-between gap-2 px-3.5 py-1.5 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-sky)] text-[12px] font-medium">
                  <span className="truncate">
                    {interimTranscript
                      ? `Listening: “${interimTranscript}”`
                      : 'Listening… speak your academic question'}
                  </span>
                  <button
                    type="button"
                    onClick={onToggleVoice}
                    className="text-[11px] font-semibold underline shrink-0"
                  >
                    Stop
                  </button>
                </div>
              )}
              {voiceError && (
                <div className="flex items-center gap-1.5 text-[11.5px] text-[var(--status-warning)] px-1">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{voiceError}</span>
                </div>
              )}
            </div>
          )}

          {/* Floating Pill Composer */}
          <form
            onSubmit={handleFormSubmit}
            className="w-full bg-[var(--bg-tile)] border border-[var(--border-subtle)] dark:border-transparent rounded-[28px] pl-4 pr-2.5 py-2 flex items-center gap-3 shadow-[var(--shadow-card)] dark:shadow-lg"
          >
            <button
              type="button"
              onClick={onOpenCustomize}
              aria-label="Customize workspace summary & cover"
              title="Workspace settings"
              className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-tile-hover)] shrink-0 transition-colors"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>

            <input
              type="text"
              value={composerValue}
              onChange={(e) => onComposerChange(e.target.value)}
              disabled={activeSourceCount === 0}
              placeholder={
                activeSourceCount === 0
                  ? 'Select at least one PDF source to ask...'
                  : 'Ask a question about your selected PDFs...'
              }
              aria-label="Ask a question about your selected PDFs"
              className="flex-1 min-w-0 bg-transparent text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none py-1"
            />

            <span className="hidden sm:inline text-[12px] text-[var(--text-muted)] whitespace-nowrap shrink-0 tabular-nums">
              {activeSourceCount} {activeSourceCount === 1 ? 'source' : 'sources'}
            </span>

            <button
              type="button"
              onClick={onToggleVoice}
              disabled={isUnsupported || activeSourceCount === 0}
              aria-label={
                isListening
                  ? 'Stop voice input'
                  : isSpeaking
                    ? 'Interrupt speech and ask'
                    : 'Ask with voice'
              }
              title={
                isUnsupported
                  ? 'Voice input unavailable in this browser'
                  : isListening
                    ? 'Stop listening'
                    : 'Ask with voice'
              }
              className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors disabled:opacity-35 ${
                isListening
                  ? 'bg-[#0284C7] dark:bg-[#38BDF8] text-white dark:text-[#0E0E10] voice-listening-ring'
                  : isSpeaking
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-sky)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-tile-hover)]'
              }`}
            >
              {isUnsupported ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>

            <button
              type="submit"
              disabled={!canSend}
              aria-label="Send question"
              className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                canSend
                  ? 'bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white cursor-pointer'
                  : 'bg-[var(--border-subtle)] text-[var(--text-muted)] cursor-not-allowed'
              }`}
            >
              {isSubmitting ? (
                <Loader2 className="w-4 h-4 animate-spin text-white" />
              ) : (
                <ArrowUp className="w-4 h-4" />
              )}
            </button>
          </form>

          <p className="text-[11.5px] text-[var(--text-muted)] text-center">
            CampusDocs grounds answers strictly in your selected PDFs; double-check page citations.
          </p>
        </div>
      </div>
    </section>
  );
}
