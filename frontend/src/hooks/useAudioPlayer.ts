import { useCallback, useEffect, useRef, useState } from 'react';

export type PlaybackSpeed = 1.0 | 1.25 | 1.5;

export interface AudioPlayerSnapshot {
  activeId: string | null;
  isPlaying: boolean;
  isPaused: boolean;
  speed: PlaybackSpeed;
  progress: number;
}

export interface SpeechChunkHandlers {
  onEnd: () => void;
  onError: (err?: string) => void;
}

export interface AudioPlaybackControllerOptions {
  onStateChange: (snapshot: AudioPlayerSnapshot) => void;
  speakChunk: (text: string, rate: number, handlers: SpeechChunkHandlers) => void;
  cancelSpeech: () => void;
  pauseSpeech: () => void;
  resumeSpeech: () => void;
  pauseDomMedia?: () => void;
  isSpeakingOrPending?: () => boolean;
  delayMs?: number;
}

/** Break narration text into sentence-sized chunks so Chromium/Windows SAPI5 never drops >15s utterances. */
export function splitSpeechChunks(text: string, maxLen = 180): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxLen) return [cleaned];

  const sentences = cleaned.split(/(?<=[.!?])\s+/);
  const chunks: string[] = [];
  let current = '';

  const pushWrapped = (segment: string) => {
    const words = segment.split(/\s+/);
    let buf = '';
    for (const word of words) {
      if (!buf) {
        buf = word;
      } else if (`${buf} ${word}`.length <= maxLen) {
        buf = `${buf} ${word}`;
      } else {
        chunks.push(buf);
        buf = word;
      }
    }
    if (buf) chunks.push(buf);
  };

  for (const sentence of sentences) {
    if (!sentence) continue;
    if (sentence.length > maxLen) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      pushWrapped(sentence);
      continue;
    }
    if (!current) {
      current = sentence;
    } else if (`${current} ${sentence}`.length <= maxLen) {
      current = `${current} ${sentence}`;
    } else {
      chunks.push(current);
      current = sentence;
    }
  }
  if (current) chunks.push(current);
  return chunks.length > 0 ? chunks : [cleaned];
}

/**
 * Deterministic speech playback controller with sequence-token guards against
 * stale cancel/onerror races, post-cancel flush yield, chunk progression,
 * and persistent lastTrack state so Replay works after Stop.
 */
export class AudioPlaybackController {
  private readonly opts: AudioPlaybackControllerOptions;
  private state: AudioPlayerSnapshot = {
    activeId: null,
    isPlaying: false,
    isPaused: false,
    speed: 1.0,
    progress: 0,
  };
  private seq = 0;
  private lastTrack: { id: string; text: string; durationSec: number } | null = null;
  private chunks: string[] = [];
  private chunkIdx = 0;
  private durationSec = 45;
  private elapsedSec = 0;
  private progressTimer: ReturnType<typeof setInterval> | null = null;
  private speakDelayTimer: ReturnType<typeof setTimeout> | null = null;
  private needsRestartOnResume = false;

  constructor(opts: AudioPlaybackControllerOptions) {
    this.opts = opts;
  }

  private emit(patch: Partial<AudioPlayerSnapshot>) {
    this.state = { ...this.state, ...patch };
    this.opts.onStateChange(this.state);
  }

  private clearTimers() {
    if (this.progressTimer !== null) {
      clearInterval(this.progressTimer);
      this.progressTimer = null;
    }
    if (this.speakDelayTimer !== null) {
      clearTimeout(this.speakDelayTimer);
      this.speakDelayTimer = null;
    }
  }

  private startProgressTicker(rate: PlaybackSpeed) {
    if (this.progressTimer !== null) {
      clearInterval(this.progressTimer);
    }
    const totalSec = Math.max(8, this.durationSec);
    this.progressTimer = setInterval(() => {
      this.elapsedSec += 0.25 * rate;
      const chunkFloor =
        this.chunks.length > 0 ? (this.chunkIdx / this.chunks.length) * 100 : 0;
      const timedPct = Math.min(96, (this.elapsedSec / totalSec) * 100);
      this.emit({ progress: Math.max(this.state.progress, Math.max(chunkFloor, timedPct)) });
    }, 250);
  }

  private finishPlayback(mySeq: number) {
    if (mySeq !== this.seq) return;
    this.clearTimers();
    this.needsRestartOnResume = false;
    this.emit({ isPlaying: false, isPaused: false, progress: 100 });
  }

