import { afterEach, describe, expect, it, vi } from 'vitest';
import * as audioHookModule from './useAudioPlayer';

describe('useAudioPlayer audio stabilization helpers (TDD)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('exports splitSpeechChunks that breaks long scripts into <=180 char sentence chunks', () => {
    const fn = (audioHookModule as Record<string, unknown>).splitSpeechChunks as
      | ((text: string, maxLen?: number) => string[])
      | undefined;

    expect(typeof fn).toBe('function');
    const longText =
      'TCP Reno implements Slow Start and Congestion Avoidance cleanly across networks. ' +
      'Fast Retransmit triggers immediately after three duplicate acknowledgments arrive at the sender. ' +
      'Fast Recovery then halves cwnd to ssthresh plus three MSS instead of resetting down to one MSS.';
    const chunks = fn!(longText, 180);
    expect(chunks.length).toBeGreaterThanOrEqual(2);
    expect(chunks.every((c) => c.length <= 180)).toBe(true);
    expect(chunks.join(' ')).toContain('TCP Reno');
    expect(chunks.join(' ')).toContain('Fast Recovery');
  });

  it('supports replay after stop and ignores stale cancelled utterance callbacks via AudioPlaybackController', () => {
    const ControllerCtor = (audioHookModule as Record<string, unknown>).AudioPlaybackController as
      | (new (opts: {
          onStateChange: (s: {
            activeId: string | null;
            isPlaying: boolean;
            isPaused: boolean;
            speed: 1 | 1.25 | 1.5;
            progress: number;
          }) => void;
          speakChunk: (text: string, rate: number, handlers: { onEnd: () => void; onError: (err?: string) => void }) => void;
          cancelSpeech: () => void;
          pauseSpeech: () => void;
          resumeSpeech: () => void;
          pauseDomMedia?: () => void;
          isSpeakingOrPending?: () => boolean;
          delayMs?: number;
        }) => {
          play: (id: string, text: string, durationSec?: number, speed?: 1 | 1.25 | 1.5) => void;
          pause: () => void;
          resume: () => void;
          stop: () => void;
          replay: () => void;
          changeSpeed: (next: 1 | 1.25 | 1.5) => void;
        })
      | undefined;

    expect(ControllerCtor).toBeDefined();

    vi.useFakeTimers();
    const spoken: Array<{ text: string; rate: number; handlers: { onEnd: () => void; onError: (err?: string) => void } }> = [];
    let latestState = { activeId: null as string | null, isPlaying: false, isPaused: false, speed: 1 as 1 | 1.25 | 1.5, progress: 0 };
    const cancelSpy = vi.fn();
    const pauseMediaSpy = vi.fn();

    const ctrl = new ControllerCtor!({
      onStateChange: (s) => {
        latestState = s;
      },
      speakChunk: (text, rate, handlers) => {
        spoken.push({ text, rate, handlers });
      },
      cancelSpeech: cancelSpy,
      pauseSpeech: vi.fn(),
      resumeSpeech: vi.fn(),
      pauseDomMedia: pauseMediaSpy,
      isSpeakingOrPending: () => spoken.length > 0,
      delayMs: 35,
    });

    ctrl.play('msg-1', 'Sentence one. Sentence two.');
    vi.advanceTimersByTime(40);
    expect(spoken).toHaveLength(1);
    expect(latestState.activeId).toBe('msg-1');
    expect(latestState.isPlaying).toBe(true);
    expect(pauseMediaSpy).toHaveBeenCalled();

    // Changing speed cancels previous utterance and starts new rate; stale onError from previous must NOT kill playback
    const firstHandlers = spoken[0].handlers;
    ctrl.changeSpeed(1.25);
    firstHandlers.onError('canceled');
    vi.advanceTimersByTime(40);
    expect(spoken).toHaveLength(2);
    expect(spoken[1].rate).toBe(1.25);
    expect(latestState.isPlaying).toBe(true);
    expect(latestState.activeId).toBe('msg-1');

    // Stop clears activeId, then Replay MUST still restart msg-1 cleanly
    ctrl.stop();
    expect(latestState.activeId).toBeNull();
    expect(latestState.isPlaying).toBe(false);
    ctrl.replay();
    vi.advanceTimersByTime(40);
    expect(spoken).toHaveLength(3);
    expect(latestState.activeId).toBe('msg-1');
    expect(latestState.isPlaying).toBe(true);
    expect(latestState.speed).toBe(1.25);

    // Pause, change speed while paused, and resume -> speaks current chunk at new speed (1.5x)
    ctrl.pause();
    expect(latestState.isPlaying).toBe(false);
    expect(latestState.isPaused).toBe(true);
    ctrl.changeSpeed(1.5);
    expect(latestState.speed).toBe(1.5);
    expect(latestState.isPaused).toBe(true);
    ctrl.resume();
    vi.advanceTimersByTime(40);
    expect(spoken).toHaveLength(4);
    expect(spoken[3].rate).toBe(1.5);
    expect(latestState.isPlaying).toBe(true);

    vi.useRealTimers();
  });

  it('advances across multiple sentence chunks and finishes at 100% only after final chunk ends', () => {
    const ControllerCtor = (audioHookModule as Record<string, unknown>).AudioPlaybackController as new (opts: {
      onStateChange: (s: {
        activeId: string | null;
        isPlaying: boolean;
        isPaused: boolean;
        speed: 1 | 1.25 | 1.5;
        progress: number;
      }) => void;
      speakChunk: (text: string, rate: number, handlers: { onEnd: () => void; onError: (err?: string) => void }) => void;
      cancelSpeech: () => void;
      pauseSpeech: () => void;
      resumeSpeech: () => void;
      isSpeakingOrPending?: () => boolean;
      delayMs?: number;
    }) => {
      play: (id: string, text: string, durationSec?: number) => void;
    };

    vi.useFakeTimers();
    const spoken: Array<{ text: string; handlers: { onEnd: () => void; onError: (err?: string) => void } }> = [];
    let latestState = { activeId: null as string | null, isPlaying: false, isPaused: false, speed: 1 as 1 | 1.25 | 1.5, progress: 0 };

    const ctrl = new ControllerCtor({
      onStateChange: (s) => {
        latestState = s;
      },
      speakChunk: (text, _rate, handlers) => {
        spoken.push({ text, handlers });
      },
      cancelSpeech: vi.fn(),
      pauseSpeech: vi.fn(),
      resumeSpeech: vi.fn(),
      isSpeakingOrPending: () => false,
      delayMs: 35,
    });

    const longScript =
      `${'First sentence about TCP slow start and window doubling per round trip time. '.repeat(2)}` +
      `${'Second sentence about three duplicate acknowledgments and fast retransmit recovery. '.repeat(2)}`;
    ctrl.play('msg-long', longScript, 40);
    expect(spoken.length).toBe(1);
    expect(latestState.isPlaying).toBe(true);

    // Finish intermediate chunk -> still playing next chunk, progress < 100
    spoken[0].handlers.onEnd();
    expect(spoken.length).toBe(2);
    expect(latestState.isPlaying).toBe(true);
    expect(latestState.progress).toBeLessThan(100);

    // Finish remaining chunks until playback completes
    for (let i = 1; i < spoken.length; i += 1) {
      spoken[i].handlers.onEnd();
    }
    expect(latestState.isPlaying).toBe(false);
    expect(latestState.progress).toBe(100);

    vi.useRealTimers();
  });

  it('does not pause DOM video on stop(), short-circuits on not-allowed, and guards resume() when not paused', () => {
    const ControllerCtor = (audioHookModule as Record<string, unknown>).AudioPlaybackController as new (opts: {
      onStateChange: (s: {
        activeId: string | null;
        isPlaying: boolean;
        isPaused: boolean;
        speed: 1 | 1.25 | 1.5;
        progress: number;
      }) => void;
      speakChunk: (text: string, rate: number, handlers: { onEnd: () => void; onError: (err?: string) => void }) => void;
      cancelSpeech: () => void;
      pauseSpeech: () => void;
      resumeSpeech: () => void;
      pauseDomMedia?: () => void;
      isSpeakingOrPending?: () => boolean;
      delayMs?: number;
    }) => {
      play: (id: string, text: string, durationSec?: number) => void;
      stop: () => void;
      resume: () => void;
    };

    vi.useFakeTimers();
    const spoken: Array<{ text: string; handlers: { onEnd: () => void; onError: (err?: string) => void } }> = [];
    let latestState = { activeId: null as string | null, isPlaying: false, isPaused: false, speed: 1 as 1 | 1.25 | 1.5, progress: 0 };
    const pauseDomMedia = vi.fn();
    const resumeSpeech = vi.fn();

    const ctrl = new ControllerCtor({
      onStateChange: (s) => {
        latestState = s;
      },
      speakChunk: (text, _rate, handlers) => {
        spoken.push({ text, handlers });
      },
      cancelSpeech: vi.fn(),
      pauseSpeech: vi.fn(),
      resumeSpeech,
      pauseDomMedia,
      isSpeakingOrPending: () => false,
      delayMs: 35,
    });

    const multiChunk =
      `${'First sentence about TCP slow start and window doubling per round trip time. '.repeat(2)}` +
      `${'Second sentence about three duplicate acknowledgments and fast retransmit recovery. '.repeat(2)}`;
    ctrl.play('m-1', multiChunk, 30);
    expect(pauseDomMedia).toHaveBeenCalledTimes(1);

    // Calling stop() (e.g. from <video onPlay>) must NOT pause DOM <video>/<audio>
    ctrl.stop();
    expect(pauseDomMedia).toHaveBeenCalledTimes(1);

    // Fatal 'not-allowed' error must NOT spam remaining chunks
    ctrl.play('m-2', multiChunk, 30);
    const beforeLen = spoken.length;
    spoken[beforeLen - 1].handlers.onError('not-allowed');
    expect(spoken.length).toBe(beforeLen);
    expect(latestState.isPlaying).toBe(false);

    // resume() after completion / non-paused state must be a no-op
    ctrl.resume();
    expect(resumeSpeech).not.toHaveBeenCalled();
    expect(latestState.isPlaying).toBe(false);

    vi.useRealTimers();
  });
});
