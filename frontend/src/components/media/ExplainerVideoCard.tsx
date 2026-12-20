import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Film,
  Loader2,
  Pause,
  Play,
  Square,
} from 'lucide-react';
import type { MediaArtifact, VideoPipelineStep } from '../../types/api';
import { apiClient } from '../../api/client';
import { formatDuration } from '../../utils/ragLogic';

interface ExplainerVideoCardProps {
  artifact: MediaArtifact;
  onDownload: (artifact: MediaArtifact) => void;
  onPlayNarration: (id: string, text: string, durationSec: number) => void;
  onStopNarration: () => void;
  activeAudioId: string | null;
  isAudioPlaying: boolean;
}

const STEPS: { key: VideoPipelineStep; label: string }[] = [
  { key: 'storyboard', label: 'Storyboard' },
  { key: 'slides', label: 'Slides' },
  { key: 'narration', label: 'Narration' },
  { key: 'ffmpeg_mp4', label: 'FFmpeg MP4' },
];

const STEP_ORDER: Record<VideoPipelineStep, number> = {
  storyboard: 0,
  slides: 1,
  narration: 2,
  ffmpeg_mp4: 3,
  done: 4,
};

/** Honor each storyboard slide's narration duration (default 6.5s, minimum 2.5s). */
export function getSlideDurationMs(durationSec?: number): number {
  if (typeof durationSec !== 'number' || !Number.isFinite(durationSec) || durationSec <= 0) {
    return 6500;
  }
  return Math.max(2500, Math.round(durationSec * 1000));
}

