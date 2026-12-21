import { testOverviewPlayer } from '../../test/overviewPlayer';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { MediaArtifact, Workspace } from '../../types/api';
import { AudioOverviewPlayer } from './AudioOverviewPlayer';
import { OverviewControls } from './OverviewControls';
import { apiClient } from '../../api/client';
import { mockAdapter } from '../../api/mockAdapter';
import { trackId } from '../../hooks/useAudioOverviews';
import * as ExplainerModule from './ExplainerVideoCard';
import * as StudioDrawerModule from './StudioDrawer';
import { NotebookStudioPanel } from '../notebook/NotebookStudioPanel';

const SAMPLE_WORKSPACE: Workspace = {
  id: 'ws-media',
  user_id: 'u-media',
  name: 'Computer Networks',
  subject_code: 'CS302',
  description: 'TCP & Congestion Control',
  doc_count: 1,
  max_docs: 50,
  updated_at: '2026-12-18T10:00:00Z',
  created_at: '2026-12-18T09:00:00Z',
};

const AUDIO_ARTIFACT: MediaArtifact = {
  id: 'art-audio-1',
  workspace_id: 'ws-media',
  message_id: 'msg-1',
  artifact_type: 'audio_overview',
  topic: 'Audio Overview (msg-1)',
  status: 'ready',
  pipeline_step: 'done',
  duration_seconds: 36,
  citations: [],
  storyboard: [],
  download_url: '/api/v1/workspaces/ws-media/media/art-audio-1/download',
  error_message: null,
  created_at: '2026-12-18T10:05:00Z',
};

const EXPLAINER_NO_SLIDES: MediaArtifact = {
  id: 'art-video-empty',
  workspace_id: 'ws-media',
  message_id: null,
  artifact_type: 'explainer_video',
  topic: 'TCP Reno MP4',
  status: 'ready',
  pipeline_step: 'done',
  duration_seconds: 75,
  citations: [],
  storyboard: [],
  download_url: '/api/v1/workspaces/ws-media/media/art-video-empty/download?access_token=tok',
  error_message: null,
  created_at: '2026-12-18T10:06:00Z',
};

describe('Media components crash & audio sync regression tests (TDD)', () => {
  it('clearly labels a demo workspace overview and its browser voice', async () => {
    const demo = await mockAdapter.generateWorkspaceOverview('ws_cn_cs302', 'slow start');
    expect(demo.script_text).toContain('Demo audio overview');
    expect(demo.script_text).toContain('slow start');
    expect(demo.message_id).toBeNull();
    const original = apiClient.isMockMode;
    try {
      apiClient.isMockMode = true;
      const html = renderToStaticMarkup(
        <OverviewControls player={testOverviewPlayer()} overview={demo} messageId={null} />
      );
      expect(html).toContain('Browser voice · Demo');
      expect(html).not.toContain('Piper');
    } finally {
      apiClient.isMockMode = original;
    }
  });

  it('does not offer a speech fallback for an unauthorized recording', () => {
    const player = testOverviewPlayer();
    player.job = { id: trackId('m'), error: 'Access denied' };
    const html = renderToStaticMarkup(<OverviewControls player={player} messageId="m" />);
    expect(html).toContain('Access denied');
    expect(html).toContain('Retry audio');
    expect(html).not.toContain('Use browser voice');
  });

  it('ExplainerVideoCard does not crash when ready artifact has live MP4 but empty storyboard', () => {
    const html = renderToStaticMarkup(
      <ExplainerModule.ExplainerVideoCard
        artifact={EXPLAINER_NO_SLIDES}
        onDownload={vi.fn()}
        onPlayNarration={vi.fn()}
        onStopNarration={vi.fn()}
        activeAudioId={null}
        isAudioPlaying={false}
      />
    );
    expect(html).toContain('TCP Reno MP4');
    expect(html).toContain('<video');
    // Video tab should NOT expose competing browser TTS slide-deck Play button
    expect(html).not.toContain('Play explainer video');
  });

  it('StudioDrawer excludes audio_overview artifacts from Explainer Video list', () => {
    const html = renderToStaticMarkup(
      <StudioDrawerModule.StudioDrawer
        isOpen={true}
        onClose={vi.fn()}
        workspace={SAMPLE_WORKSPACE}
        artifacts={[AUDIO_ARTIFACT]}
        activeSourceCount={1}
        prefilledTopic=""
        onClearPrefilledTopic={vi.fn()}
        onArtifactsUpdated={vi.fn()}
        onNotify={vi.fn()}
        onPlayNarration={vi.fn()}
        onStopNarration={vi.fn()}
        activeAudioId={null}
        isAudioPlaying={false}
      />
    );
    expect(html).not.toContain('Audio Overview (msg-1)');
    expect(html).toContain('No explainer videos in');
  });

  it('NotebookStudioPanel excludes audio_overview artifacts from Explainer Video cards', () => {
    const html = renderToStaticMarkup(
      <NotebookStudioPanel
        activeSourceCount={1}
        artifacts={[AUDIO_ARTIFACT]}
        notes={[]}
        collapsed={false}
        onToggleCollapse={vi.fn()}
        onAddQuickNote={vi.fn()}
        onDeleteNote={vi.fn()}
        onOpenExplainerStudio={vi.fn()}
        audioPlayer={testOverviewPlayer()}
      />
    );
    expect(html).not.toContain('0 grounded slides');
  });

  it('ExplainerVideoCard exports getSlideDurationMs honoring slide.duration_sec instead of hardcoded 6500ms', () => {
    const helper = (ExplainerModule as Record<string, unknown>).getSlideDurationMs as
      | ((durationSec?: number) => number)
      | undefined;
    expect(typeof helper).toBe('function');
    expect(helper!(12)).toBe(12000);
    expect(helper!(1)).toBeGreaterThanOrEqual(2500);
    expect(helper!(undefined)).toBe(6500);
  });

  it('AudioOverviewPlayer markup exposes Play and Replay buttons cleanly when stopped (isCurrent=false)', () => {
    const html = renderToStaticMarkup(
      <AudioOverviewPlayer
        overview={{
          artifact_id: 'art-1',
          message_id: 'm-1',
          script_text: 'Sample script',
          duration_estimate_sec: 20,
          source_count: 1,
          cached: false,
          created_at: '2026-12-18T10:00:00Z',
        }}
        isCurrent={false}
        isPlaying={false}
        isPaused={false}
        progress={0}
        speed={1}
        onPlay={vi.fn()}
        onPause={vi.fn()}
        onResume={vi.fn()}
        onReplay={vi.fn()}
        onStop={vi.fn()}
        onChangeSpeed={vi.fn()}
      />
    );
    expect(html).toContain('aria-label="Replay audio overview"');
    expect(html).toContain('aria-label="Play audio overview"');
  });
});
