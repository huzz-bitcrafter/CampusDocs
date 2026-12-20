import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  FileText,
  Film,
  Loader2,
  Mic,
  ShieldAlert,
  ThumbsDown,
  ThumbsUp,
  User as UserIcon,
  Volume2,
} from 'lucide-react';
import type { Citation, Message, VoiceState, Workspace } from '../../types/api';
import { parseCitationSegments, splitBoldMarkdownRuns } from '../../utils/ragLogic';
import { BrandLogo } from '../common/BrandLogo';
import { EmptyState } from '../common/EmptyState';
import { ErrorBanner } from '../common/ErrorBanner';
import { AudioOverviewPlayer } from '../media/AudioOverviewPlayer';
import { CitationChip } from './CitationChip';
import { ComposerBar } from './ComposerBar';
import type { PlaybackSpeed } from '../../hooks/useAudioPlayer';

interface ChatPanelProps {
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
  onCreateExplainerFromMessage: (message: Message) => void;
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

const STARTER_PROMPTS_BY_CODE: Record<string, string[]> = {
  CS302: [
    'Explain the TCP three-way handshake and SYN cookie mitigation',
    'Compare TCP Tahoe vs TCP Reno when 3 duplicate ACKs arrive',
    'Differentiate between Flow Control (rwnd) and Congestion Control (cwnd)',
  ],
  CS304: [
    'Compare BCNF and 3NF decomposition guarantees',
    'Why do relational databases prefer B+ Trees over B-Trees?',
    'How does Strict 2PL prevent cascading rollbacks?',
  ],
  CS306: [
    'Explain the four Coffman conditions and Banker’s safety check',
    'How is Effective Access Time (EAT) computed with a TLB?',
  ],
};

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  } catch {
    return '12:15 PM';
  }
}

