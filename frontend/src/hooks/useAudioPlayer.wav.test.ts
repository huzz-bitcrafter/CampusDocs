import { afterEach, describe, expect, it, vi } from 'vitest';
import { AudioPlaybackController, type AudioPlayerSnapshot } from './useAudioPlayer';

class FakeAudio {
  src = '';
  duration = Number.NaN;
  currentTime = 0;
  playbackRate = 1;
  paused = true;
  ended = false;
  onplaying?: () => void;
  onpause?: () => void;
  onended?: () => void;
  ontimeupdate?: () => void;
  ondurationchange?: () => void;
  onerror?: () => void;
  removeAttribute = vi.fn();
  load = vi.fn();
  play = vi.fn(async () => {
    this.paused = false;
    this.ended = false;
    this.onplaying?.();
  });
  pause = vi.fn(() => {
    this.paused = true;
    this.onpause?.();
  });
}

function setup() {
  const first = new FakeAudio();
  const second = new FakeAudio();
  const tracks = [first, second];
  vi.stubGlobal('Audio', function () {
    return tracks.shift();
  });
  const create = vi.spyOn(URL, 'createObjectURL')
    .mockReturnValueOnce('blob:first')
    .mockReturnValueOnce('blob:second');
  const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  const changed = vi.fn<(s: AudioPlayerSnapshot) => void>();
  const speak = vi.fn();
  const pauseVideo = vi.fn();
  const player = new AudioPlaybackController({
    onStateChange: changed,
    speakChunk: speak,
    pauseDomMedia: pauseVideo,
    cancelSpeech: vi.fn(),
    pauseSpeech: vi.fn(),
    resumeSpeech: vi.fn(),
  });
  const state = () => changed.mock.lastCall![0];
  return { player, first, second, state, create, revoke, speak, pauseVideo };
}

const wav = new Blob(['test WAV'], { type: 'audio/wav' });

describe('Piper WAV playback', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('uses media time, changes speed in place, and replays a finished recording', () => {
    const { player, first, state, create, speak } = setup();
    player.changeSpeed(1.25);
    player.playWav('answer', wav);
    expect(create).toHaveBeenCalledWith(wav);
    expect(first.src).toBe('blob:first');
    expect(first.playbackRate).toBe(1.25);
    first.ontimeupdate?.();
    expect(state()).toMatchObject({ activeId: 'answer', engine: 'piper', isPlaying: true, progress: 0 });
    first.duration = 12.5;
    first.ondurationchange?.();
    first.currentTime = 5;
    first.ontimeupdate?.();
    expect(state()).toMatchObject({ durationSec: 12.5, progress: 40 });
    player.pause();
    player.changeSpeed(1.5);
    expect(state()).toMatchObject({ isPaused: true, isPlaying: false, speed: 1.5 });
    player.resume();
    expect(first.playbackRate).toBe(1.5);
    player.changeSpeed(1);
    expect(first.currentTime).toBe(5);
    expect(first.playbackRate).toBe(1);
    expect(first.play).toHaveBeenCalledTimes(2);
    first.ended = true;
    first.onended?.();
    expect(state()).toMatchObject({ isPaused: false, isPlaying: false, progress: 100 });
    player.replay();
    expect(state()).toMatchObject({ isPlaying: true, progress: 0 });
    expect(first.currentTime).toBe(0);
    expect(create).toHaveBeenCalledTimes(1);
    expect(speak).not.toHaveBeenCalled();
    player.destroy();
  });

  it('waits for user-initiated resume when autoplay is blocked without speaking the script', async () => {
    const { player, first, state, speak, revoke } = setup();
    first.play.mockRejectedValueOnce(new DOMException('User gesture required', 'NotAllowedError'));
    player.playWav('answer', wav);
    await Promise.resolve();
    expect(state()).toMatchObject({ isPaused: true, isPlaying: false, playbackError: null });
    expect(revoke).not.toHaveBeenCalled();
    player.resume();
    expect(state()).toMatchObject({ isPaused: false, isPlaying: true });
    expect(speak).not.toHaveBeenCalled();
    player.destroy();
  });

  it('ignores stale events and play failures, revoking each URL on replacement or stop', async () => {
    const { player, first, second, state, revoke, speak, pauseVideo } = setup();
    first.play.mockRejectedValueOnce(new DOMException('Interrupted', 'AbortError'));
    player.playWav('one', wav);
    const staleError = first.onerror!;
    const staleEnd = first.onended!;
    player.playWav('two', wav);
    await Promise.resolve();
    first.ended = true;
    staleError();
    staleEnd();
    expect(state()).toMatchObject({ activeId: 'two', isPlaying: true, playbackError: null });
    expect(revoke).toHaveBeenCalledWith('blob:first');
    expect(first.removeAttribute).toHaveBeenCalledWith('src');
    expect(second.src).toBe('blob:second');
    expect(pauseVideo).toHaveBeenCalledTimes(2);
    player.stop();
    expect(second.pause).toHaveBeenCalled();
    expect(revoke).toHaveBeenCalledWith('blob:second');
    expect(pauseVideo).toHaveBeenCalledTimes(2);
    player.replay();
    expect(state()).toMatchObject({ activeId: null, engine: null, isPlaying: false });
    expect(speak).not.toHaveBeenCalled();
    player.destroy();
    expect(revoke).toHaveBeenCalledTimes(2);
  });

  it('reports decode errors and releases the failed recording without a browser fallback', () => {
    const { player, first, revoke, speak, state } = setup();
    player.playWav('answer', wav);
    first.onerror?.();
    expect(state()).toMatchObject({ activeId: 'answer', isPlaying: false, isPaused: false });
    expect(state().playbackError).toContain('retry');
    expect(revoke).toHaveBeenCalledWith('blob:first');
    expect(speak).not.toHaveBeenCalled();
    player.destroy();
  });

  it('keeps browser read-aloud exclusive and tears down live audio on unmount', () => {
    const { player, first, second, state, speak, revoke } = setup();
    player.playWav('answer', wav);
    player.play('read-aloud', 'Hello');
    expect(first.pause).toHaveBeenCalled();
    expect(state().engine).toBe('browser');
    player.playWav('new-answer', wav);
    speak.mock.calls[0][2].onEnd();
    expect(state()).toMatchObject({ activeId: 'new-answer', engine: 'piper', isPlaying: true });
    player.destroy();
    expect(second.pause).toHaveBeenCalled();
    expect(revoke.mock.calls).toEqual([['blob:first'], ['blob:second']]);
  });
});
