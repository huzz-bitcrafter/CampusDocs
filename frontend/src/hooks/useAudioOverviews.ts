import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { apiClient } from '../api/client';
import { CampusDocsApiError, type AudioOverviewPayload, type AudioVoice, type Message } from '../types/api';
import { useAudioPlayer } from './useAudioPlayer';

type Job = { id: string; error?: string; fallback?: AudioOverviewPayload };
export const trackId = (messageId: string | null) => 'overview:' + (messageId ?? 'studio');

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const cancel = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', cancel);
      resolve();
    }, ms);
    signal.addEventListener('abort', cancel, { once: true });
  });
}

// The POST may return a cached job that is still synthesizing. Only the matching
// artifact's status and its authenticated download establish that we can play it.
export async function loadRecording(
  workspaceId: string, overview: AudioOverviewPayload, signal: AbortSignal
) {
  let interval = 500;
  for (;;) {
    signal.throwIfAborted();
    const media = await apiClient.getMediaArtifact(workspaceId, overview.artifact_id, signal);
    signal.throwIfAborted();
    if (media.id !== overview.artifact_id || media.workspace_id !== workspaceId ||
        media.artifact_type !== 'audio_overview' || media.message_id !== overview.message_id ||
        media.voice_id !== overview.voice_id || media.voice_version !== overview.voice_version) {
      throw new CampusDocsApiError({ code: 'WORKSPACE_FORBIDDEN', message: 'Recording does not match this overview.' }, 403);
    }
    if (media.status === 'failed') throw new Error('Narration failed. Try again or choose another voice.');
    if (media.status === 'ready') {
      const wav = await apiClient.fetchOverviewWav(workspaceId, media.id, signal);
      return { wav, duration: media.duration_seconds };
    }
    await wait(interval, signal);
    interval = Math.min(2000, interval * 1.5);
  }
}

export function useAudioOverviews(
  userId: string | undefined, workspaceId: string | null, conversationId: string | null,
  selection: string, inWorkspace: boolean, setMessages: Dispatch<SetStateAction<Message[]>>
) {
  const player = useAudioPlayer();
  const [job, setJob] = useState<Job | null>(null);
  const [studio, setStudio] = useState<AudioOverviewPayload | null>(null);
  const [focus, setFocus] = useState('');
  const [voices, setVoices] = useState<AudioVoice[]>([]);
  const [voiceId, setVoiceId] = useState<string>();
  const initialVoice = useRef<Promise<string | undefined> | null>(null);
  const key = `campusdocs_narrator:${userId}:${workspaceId}`;
  const current = useRef<{ id: string; controller: AbortController } | null>(null);
  const { stop: stopPlayer, play: speak } = player;

  const stop = useCallback(() => {
    current.current?.controller.abort();
    current.current = null;
    setJob(null);
    stopPlayer();
  }, [stopPlayer]);

  useEffect(() => {
    const controller = new AbortController();
    initialVoice.current = null;
    setVoices([]);
    setVoiceId(undefined);
    setFocus('');
    if (userId && workspaceId && !apiClient.isMockMode) {
      const timeout = setTimeout(() => controller.abort(), 10000);
      initialVoice.current = apiClient.getAudioVoices(workspaceId, controller.signal).then(catalog => {
        if (controller.signal.aborted) return;
        let preferred: string | null = null;
        try { preferred = localStorage.getItem(key); } catch { /* storage optional */ }
        setVoices(catalog.voices);
        const selected = catalog.voices.find(v => v.id === preferred)?.id ?? catalog.default_voice_id ?? undefined;
        setVoiceId(selected);
        return selected;
      }).catch(() => undefined).finally(() => clearTimeout(timeout));
    }
    return () => controller.abort();
  }, [userId, workspaceId, key]);

  useEffect(() => {
    stop();
    return () => current.current?.controller.abort();
  }, [stop, userId, workspaceId, conversationId, inWorkspace]);

  useEffect(() => {
    setStudio(null);
    if (job?.id === trackId(null) || current.current?.id === trackId(null) || player.activeId === trackId(null)) stop();
  }, [selection, workspaceId, userId, focus]); // Only source or scope edits invalidate Studio.

  const changeVoice = (id: string) => {
    if (!voices.some(v => v.id === id)) return;
    stop();
    setVoiceId(id);
    try { localStorage.setItem(key, id); } catch { /* memory only */ }
  };

  const play = useCallback((id: string, text: string, duration: number) => {
    stop();
    speak(id, text, duration);
  }, [speak, stop]);

  async function request(messageId: string | null) {
    const id = trackId(messageId);
    if (!workspaceId || current.current?.id === id) return;
    stop();
    const controller = new AbortController();
    const { signal } = controller;
    current.current = { id, controller };
    setJob({ id });
    let overview: AudioOverviewPayload | undefined;
    const save = (value: AudioOverviewPayload) => {
      if (messageId === null) setStudio(value);
      else setMessages(prev => prev.map(m => m.id === messageId ? { ...m, audio_overview: value } : m));
    };
    const timer = setTimeout(() => controller.abort('timeout'), 150000);
    try {
      // A quick click just after navigation must still honor a saved voice.
      const narrator = voiceId ?? await initialVoice.current ?? undefined;
      signal.throwIfAborted();
      const response = messageId === null
        ? await apiClient.generateWorkspaceOverview(workspaceId, focus.trim(), narrator, signal)
        : await apiClient.generateAudioOverview(workspaceId, messageId, narrator, signal);
      signal.throwIfAborted();
      if (response.message_id !== messageId || (narrator && response.voice_id !== narrator)) {
        throw new Error('The returned overview does not match the request.');
      }
      overview = response;
      save(response);
      if (apiClient.isMockMode) {
        if (!player.isTtsSupported) throw new Error('Browser speech is unavailable in this demo.');
        speak(id, response.script_text, response.duration_estimate_sec);
      } else {
        const { wav, duration } = await loadRecording(workspaceId, response, signal);
        signal.throwIfAborted();
        save({ ...response, status: 'ready', duration_estimate_sec: duration });
        player.playWav(id, wav);
      }
      setJob(null);
    } catch (err) {
      if (current.current?.controller !== controller) return;
      const denied = err instanceof CampusDocsApiError && [401, 403, 404].includes(err.status);
      const error = signal.reason === 'timeout' ? 'Still waiting for audio. Retry to check again.'
        : err instanceof Error ? err.message : 'Unable to prepare audio. Please retry.';
      setJob({ id, error, fallback: denied || apiClient.isMockMode ? undefined : overview });
    } finally {
      clearTimeout(timer);
      if (current.current?.controller === controller) current.current = null;
    }
  }

  function toggle(messageId: string | null) {
    if (player.activeId === trackId(messageId)) {
      if (player.isPlaying) return player.pause();
      if (player.isPaused) return player.resume();
      if (!player.playbackError) return player.replay();
    }
    void request(messageId);
  }

  return {
    ...player, stop, play, job, studio, focus, setFocus, voices, voiceId, changeVoice, toggle, request,
  };
}

export type OverviewPlayer = ReturnType<typeof useAudioOverviews>;
