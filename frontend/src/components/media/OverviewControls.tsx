import { apiClient } from '../../api/client';
import { trackId, type OverviewPlayer } from '../../hooks/useAudioOverviews';
import type { AudioOverviewPayload } from '../../types/api';
import { AudioOverviewPlayer } from './AudioOverviewPlayer';

export function VoicePicker({ player }: { player: OverviewPlayer }) {
  if (apiClient.isMockMode) return <span className="text-xs">Browser voice · Demo</span>;
  if (!player.voices.length) return <span className="text-xs">Piper · Server default</span>;
  return (
    <label className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
      Narration voice
      <select
        className="max-w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1"
        value={player.voiceId ?? ''}
        onChange={event => player.changeVoice(event.target.value)}
      >
        {player.voices.map(voice => <option key={voice.id} value={voice.id}>{voice.label}</option>)}
      </select>
    </label>
  );
}

export function OverviewControls({ player, messageId, overview }: {
  player: OverviewPlayer;
  messageId: string | null;
  overview?: AudioOverviewPayload | null;
}) {
  const id = trackId(messageId);
  const active = player.activeId === id;
  const job = player.job?.id === id ? player.job : null;
  const error = job?.error || (active && player.playbackError);
  const fallback = job ? job.fallback : active && player.engine === 'piper' && overview;
  if (!overview && !job) return null;
  const engine = apiClient.isMockMode ? 'Browser voice · Demo'
    : active && player.engine === 'browser' ? 'Browser voice' : 'Piper';
  const duration = active && player.engine === 'piper' && player.durationSec;
  const changedVoice = player.voiceId && player.voiceId !== overview?.voice_id;

  return (
    <div className="mt-3 space-y-2 text-xs text-[var(--text-secondary)]">
      {messageId !== null && !apiClient.isMockMode && <VoicePicker player={player} />}
      {error ? (
        <div className="space-y-2">
          <p role="alert">{error}</p>
          <div className="flex flex-wrap gap-3 font-medium">
            <button type="button" onClick={() => void player.request(messageId)}>Retry audio</button>
            {fallback && player.isTtsSupported && (
              <button type="button" onClick={() => player.play(id, fallback.script_text, fallback.duration_estimate_sec)}>
                Use browser voice
              </button>
            )}
          </div>
        </div>
      ) : job ? (
        <div className="flex items-center justify-between gap-2">
          <span role="status">Preparing audio…</span>
          <button type="button" onClick={player.stop}>Cancel audio</button>
        </div>
      ) : overview && (
        <AudioOverviewPlayer
          overview={duration ? { ...overview, duration_estimate_sec: duration } : overview}
          engineLabel={engine}
          changedVoice={!!changedVoice}
          isCurrent={active}
          isPlaying={player.isPlaying}
          isPaused={player.isPaused}
          progress={player.progress}
          speed={player.speed}
          onPlay={() => player.toggle(messageId)}
          onPause={player.pause}
          onResume={player.resume}
          onReplay={player.replay}
          onStop={player.stop}
          onChangeSpeed={player.changeSpeed}
        />
      )}
    </div>
  );
}