export function ChatPanel({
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
  onCreateExplainerFromMessage,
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
}: ChatPanelProps) {
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [loadingAudioId, setLoadingAudioId] = useState<string | null>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isSubmitting]);

  const handleCopy = async (msg: Message) => {
    try {
      await navigator.clipboard.writeText(msg.content);
    } catch {
      // Clipboard fallback in restricted iframe
    }
    setCopiedId(msg.id);
    onCopySuccess('Answer copied to clipboard!');
    window.setTimeout(() => setCopiedId(null), 1600);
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

  const starters =
    STARTER_PROMPTS_BY_CODE[workspace.subject_code] ?? [
      `Summarize the key syllabus concepts in ${workspace.name}`,
      `List exam definitions and page citations from ${workspace.name}`,
    ];

  return (
    <main
      aria-label="Grounded Q&A chat"
      className="flex flex-col h-full min-w-0 overflow-hidden"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      {/* Scrollable Message Thread */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-5 space-y-5">
        {/* Zero Active Sources Guard Banner */}
        {activeSourceCount === 0 && (
          <ErrorBanner
            tone="warning"
            code="NO_ACTIVE_SOURCES"
            title="0 active PDF sources selected"
            message="Check at least one indexed PDF in the sidebar or Documents Manager to run source-grounded queries."
            actionLabel="Select All Workspace Sources"
            onAction={onSelectAllSources}
          />
        )}

        {/* Gemini 429 Cooldown Banner */}
        {rateLimitBanner && (
          <ErrorBanner
            tone="warning"
            code="GEMINI_RATE_LIMITED"
            title="Gemini Free-Tier Rate Limit (429)"
            message={rateLimitBanner.message}
            countdownSeconds={rateLimitBanner.countdown}
            onDismiss={onDismissRateLimit}
          />
        )}

        {/* Voice Error Banner */}
        {voiceError && (
          <ErrorBanner tone="warning" title="Voice Input Notice" message={voiceError} />
        )}

        {messages.length === 0 ? (
          <EmptyState
            variant="conversation-starter"
            workspaceName={workspace.name}
            activeSourceCount={activeSourceCount}
            starterPrompts={starters}
            onSelectPrompt={(prompt) => onSubmitQuery(prompt)}
          />
        ) : (
          messages.map((msg) => {
            if (msg.role === 'user') {
              return (
                <div key={msg.id} className="flex flex-col items-end">
                  <div className="flex items-end gap-2 max-w-[85%]">
                    <div
                      className="px-4 py-2.5 rounded-2xl rounded-br-sm text-[13.5px] leading-[1.55] font-medium"
                      style={{
                        backgroundColor: 'var(--user-bubble-bg)',
                        color: 'var(--user-bubble-text)',
                      }}
                    >
                      {msg.input_mode === 'voice' && (
                        <span className="inline-flex items-center gap-1 text-[11px] opacity-80 mr-2">
                          <Mic className="w-3 h-3" />
                        </span>
                      )}
                      {msg.content}
                    </div>
                    <div className="w-7 h-7 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] flex items-center justify-center text-[var(--text-secondary)] shrink-0">
                      <UserIcon className="w-3.5 h-3.5" />
                    </div>
                  </div>
                  <span className="text-[11px] text-[var(--text-muted)] mt-1 mr-9 tabular-nums">
                    {formatTime(msg.created_at)}
                  </span>
                </div>
              );
            }

            // Assistant Message
            const segments = parseCitationSegments(msg.content, msg.citations);

            return (
              <div key={msg.id} className="flex items-start gap-2.5 max-w-[94%]">
                <div className="shrink-0 mt-0.5">
                  <BrandLogo size={28} />
                </div>
                <div className="flex-1 min-w-0">
                  {msg.insufficient_evidence ? (
                    /* Structured Insufficient Evidence Refusal Card */
                    <div
                      className="rounded-2xl rounded-tl-sm border p-4 space-y-2"
                      style={{
                        backgroundColor:
                          'color-mix(in srgb, var(--status-warning) 8%, var(--bg-surface-muted))',
                        borderColor:
                          'color-mix(in srgb, var(--status-warning) 35%, transparent)',
                      }}
                    >
                      <div className="flex items-center gap-2">
                        <ShieldAlert
                          className="w-4 h-4 shrink-0"
                          style={{ color: 'var(--status-warning)' }}
                        />
                        <span className="text-[13px] font-bold text-[var(--text-primary)]">
                          Not covered in your selected workspace PDFs
                        </span>
                        <span
                          className="font-mono-code text-[10px] font-semibold px-1.5 py-0.5 rounded"
                          style={{
                            backgroundColor:
                              'color-mix(in srgb, var(--status-warning) 18%, transparent)',
                            color: 'var(--status-warning)',
                          }}
                        >
                          INSUFFICIENT_EVIDENCE
                        </span>
                      </div>
                      <p className="text-[13.5px] leading-[1.6] text-[var(--text-secondary)]">
                        {msg.content}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        Zero citations fabricated · Strict workspace grounding enforced
                      </p>
                    </div>
                  ) : (
                    /* Grounded Assistant Bubble */
                    <div
                      className="rounded-2xl rounded-tl-sm p-4 border border-[var(--border-subtle)]"
                      style={{
                        backgroundColor: 'var(--bg-surface-muted)',
                        boxShadow: 'var(--shadow-card)',
                      }}
                    >
                      <div className="text-[13.5px] leading-[1.68] text-[var(--text-primary)] whitespace-pre-line">
                        {segments.map((seg, i) => {
                          if (seg.type === 'citation' && seg.citationIndex !== undefined) {
                            const cit = msg.citations.find((c) => c.index === seg.citationIndex);
                            if (cit) {
                              return (
                                <CitationChip
                                  key={`${msg.id}-c-${i}`}
                                  citation={cit}
                                  onJump={onCitationJump}
                                />
                              );
                            }
                          }
                          return (
                            <span key={`${msg.id}-t-${i}`}>
                              {splitBoldMarkdownRuns(seg.value).map((run, rIdx) =>
                                run.bold ? (
                                  <strong
                                    key={rIdx}
                                    className="font-semibold text-[var(--text-emphasis)]"
                                  >
                                    {run.text}
                                  </strong>
                                ) : (
                                  <span key={rIdx}>{run.text}</span>
                                )
                              )}
                            </span>
                          );
                        })}
                      </div>

                      {/* Source Summary Pills */}
                      {msg.citations.length > 0 && (
                        <div className="mt-3 pt-2.5 border-t border-[var(--border-subtle)] flex flex-wrap items-center gap-1.5">
                          {msg.citations.map((cit) => (
                            <button
                              key={cit.chunk_id}
                              type="button"
                              onClick={() => onCitationJump(cit)}
                              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--accent-primary)] hover:bg-[var(--accent-soft)] text-[11.5px] text-[var(--text-primary)] transition-colors"
                            >
                              <span
                                className="font-mono-code font-bold text-[10.5px]"
                                style={{ color: 'var(--citation-text)' }}
                              >
                                [{cit.index}]
                              </span>
                              <FileText className="w-3 h-3 text-[var(--text-muted)]" />
                              <span className="font-medium truncate max-w-[125px] sm:max-w-[155px]">
                                {cit.file_name}
                              </span>
                              <span className="font-mono-code text-[11px] text-[var(--text-muted)] whitespace-nowrap shrink-0">
                                · p. {cit.page_number}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Inline Audio Overview Mini-Player */}
                      {msg.audio_overview && (
                        <AudioOverviewPlayer
                          overview={msg.audio_overview}
                          isCurrent={audioPlayer.activeId === msg.id}
                          isPlaying={audioPlayer.isPlaying}
                          isPaused={audioPlayer.isPaused}
                          progress={audioPlayer.progress}
                          speed={audioPlayer.speed}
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
                      )}
                    </div>
                  )}

                  {/* Footer Row: Timestamp + Copy / Thumbs / Audio Overview / Explainer Video */}
                  <div className="mt-1.5 px-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                    <div className="flex items-center gap-2">
                      <span className="tabular-nums">{formatTime(msg.created_at)}</span>
                      {msg.cached && (
                        <span className="font-mono-code text-[10px] text-[var(--accent-primary)]">
                          · Cached hit
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleCopy(msg)}
                        aria-label="Copy answer"
                        title="Copy answer"
                        className="p-1.5 rounded-md hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)] transition-colors"
                      >
                        {copiedId === msg.id ? (
                          <Check className="w-3.5 h-3.5 text-[var(--status-success)]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onRateMessage(msg.id, 'up')}
                        aria-label="Mark answer helpful"
                        aria-pressed={msg.helpful === 'up'}
                        title="Helpful"
                        className={`p-1.5 rounded-md hover:bg-[var(--bg-surface-muted)] transition-colors ${
                          msg.helpful === 'up'
                            ? 'text-[var(--accent-primary)]'
                            : 'hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <ThumbsUp className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onRateMessage(msg.id, 'down')}
                        aria-label="Mark answer unhelpful"
                        aria-pressed={msg.helpful === 'down'}
                        title="Not helpful"
                        className={`p-1.5 rounded-md hover:bg-[var(--bg-surface-muted)] transition-colors ${
                          msg.helpful === 'down'
                            ? 'text-[var(--status-error)]'
                            : 'hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <ThumbsDown className="w-3.5 h-3.5" />
                      </button>

                      {!msg.insufficient_evidence && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleAudioClick(msg)}
                            disabled={loadingAudioId === msg.id}
                            aria-label="Generate or play Audio Overview"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md hover:bg-[var(--accent-soft)] hover:text-[var(--accent-primary)] font-medium whitespace-nowrap shrink-0 transition-colors"
                          >
                            {loadingAudioId === msg.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Volume2 className="w-3.5 h-3.5" />
                            )}
                            <span>Audio Overview</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onCreateExplainerFromMessage(msg)}
                            aria-label="Create Explainer Video from this answer"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md hover:bg-[var(--accent-soft)] hover:text-[var(--accent-primary)] font-medium transition-colors"
                          >
                            <Film className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Explainer Video</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}

        {/* Thinking Indicator */}
        {isSubmitting && (
          <div className="flex items-start gap-2.5" aria-busy="true">
            <BrandLogo size={28} />
            <div
              className="rounded-2xl rounded-tl-sm px-4 py-3 border border-[var(--border-subtle)] flex items-center gap-2.5 text-[13px] text-[var(--text-secondary)]"
              style={{ backgroundColor: 'var(--bg-surface-muted)' }}
            >
              <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-primary)]" />
              <span>
                Retrieving workspace chunks & validating citations ({activeSourceCount} sources)…
              </span>
            </div>
          </div>
        )}

        <div ref={scrollEndRef} />
      </div>

      {/* Bottom Composer */}
      <ComposerBar
        value={composerValue}
        onChange={onComposerChange}
        onSubmit={() => onSubmitQuery()}
        onClearConversation={onClearConversation}
        activeSourceCount={activeSourceCount}
        isSubmitting={isSubmitting}
        voiceState={voiceState}
        interimTranscript={interimTranscript}
        onToggleVoice={onToggleVoice}
        onStopSpeaking={audioPlayer.stop}
        disabled={activeSourceCount === 0}
      />
    </main>
  );
}