export function ExplainerVideoCard({
  artifact,
  onDownload,
  onPlayNarration,
  onStopNarration,
  activeAudioId,
  isAudioPlaying,
}: ExplainerVideoCardProps) {
  const [slideIdx, setSlideIdx] = useState(0);
  const [playingDeck, setPlayingDeck] = useState(false);
  const hasLiveVideo = !apiClient.isMockMode && Boolean(artifact.download_url);
  const [viewTab, setViewTab] = useState<'video' | 'slides'>(hasLiveVideo ? 'video' : 'slides');

  const slides = artifact.storyboard;
  const currentSlide = slides[slideIdx] ?? slides[0];
  const currentStepOrder = STEP_ORDER[artifact.pipeline_step] ?? 0;
  const uniqueSources = new Set(artifact.citations.map((c) => c.file_name)).size;
  const audioKey = `video-${artifact.id}-${slideIdx}`;
  const playingDeckRef = useRef(playingDeck);
  const activeAudioIdRef = useRef(activeAudioId);
  playingDeckRef.current = playingDeck;
  activeAudioIdRef.current = activeAudioId;

  useEffect(() => {
    if (!hasLiveVideo) return;
    if (playingDeckRef.current || activeAudioIdRef.current?.startsWith(`video-${artifact.id}-`)) {
      setPlayingDeck(false);
      onStopNarration();
    }
    setViewTab('video');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasLiveVideo, artifact.id]);

  useEffect(() => {
    if (!playingDeck || viewTab !== 'slides' || artifact.status !== 'ready' || slides.length === 0) {
      return;
    }
    const slide = slides[slideIdx];
    if (slide) {
      onPlayNarration(`video-${artifact.id}-${slideIdx}`, slide.narration_script, slide.duration_sec);
    }
    const timer = window.setTimeout(() => {
      if (slideIdx < slides.length - 1) {
        setSlideIdx((i) => i + 1);
      } else {
        setPlayingDeck(false);
      }
    }, getSlideDurationMs(slide?.duration_sec));
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playingDeck, viewTab, slideIdx, artifact.status]);

  useEffect(() => {
    return () => {
      if (
        playingDeckRef.current ||
        activeAudioIdRef.current?.startsWith(`video-${artifact.id}-`)
      ) {
        onStopNarration();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [artifact.id]);

  const handleTogglePlayDeck = () => {
    if (playingDeck) {
      setPlayingDeck(false);
      onStopNarration();
    } else {
      if (slideIdx >= slides.length - 1) setSlideIdx(0);
      setPlayingDeck(true);
    }
  };

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <Film className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
            <h3 className="text-[13.5px] font-semibold text-[var(--text-primary)] truncate">
              {artifact.topic}
            </h3>
          </div>
          <p className="font-mono-code text-[11px] text-[var(--text-muted)] mt-0.5">
            {formatDuration(artifact.duration_seconds)} · {uniqueSources}{' '}
            {uniqueSources === 1 ? 'cited source' : 'cited sources'} · {slides.length} slides
          </p>
        </div>

        <span
          className="font-mono-code text-[10px] font-semibold px-2 py-0.5 rounded shrink-0"
          style={{
            backgroundColor:
              artifact.status === 'ready'
                ? 'color-mix(in srgb, var(--status-success) 14%, transparent)'
                : artifact.status === 'failed'
                  ? 'color-mix(in srgb, var(--status-error) 14%, transparent)'
                  : 'color-mix(in srgb, var(--status-info) 14%, transparent)',
            color:
              artifact.status === 'ready'
                ? 'var(--status-success)'
                : artifact.status === 'failed'
                  ? 'var(--status-error)'
                  : 'var(--status-info)',
          }}
        >
          {artifact.status === 'ready'
            ? 'MP4 READY'
            : artifact.status === 'failed'
              ? 'FAILED'
              : 'GENERATING'}
        </span>
      </div>

      {/* 4-Step Pipeline Progress Bar */}
      <div className="px-4 py-2.5 bg-[var(--bg-surface-muted)] border-b border-[var(--border-subtle)]">
        <div className="grid grid-cols-4 gap-1.5">
          {STEPS.map((step, i) => {
            const done = currentStepOrder > i;
            const active = currentStepOrder === i && artifact.status !== 'ready';
            return (
              <div
                key={step.key}
                className="flex items-center gap-1 text-[10.5px] font-medium truncate"
                style={{
                  color: done
                    ? 'var(--status-success)'
                    : active
                      ? 'var(--accent-primary)'
                      : 'var(--text-muted)',
                }}
              >
                {done ? (
                  <CheckCircle2 className="w-3 h-3 shrink-0" />
                ) : active ? (
                  <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                ) : (
                  <span className="w-2.5 h-2.5 rounded-full border border-current shrink-0" />
                )}
                <span className="truncate">{step.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Failed Artifact Alert */}
      {artifact.status === 'failed' && (
        <div className="p-3.5 text-[12px] text-[var(--status-error)]">
          {artifact.error_message || 'Explainer video generation failed.'}
        </div>
      )}

      {/* Video & Slide Player Viewport */}
      {artifact.status === 'ready' && (currentSlide || hasLiveVideo) ? (
        <div className="p-3.5 space-y-3">
          {hasLiveVideo && currentSlide && (
            <div className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-surface-muted)] p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => {
                  setPlayingDeck(false);
                  onStopNarration();
                  setViewTab('video');
                }}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  viewTab === 'video'
                    ? 'bg-[var(--bg-canvas)] text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                MP4 Player
              </button>
              <button
                type="button"
                onClick={() => setViewTab('slides')}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  viewTab === 'slides'
                    ? 'bg-[var(--bg-canvas)] text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                Slides ({slides.length})
              </button>
            </div>
          )}

          {hasLiveVideo && viewTab === 'video' && artifact.download_url ? (
            <video
              controls
              preload="metadata"
              src={artifact.download_url}
              onPlay={() => {
                setPlayingDeck(false);
                onStopNarration();
              }}
              aria-label={`Explainer video: ${artifact.topic}`}
              className="w-full rounded-xl bg-black aspect-video border border-slate-700/80"
            />
          ) : currentSlide ? (
          <div className="rounded-xl bg-[#0F172A] text-white p-4 min-h-[214px] flex flex-col justify-between gap-3 relative border border-slate-700/80">
            <div className="flex items-center justify-between text-[10px] text-slate-300 font-mono-code">
              <span>
                {currentSlide.is_attribution_slide
                  ? 'SOURCE ATTRIBUTION SLIDE'
                  : `SLIDE ${currentSlide.slide_number} OF ${slides.length}`}
              </span>
              <span className="text-amber-400">CAMPUSDOCS STUDIO</span>
            </div>

            <div className="py-1">
              <h4 className="text-[14px] font-bold leading-snug text-white">
                {currentSlide.title}
              </h4>
              {currentSlide.subtitle && (
                <p className="text-[11px] text-blue-300 mt-0.5">{currentSlide.subtitle}</p>
              )}
              <ul className="mt-2.5 space-y-1.5 text-[11.5px] text-slate-200 leading-4">
                {currentSlide.bullets.map((b, bIdx) => (
                  <li key={bIdx} className="flex items-start gap-1.5">
                    <span className="text-amber-400 mt-0.5 shrink-0">•</span>
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Bottom Caption Bar */}
            <div className="rounded-md bg-black/55 px-2.5 py-1.5 text-[11px] text-slate-100 leading-4">
              {currentSlide.caption}
            </div>
          </div>
          ) : null}

          {/* Slide Navigation + Playback + MP4 Download */}
          <div className="flex items-center justify-between gap-2">
            {viewTab === 'slides' ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleTogglePlayDeck}
                  aria-label={playingDeck ? 'Pause explainer playback' : 'Play explainer video'}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--accent-primary)] text-white text-[12px] font-semibold hover:bg-[var(--accent-hover)] transition-colors"
                >
                  {playingDeck ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{playingDeck ? 'Pause' : 'Play'}</span>
                </button>

                {(playingDeck || (activeAudioId === audioKey && isAudioPlaying)) && (
                  <button
                    type="button"
                    onClick={() => {
                      setPlayingDeck(false);
                      onStopNarration();
                    }}
                    aria-label="Stop explainer narration"
                    className="p-1.5 rounded-lg border border-[var(--border-subtle)] text-[var(--status-error)] hover:bg-[var(--bg-surface-muted)]"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                  </button>
                )}

                <div className="flex items-center gap-0.5 ml-1">
                  <button
                    type="button"
                    disabled={slideIdx <= 0}
                    onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
                    aria-label="Previous slide"
                    className="p-1 rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] disabled:opacity-35"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="font-mono-code text-[11px] text-[var(--text-secondary)] px-1">
                    {slideIdx + 1}/{slides.length}
                  </span>
                  <button
                    type="button"
                    disabled={slideIdx >= slides.length - 1}
                    onClick={() => setSlideIdx((i) => Math.min(slides.length - 1, i + 1))}
                    aria-label="Next slide"
                    className="p-1 rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] disabled:opacity-35"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              <span className="text-[11.5px] text-[var(--text-muted)]">
                Piper WAV/AAC narrated MP4 playback
              </span>
            )}

            <button
              type="button"
              onClick={() => onDownload(artifact)}
              aria-label={`Download ${artifact.topic} MP4`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[12px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>MP4</span>
            </button>
          </div>

          {/* Cited Sources Footnote */}
          {currentSlide && currentSlide.cited_sources.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--border-subtle)]">
              {currentSlide.cited_sources.map((src, i) => (
                <span
                  key={`${src.file_name}-${src.page_number}-${i}`}
                  className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] font-mono-code"
                >
                  <FileText className="w-3 h-3" />
                  {src.file_name} p.{src.page_number}
                </span>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="p-5 text-center space-y-2">
          <Loader2 className="w-5 h-5 animate-spin text-[var(--accent-primary)] mx-auto" />
          <p className="text-[12.5px] font-medium text-[var(--text-primary)]">
            Assembling source-grounded explainer ({artifact.pipeline_step.replace('_', ' ')})…
          </p>
          <p className="text-[11.5px] text-[var(--text-muted)]">
            Generating slides, narration, captions, and Source Attribution slide via FFmpeg.
          </p>
        </div>
      )}
    </div>
  );
}
