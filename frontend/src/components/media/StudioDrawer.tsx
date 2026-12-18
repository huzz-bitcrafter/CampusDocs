import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Film, Loader2, Sparkles, X } from 'lucide-react';
import { apiClient } from '../../api/client';
import type { MediaArtifact, Workspace } from '../../types/api';
import { ExplainerVideoCard } from './ExplainerVideoCard';

interface StudioDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  workspace: Workspace;
  artifacts: MediaArtifact[];
  activeSourceCount: number;
  prefilledTopic: string;
  onClearPrefilledTopic: () => void;
  onArtifactsUpdated: (artifacts: MediaArtifact[]) => void;
  onNotify: (msg: string, tone?: 'success' | 'warning' | 'error' | 'info') => void;
  onPlayNarration: (id: string, text: string, durationSec: number) => void;
  onStopNarration: () => void;
  activeAudioId: string | null;
  isAudioPlaying: boolean;
}

export function StudioDrawer({
  isOpen,
  onClose,
  workspace,
  artifacts,
  activeSourceCount,
  prefilledTopic,
  onClearPrefilledTopic,
  onArtifactsUpdated,
  onNotify,
  onPlayNarration,
  onStopNarration,
  activeAudioId,
  isAudioPlaying,
}: StudioDrawerProps) {
  const [topic, setTopic] = useState('');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (prefilledTopic) {
      setTopic(prefilledTopic);
      onClearPrefilledTopic();
    }
  }, [prefilledTopic, onClearPrefilledTopic]);

  const explainerArtifacts = useMemo(
    () => artifacts.filter((a) => a.artifact_type === 'explainer_video'),
    [artifacts]
  );

  // Poll any pending/generating video artifacts individually via /media/{aid}
  const generatingIds = explainerArtifacts
    .filter((a) => a.status === 'generating' || a.status === 'pending')
    .map((a) => a.id);
  const generatingKey = generatingIds.join(',');

  useEffect(() => {
    if (!isOpen || !generatingKey) return;
    let active = true;
    const idsToPoll = generatingKey.split(',').filter(Boolean);
    const timer = window.setInterval(async () => {
      try {
        const refreshed = await Promise.all(
          idsToPoll.map((id) => apiClient.getMediaArtifact(workspace.id, id))
        );
        if (!active) return;
        const byId = new Map(refreshed.map((item) => [item.id, item]));
        onArtifactsUpdated(artifacts.map((a) => byId.get(a.id) ?? a));
      } catch {
        // Ignore transient poll errors
      }
    }, 900);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [isOpen, generatingKey, artifacts, workspace.id, onArtifactsUpdated]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = topic.trim();
    if (!cleaned || creating) return;
    setCreating(true);
    try {
      const created = await apiClient.createExplainerVideo(workspace.id, cleaned);
      onArtifactsUpdated([created, ...artifacts]);
      setTopic('');
      onNotify(`Generating explainer video for “${cleaned}”…`, 'info');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not start video generation.';
      onNotify(message, 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleDownload = (artifact: MediaArtifact) => {
    if (!apiClient.isMockMode) {
      const url = apiClient.getMediaDownloadUrl(workspace.id, artifact.id);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${artifact.topic.replace(/\s+/g, '_')}.mp4`;
      a.click();
      return;
    }

    // Export a grounded storyboard + narration summary bundle in mock preview mode
    const blob = new Blob(
      [
        JSON.stringify(
          {
            campusdocs_explainer_mp4_manifest: artifact.id,
            workspace: `${workspace.name} (${workspace.subject_code})`,
            topic: artifact.topic,
            duration_seconds: artifact.duration_seconds,
            storyboard: artifact.storyboard,
            citations: artifact.citations,
          },
          null,
          2
        ),
      ],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${artifact.topic.replace(/[^a-z0-9]+/gi, '_').slice(0, 32)}_storyboard.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Downloaded grounded explainer storyboard package!', 'success');
  };

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-black/35"
      role="dialog"
      aria-modal="true"
      aria-label="Explainer Video Studio"
    >
      <div
        className="w-full max-w-[440px] h-full border-l border-[var(--border-subtle)] bg-[var(--bg-sidebar)] flex flex-col"
        style={{ boxShadow: 'var(--shadow-popover)' }}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Film className="w-4 h-4 text-[var(--accent-primary)]" />
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                Explainer Video Studio
              </h2>
            </div>
            <p className="text-[12px] text-[var(--text-muted)] mt-0.5">
              {workspace.name} · Grounded in {activeSourceCount} active{' '}
              {activeSourceCount === 1 ? 'source' : 'sources'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Studio drawer"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* New Video Form */}
        <form
          onSubmit={handleGenerate}
          className="p-4 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] space-y-2.5"
        >
          <label htmlFor="explainer-topic-input" className="block text-[12px] font-semibold">
            Generate 60–90s Source-Grounded Explainer MP4
          </label>
          <div className="flex gap-2">
            <input
              id="explainer-topic-input"
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder={`e.g., ${
                workspace.subject_code === 'CS304'
                  ? 'BCNF vs 3NF Decomposition'
                  : workspace.subject_code === 'CS306'
                    ? 'Banker’s Deadlock Avoidance'
                    : 'TCP Reno Fast Recovery vs Tahoe'
              }`}
              className="flex-1 h-9 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!topic.trim() || creating || activeSourceCount === 0}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[var(--accent-primary)] text-white text-[12.5px] font-semibold hover:bg-[var(--accent-hover)] disabled:opacity-50 whitespace-nowrap shrink-0 transition-colors"
            >
              {creating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>Create</span>
            </button>
          </div>
          <p className="text-[11px] text-[var(--text-muted)]">
            Pipeline: Retrieve chunks → Gemini Storyboard → Slides → Narration → FFmpeg MP4 + Source
            Attribution Slide.
          </p>
        </form>

        {/* Artifact List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {explainerArtifacts.length === 0 ? (
            <div className="text-center py-10 px-4 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)]">
              <Film className="w-7 h-7 text-[var(--text-muted)] mx-auto mb-2" />
              <p className="text-[13px] font-semibold text-[var(--text-primary)]">
                No explainer videos in {workspace.name} yet
              </p>
              <p className="text-[12px] text-[var(--text-muted)] mt-1">
                Enter any syllabus topic above or click “Explainer Video” on an assistant answer.
              </p>
            </div>
          ) : (
            explainerArtifacts.map((artifact) => (
              <ExplainerVideoCard
                key={artifact.id}
                artifact={artifact}
                onDownload={handleDownload}
                onPlayNarration={onPlayNarration}
                onStopNarration={onStopNarration}
                activeAudioId={activeAudioId}
                isAudioPlaying={isAudioPlaying}
              />
            ))
          )}
        </div>
      </div>
    </div>
  );
}