  private speakFromIndex(startIdx: number, rate: PlaybackSpeed, mySeq: number) {
    if (mySeq !== this.seq) return;
    if (startIdx >= this.chunks.length) {
      this.finishPlayback(mySeq);
      return;
    }

    this.chunkIdx = startIdx;
    const chunkText = this.chunks[startIdx];
    const floorPct = Math.max(2, Math.round((startIdx / Math.max(1, this.chunks.length)) * 100));
    if (this.state.progress < floorPct) {
      this.emit({ progress: floorPct });
    }

    try {
      this.opts.speakChunk(chunkText, rate, {
        onEnd: () => {
          if (mySeq !== this.seq) return;
          if (startIdx + 1 < this.chunks.length) {
            this.speakFromIndex(startIdx + 1, this.state.speed, mySeq);
          } else {
            this.finishPlayback(mySeq);
          }
        },
        onError: (err) => {
          if (mySeq !== this.seq) return;
          // Ignore spurious cancellation events; abort cleanly on fatal policy/engine errors
          if (err === 'canceled' || err === 'interrupted') return;
          if (err === 'not-allowed' || err === 'synthesis-unavailable' || err === 'audio-busy') {
            this.clearTimers();
            this.emit({ isPlaying: false, isPaused: false });
            return;
          }
          if (startIdx + 1 < this.chunks.length) {
            this.speakFromIndex(startIdx + 1, this.state.speed, mySeq);
          } else {
            this.clearTimers();
            this.emit({ isPlaying: false, isPaused: false });
          }
        },
      });
    } catch {
      // Visual progress timer fallback when SpeechSynthesis throws in constrained headless hosts
    }
  }

  private scheduleSpeak(startIdx: number, rate: PlaybackSpeed, mySeq: number, wasActive: boolean) {
    const delayMs = wasActive ? (this.opts.delayMs ?? 35) : 0;
    if (delayMs <= 0) {
      this.speakFromIndex(startIdx, rate, mySeq);
      return;
    }
    this.speakDelayTimer = setTimeout(() => {
      this.speakDelayTimer = null;
      this.speakFromIndex(startIdx, rate, mySeq);
    }, delayMs);
  }

  play(id: string, text: string, durationSec = 45, overrideSpeed?: PlaybackSpeed, startChunkIdx = 0) {
    const rate = overrideSpeed ?? this.state.speed;
    const mySeq = ++this.seq;
    this.clearTimers();
    this.needsRestartOnResume = false;
    this.opts.pauseDomMedia?.();

    const wasActive = Boolean(this.opts.isSpeakingOrPending?.());
    try {
      this.opts.cancelSpeech();
    } catch {
      // Ignore
    }

    this.lastTrack = { id, text, durationSec };
    this.chunks = splitSpeechChunks(text);
    this.durationSec = durationSec;
    this.chunkIdx = Math.min(Math.max(0, startChunkIdx), Math.max(0, this.chunks.length - 1));
    this.elapsedSec =
      this.chunks.length > 0 ? (this.chunkIdx / this.chunks.length) * Math.max(8, durationSec) : 0;

    this.emit({
      activeId: id,
      isPlaying: true,
      isPaused: false,
      speed: rate,
      progress: Math.max(
        2,
        this.chunks.length > 0 ? Math.round((this.chunkIdx / this.chunks.length) * 100) : 2
      ),
    });

    this.startProgressTicker(rate);
    this.scheduleSpeak(this.chunkIdx, rate, mySeq, wasActive);
  }

  pause() {
    if (!this.state.activeId || !this.state.isPlaying) return;
    if (this.progressTimer !== null) {
      clearInterval(this.progressTimer);
      this.progressTimer = null;
    }
    if (this.speakDelayTimer !== null) {
      clearTimeout(this.speakDelayTimer);
      this.speakDelayTimer = null;
      this.needsRestartOnResume = true;
    } else {
      try {
        this.opts.pauseSpeech();
      } catch {
        // Ignore
      }
    }
    this.emit({ isPlaying: false, isPaused: true });
  }

  resume() {
    if (!this.state.activeId || !this.state.isPaused) return;
    if (this.needsRestartOnResume && this.lastTrack) {
      this.play(
        this.lastTrack.id,
        this.lastTrack.text,
        this.lastTrack.durationSec,
        this.state.speed,
        this.chunkIdx
      );
      return;
    }
    try {
      this.opts.resumeSpeech();
    } catch {
      // Ignore
    }
    this.emit({ isPlaying: true, isPaused: false });
    this.startProgressTicker(this.state.speed);
  }

