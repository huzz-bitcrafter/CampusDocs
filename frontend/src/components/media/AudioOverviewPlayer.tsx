import { Pause, Play, RotateCcw, Square, Volume2 } from 'lucide-react';
import type { AudioOverviewPayload } from '../../types/api';
import type { PlaybackSpeed } from '../../hooks/useAudioPlayer';
import { formatDuration } from '../../utils/ragLogic';

interface AudioOverviewPlayerProps {
  overview: AudioOverviewPayload;
  engineLabel?: string;
  changedVoice?: boolean;
  isCurrent: boolean;
  isPlaying: boolean;
  isPaused: boolean;
  progress: number;
  speed: PlaybackSpeed;
  onPlay: () => void;
  onPause: () => void;
  onResume: () => void;
  onReplay: () => void;
  onStop: () => void;
  onChangeSpeed: (speed: PlaybackSpeed) => void;
}

const SPEEDS: PlaybackSpeed[] = [1.0, 1.25, 1.5];

export function AudioOverviewPlayer({
  overview,
  engineLabel = 'Piper',
  changedVoice,
  isCurrent,
  isPlaying,
  isPaused,
  progress,
  speed,
  onPlay,
  onPause,
  onResume,
  onReplay,
  onStop,
  onChangeSpeed,
}: AudioOverviewPlayerProps) {
  const activePlaying = isCurrent && isPlaying;
  const activePaused = isCurrent && isPaused;

  return (
    <div className="mt-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
          >
            {activePlaying ? (
              <div className="flex items-end gap-[2px] h-3.5" aria-hidden="true">
                <span className="w-[2.5px] h-full bg-[var(--accent-primary)] rounded-full eq-bar-1" />
                <span className="w-[2.5px] h-full bg-[var(--accent-primary)] rounded-full eq-bar-2" />
                <span className="w-[2.5px] h-full bg-[var(--accent-primary)] rounded-full eq-bar-3" />
              </div>
            ) : (
              <Volume2 className="w-3.5 h-3.5" />
            )}
          </div>
          <div className="min-w-0">
            <div className="text-[12px] font-semibold text-[var(--text-primary)] truncate">
              Audio Overview
            </div>
            <div className="text-[11px] text-[var(--text-muted)] font-mono-code">
              {!changedVoice && formatDuration(overview.duration_estimate_sec) + ' · '}{overview.source_count}{' '}
              {overview.source_count === 1 ? 'source' : 'sources'}
              {overview.cached && !changedVoice ? ' · cached' : ''}
            </div>
          </div>
        </div>

        {/* Speed Selector */}
        <div className="flex items-center gap-1 shrink-0" role="group" aria-label="Playback speed">
          {SPEEDS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onChangeSpeed(s)}
              className={`font-mono-code px-1.5 py-0.5 rounded text-[11px] font-semibold transition-colors ${
                speed === s
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-sky)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {s === 1 ? '1.0' : s}x
            </button>
          ))}
        </div>
      </div>

      {/* Progress Bar */}
      <div className="h-1.5 rounded-full bg-[var(--border-subtle)] overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-200"
          style={{
            width: `${isCurrent ? progress : 0}%`,
            backgroundColor: 'var(--accent-primary)',
          }}
        />
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {activePlaying ? (
            <button
              type="button"
              onClick={onPause}
              aria-label="Pause audio overview"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--accent-primary)] text-white text-[12px] font-semibold hover:bg-[var(--accent-hover)] transition-colors"
            >
              <Pause className="w-3.5 h-3.5" />
              Pause
            </button>
          ) : (
            <button
              type="button"
              onClick={activePaused ? onResume : onPlay}
              aria-label={activePaused ? 'Resume audio overview' : 'Play audio overview'}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--accent-primary)] text-white text-[12px] font-semibold hover:bg-[var(--accent-hover)] transition-colors"
            >
              <Play className="w-3.5 h-3.5" />
              {activePaused ? 'Resume' : 'Play'}
            </button>
          )}

          <button
            type="button"
            onClick={isCurrent ? onReplay : onPlay}
            aria-label="Replay audio overview"
            title="Replay"
            className="p-1.5 rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          {(activePlaying || activePaused) && (
            <button
              type="button"
              onClick={onStop}
              aria-label="Stop spoken audio overview"
              title="Stop & Interrupt"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--status-error)] hover:bg-[var(--bg-surface-muted)] transition-colors"
            >
              <Square className="w-3 h-3 fill-current" />
              Stop
            </button>
          )}
        </div>

        <span className="text-[11px] text-[var(--text-muted)]">
          {engineLabel}
          {activePlaying ? ' · Playing'
            : activePaused ? (progress === 0 ? ' · Ready · Press Resume' : ' · Paused')
              : changedVoice ? ' · Play with new voice' : ''}
        </span>
      </div>
    </div>
  );
}
