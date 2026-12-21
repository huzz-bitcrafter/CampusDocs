import { vi } from 'vitest';
import type { OverviewPlayer } from '../hooks/useAudioOverviews';

export function testOverviewPlayer(): OverviewPlayer {
  return {
    activeId: null, engine: null, isTtsSupported: true, isPlaying: false, isPaused: false,
    speed: 1, progress: 0, durationSec: 0, playbackError: null, job: null, studio: null,
    focus: '', voices: [], voiceId: undefined,
    play: vi.fn(), playWav: vi.fn(), pause: vi.fn(), resume: vi.fn(), replay: vi.fn(),
    stop: vi.fn(), changeSpeed: vi.fn(), setFocus: vi.fn(), changeVoice: vi.fn(),
    toggle: vi.fn(), request: vi.fn(),
  };
}