  stop() {
    this.seq += 1;
    this.clearTimers();
    this.needsRestartOnResume = false;
    try {
      this.opts.cancelSpeech();
    } catch {
      // Ignore
    }
    this.elapsedSec = 0;
    this.chunkIdx = 0;
    this.emit({
      activeId: null,
      isPlaying: false,
      isPaused: false,
      progress: 0,
    });
  }

  replay() {
    if (this.state.activeId && this.lastTrack && this.lastTrack.id === this.state.activeId) {
      this.play(this.lastTrack.id, this.lastTrack.text, this.lastTrack.durationSec, this.state.speed, 0);
      return;
    }
    if (this.lastTrack) {
      this.play(this.lastTrack.id, this.lastTrack.text, this.lastTrack.durationSec, this.state.speed, 0);
    }
  }

  changeSpeed(nextSpeed: PlaybackSpeed) {
    if (this.state.activeId && this.state.isPlaying && this.lastTrack) {
      this.play(
        this.lastTrack.id,
        this.lastTrack.text,
        this.lastTrack.durationSec,
        nextSpeed,
        this.chunkIdx
      );
      return;
    }
    if (this.state.activeId && this.state.isPaused) {
      // Cancel paused utterance so resume restarts current chunk at the newly selected speed
      this.seq += 1;
      try {
        this.opts.cancelSpeech();
      } catch {
        // Ignore
      }
      this.needsRestartOnResume = true;
    }
    this.emit({ speed: nextSpeed });
  }

  destroy() {
    this.seq += 1;
    this.clearTimers();
    try {
      this.opts.cancelSpeech();
    } catch {
      // Ignore
    }
  }
}

function pauseActiveDomMedia() {
  if (typeof document === 'undefined') return;
  document.querySelectorAll('audio, video').forEach((el) => {
    try {
      const media = el as HTMLMediaElement;
      if (!media.paused) media.pause();
    } catch {
      // Ignore
    }
  });
}

export function useAudioPlayer() {
  const isTtsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const [snapshot, setSnapshot] = useState<AudioPlayerSnapshot>({
    activeId: null,
    isPlaying: false,
    isPaused: false,
    speed: 1.0,
    progress: 0,
  });

  const controllerRef = useRef<AudioPlaybackController | null>(null);
  if (controllerRef.current === null) {
    controllerRef.current = new AudioPlaybackController({
      onStateChange: setSnapshot,
      speakChunk: (text, rate, handlers) => {
        if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = rate;
        utterance.lang = 'en-US';
        utterance.onend = () => handlers.onEnd();
        utterance.onerror = (ev) => handlers.onError((ev as { error?: string } | undefined)?.error);
        window.speechSynthesis.speak(utterance);
      },
      cancelSpeech: () => {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
      },
      pauseSpeech: () => {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.pause();
        }
      },
      resumeSpeech: () => {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.resume();
        }
      },
      pauseDomMedia: pauseActiveDomMedia,
      isSpeakingOrPending: () => {
        if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
        return Boolean(window.speechSynthesis.speaking || window.speechSynthesis.pending);
      },
      delayMs: 35,
    });
  }

  const play = useCallback(
    (id: string, text: string, durationSec = 45, overrideSpeed?: PlaybackSpeed) => {
      controllerRef.current?.play(id, text, durationSec, overrideSpeed);
    },
    []
  );

  const pause = useCallback(() => {
    controllerRef.current?.pause();
  }, []);

  const resume = useCallback(() => {
    controllerRef.current?.resume();
  }, []);

  const stop = useCallback(() => {
    controllerRef.current?.stop();
  }, []);

  const replay = useCallback(() => {
    controllerRef.current?.replay();
  }, []);

  const changeSpeed = useCallback((nextSpeed: PlaybackSpeed) => {
    controllerRef.current?.changeSpeed(nextSpeed);
  }, []);

  useEffect(() => {
    const ctrl = controllerRef.current;
    return () => {
      ctrl?.destroy();
    };
  }, []);

  return {
    isTtsSupported,
    activeId: snapshot.activeId,
    isPlaying: snapshot.isPlaying,
    isPaused: snapshot.isPaused,
    speed: snapshot.speed,
    progress: snapshot.progress,
    play,
    pause,
    resume,
    replay,
    stop,
    changeSpeed,
  };
}
