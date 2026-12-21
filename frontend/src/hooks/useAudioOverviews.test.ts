import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../api/client';
import type { AudioOverviewPayload, MediaArtifact } from '../types/api';
import { loadRecording } from './useAudioOverviews';

const overview: AudioOverviewPayload = {
  message_id: 'message', artifact_id: 'recording', voice_id: 'amy', voice_version: 'v1',
  status: 'pending', script_text: 'TCP.', duration_estimate_sec: 7, source_count: 1,
  cached: true, created_at: '2026-12-21',
};
const media: MediaArtifact = {
  id: 'recording', workspace_id: 'ws', message_id: 'message', artifact_type: 'audio_overview',
  voice_id: 'amy', voice_version: 'v1', status: 'ready', topic: 'TCP', pipeline_step: 'done',
  duration_seconds: 12, download_url: null, storyboard: [], citations: [], error_message: null,
  created_at: '2026-12-21',
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('loading authenticated Piper recordings', () => {
  it('waits for the matching ready job even on a cached POST', async () => {
    vi.useFakeTimers();
    const status = vi.spyOn(apiClient, 'getMediaArtifact')
      .mockResolvedValueOnce({ ...media, status: 'pending' })
      .mockResolvedValueOnce({ ...media, status: 'generating' })
      .mockResolvedValueOnce(media);
    const wav = new Blob(['wave']);
    const download = vi.spyOn(apiClient, 'fetchOverviewWav').mockResolvedValue(wav);
    const { signal } = new AbortController();
    const loading = loadRecording('ws', overview, signal);
    await vi.advanceTimersByTimeAsync(500);
    expect(status).toHaveBeenCalledTimes(2);
    expect(download).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(750);
    await expect(loading).resolves.toEqual({ wav, duration: 12 });
    expect(download).toHaveBeenCalledExactlyOnceWith('ws', 'recording', signal);
  });

  it.each([
    { id: 'different' }, { workspace_id: 'other' }, { message_id: null },
    { artifact_type: 'explainer_video' as const }, { voice_id: 'ryan' }, { voice_version: 'v2' },
  ])('rejects a mismatched job %j before fetching any WAV', async patch => {
    vi.spyOn(apiClient, 'getMediaArtifact').mockResolvedValue({ ...media, ...patch });
    const download = vi.spyOn(apiClient, 'fetchOverviewWav');
    await expect(loadRecording('ws', overview, new AbortController().signal)).rejects.toMatchObject({ status: 403 });
    expect(download).not.toHaveBeenCalled();
  });

  it('stops polling on failure', async () => {
    const status = vi.spyOn(apiClient, 'getMediaArtifact').mockResolvedValue({ ...media, status: 'failed' });
    await expect(loadRecording('ws', overview, new AbortController().signal)).rejects.toThrow(/failed/);
    expect(status).toHaveBeenCalledTimes(1);
  });

  it.each(['timeout', 'workspace changed'])('cancels poll backoff on %s', async reason => {
    vi.useFakeTimers();
    const status = vi.spyOn(apiClient, 'getMediaArtifact').mockResolvedValue({ ...media, status: 'generating' });
    const controller = new AbortController();
    const loading = loadRecording('ws', overview, controller.signal);
    await vi.advanceTimersByTimeAsync(100);
    controller.abort(reason);
    await expect(loading).rejects.toBe(reason);
    expect(vi.getTimerCount()).toBe(0);
    expect(status).toHaveBeenCalledTimes(1);
  });

  it.each([401, 403, 404])('propagates denied or missing WAVs (%i) with no token in the URL', async status => {
    vi.stubGlobal('window', { localStorage: { getItem: () => 'test-token' } });
    const fetch = vi.fn().mockResolvedValue(new Response('', { status }));
    vi.stubGlobal('fetch', fetch);
    await expect(apiClient.fetchOverviewWav('ws', 'recording', new AbortController().signal))
      .rejects.toMatchObject({ status });
    const [url, init] = fetch.mock.calls[0];
    expect(url).toMatch(/\/workspaces\/ws\/media\/recording\/download$/);
    expect(init.headers.Authorization).toBe('Bearer test-token');
  });

  it('does not treat an error page as playable audio', async () => {
    vi.stubGlobal('window', { localStorage: { getItem: () => 'test-token' } });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>oops</html>')));
    await expect(apiClient.fetchOverviewWav('ws', 'recording', new AbortController().signal))
      .rejects.toThrow(/Invalid audio/);
  });
});
