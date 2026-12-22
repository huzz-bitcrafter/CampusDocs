import { useState } from 'react';
import {
  AudioLines,
  BookOpen,
  FileText,
  HelpCircle,
  PanelRightClose,
  PanelRightOpen,
  Sparkles,
  StickyNote,
  Trash2,
  Tv,
  X,
} from 'lucide-react';
import type { Citation, MediaArtifact } from '../../types/api';
import { trackId, type OverviewPlayer } from '../../hooks/useAudioOverviews';
import { OverviewControls, VoicePicker } from '../media/OverviewControls';

export interface SavedStudyNote {
  id: string;
  workspace_id: string;
  kind: 'note' | 'study_guide' | 'briefing_doc' | 'faq';
  title: string;
  content: string;
  citations: Citation[];
  created_at: string;
}

interface NotebookStudioPanelProps {
  activeSourceCount: number;
  artifacts: MediaArtifact[];
  notes: SavedStudyNote[];
  collapsed: boolean;
  onToggleCollapse: () => void;
  onAddQuickNote: (kind: SavedStudyNote['kind']) => void;
  onDeleteNote: (noteId: string) => void;
  onOpenExplainerStudio: (prefillTopic?: string) => void;
  audioPlayer: OverviewPlayer;
  className?: string;
}

export function NotebookStudioPanel({
  activeSourceCount,
  artifacts,
  notes,
  collapsed,
  onToggleCollapse,
  onAddQuickNote,
  onDeleteNote,
  onOpenExplainerStudio,
  audioPlayer,
  className = '',
}: NotebookStudioPanelProps) {
  const [calloutDismissed, setCalloutDismissed] = useState(false);
  const [expandedNoteId, setExpandedNoteId] = useState<string | null>(null);

  const handleAudioTileClick = () => {
    if (collapsed) onToggleCollapse();
    audioPlayer.toggle(null);
  };

  if (collapsed) {
    return (
      <aside
        aria-label="Studio panel (collapsed)"
        className={`w-[54px] shrink-0 h-full rounded-[20px] bg-[var(--bg-island)] border border-[var(--border-hairline)] dark:border-transparent shadow-[var(--shadow-card)] dark:shadow-none flex flex-col items-center py-3.5 gap-3 transition-all ${className}`}
      >
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Expand Studio panel"
          title="Expand Studio"
          className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-tile)] transition-colors"
        >
          <PanelRightOpen className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={handleAudioTileClick}
          disabled={activeSourceCount === 0}
          aria-label="Audio Overview"
          title="Audio Overview"
          className="w-8 h-8 rounded-lg bg-[var(--bg-tile)] text-[var(--accent-sky)] flex items-center justify-center hover:bg-[var(--bg-tile-hover)] transition-colors"
        >
          <AudioLines className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => onOpenExplainerStudio()}
          aria-label="Explainer Video"
          title="Explainer Video"
          className="w-8 h-8 rounded-lg bg-[var(--bg-tile)] text-emerald-600 dark:text-[#81C995] flex items-center justify-center hover:bg-[var(--bg-tile-hover)] transition-colors"
        >
          <Tv className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => onAddQuickNote('note')}
          aria-label="Add Note"
          title="Add Note"
          className="w-8 h-8 rounded-lg bg-[var(--bg-tile)] text-[var(--text-secondary)] flex items-center justify-center hover:bg-[var(--bg-tile-hover)] transition-colors"
        >
          <StickyNote className="w-4 h-4" />
        </button>
      </aside>
    );
  }

  const hasOutputs =
    audioPlayer.studio || audioPlayer.job?.id === trackId(null) ||
    artifacts.some(artifact => artifact.artifact_type === 'explainer_video') || notes.length > 0;

  return (
    <aside
      aria-label="Studio island"
      className={`w-full lg:w-[328px] shrink-0 h-full rounded-[20px] bg-[var(--bg-island)] border border-[var(--border-hairline)] dark:border-transparent shadow-[var(--shadow-card)] dark:shadow-none flex flex-col overflow-hidden ${className}`}
    >
      {/* Clean Island Header */}
      <div className="px-4 py-3 flex items-center justify-between border-b border-[var(--border-hairline)] shrink-0">
        <h2 className="text-[14.5px] font-medium tracking-[-0.01em] text-[var(--text-primary)]">
          Studio
        </h2>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Collapse Studio panel"
          title="Collapse Studio"
          className="hidden lg:inline-flex p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-tile)] transition-colors"
        >
          <PanelRightClose className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Studio Body */}
      <div className="flex-1 overflow-y-auto p-3.5 flex flex-col gap-3.5">
        {/* Top Dismissible Grounded Media Info Callout Card */}
        {!calloutDismissed && (
          <div className="rounded-xl bg-[var(--bg-callout)] border border-[var(--border-hairline)] dark:border-transparent p-3 text-[12px] leading-[18px] text-[var(--text-secondary)] flex items-start justify-between gap-2">
            <p>
              Audio Overviews &amp; FFmpeg Explainer Videos are grounded strictly in your{' '}
              <span className="text-[var(--text-primary)] font-medium">
                {activeSourceCount} active {activeSourceCount === 1 ? 'source' : 'sources'}
              </span>
              .
            </p>
            <button
              type="button"
              onClick={() => setCalloutDismissed(true)}
              aria-label="Dismiss Studio tip"
              className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="space-y-2">
          <VoicePicker player={audioPlayer} />
          <input
            aria-label="Audio overview focus"
            placeholder="Audio focus (optional)"
            maxLength={500}
            value={audioPlayer.focus}
            onChange={event => audioPlayer.setFocus(event.target.value)}
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1.5 text-xs"
          />
        </div>

        {/* 2-Column Studio Action Tile Grid */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={activeSourceCount === 0}
            onClick={handleAudioTileClick}
            className="bg-[var(--bg-tile)] hover:bg-[var(--bg-tile-hover)] border border-[var(--border-hairline)] dark:border-transparent rounded-xl px-2.5 py-2.5 flex items-center gap-2 text-[12.5px] font-medium text-[var(--text-primary)] transition-colors text-left disabled:opacity-45 whitespace-nowrap"
          >
            <AudioLines className="w-4 h-4 text-[var(--accent-sky)] shrink-0" />
            <span>Audio Overview</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenExplainerStudio()}
            className="bg-[var(--bg-tile)] hover:bg-[var(--bg-tile-hover)] border border-[var(--border-hairline)] dark:border-transparent rounded-xl px-2.5 py-2.5 flex items-center gap-2 text-[12.5px] font-medium text-[var(--text-primary)] transition-colors text-left whitespace-nowrap"
          >
            <Tv className="w-4 h-4 text-emerald-600 dark:text-[#81C995] shrink-0" />
            <span>Explainer Video</span>
          </button>

          <button
            type="button"
            onClick={() => onAddQuickNote('study_guide')}
            className="bg-[var(--bg-tile)] hover:bg-[var(--bg-tile-hover)] border border-[var(--border-hairline)] dark:border-transparent rounded-xl px-2.5 py-2.5 flex items-center gap-2 text-[12.5px] font-medium text-[var(--text-primary)] transition-colors text-left whitespace-nowrap"
          >
            <BookOpen className="w-4 h-4 text-rose-600 dark:text-[#F28B82] shrink-0" />
            <span>Study Guide</span>
          </button>

          <button
            type="button"
            onClick={() => onAddQuickNote('briefing_doc')}
            className="bg-[var(--bg-tile)] hover:bg-[var(--bg-tile-hover)] border border-[var(--border-hairline)] dark:border-transparent rounded-xl px-2.5 py-2.5 flex items-center gap-2 text-[12.5px] font-medium text-[var(--text-primary)] transition-colors text-left whitespace-nowrap"
          >
            <FileText className="w-4 h-4 text-amber-600 dark:text-[#FDD663] shrink-0" />
            <span>Briefing Doc</span>
          </button>

          <button
            type="button"
            onClick={() => onAddQuickNote('faq')}
            className="bg-[var(--bg-tile)] hover:bg-[var(--bg-tile-hover)] border border-[var(--border-hairline)] dark:border-transparent rounded-xl px-2.5 py-2.5 flex items-center gap-2 text-[12.5px] font-medium text-[var(--text-primary)] transition-colors text-left whitespace-nowrap"
          >
            <HelpCircle className="w-4 h-4 text-purple-600 dark:text-[#C58AF9] shrink-0" />
            <span>Concepts FAQ</span>
          </button>

          <button
            type="button"
            onClick={() => onAddQuickNote('note')}
            className="bg-[var(--bg-tile)] hover:bg-[var(--bg-tile-hover)] border border-[var(--border-hairline)] dark:border-transparent rounded-xl px-2.5 py-2.5 flex items-center gap-2 text-[12.5px] font-medium text-[var(--text-primary)] transition-colors text-left whitespace-nowrap"
          >
            <StickyNote className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
            <span>Add Note</span>
          </button>
        </div>

        {/* Saved Studio Outputs OR Subtle Centered Sparkle Empty Footer */}
        <div className="flex-1 flex flex-col pt-2 border-t border-[var(--border-hairline)]">
          {!hasOutputs ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center px-4 py-8">
              <Sparkles className="w-6 h-6 text-[var(--accent-sky)] mb-2.5 opacity-90" />
              <p className="text-[13px] font-medium text-[var(--accent-sky)]">
                Studio output will be saved here.
              </p>
              <p className="text-[12px] text-[var(--text-muted)] mt-1 leading-relaxed">
                Click Audio Overview, Explainer Video, or Study Guide above to generate grounded
                study artifacts.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              <OverviewControls player={audioPlayer} messageId={null} overview={audioPlayer.studio} />

              {/* Generated Explainer Video Artifacts */}
              {artifacts
                .filter((artifact) => artifact.artifact_type === 'explainer_video')
                .map((artifact) => (
                <button
                  key={artifact.id}
                  type="button"
                  onClick={() => onOpenExplainerStudio()}
                  className="w-full text-left rounded-xl bg-[var(--bg-tile)] hover:bg-[var(--bg-tile-hover)] border border-[var(--border-hairline)] dark:border-transparent p-3 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-600 dark:text-[#81C995]">
                      <Tv className="w-3.5 h-3.5" />
                      Explainer Video
                    </span>
                    <span className="font-mono-code text-[10.5px] text-[var(--text-muted)]">
                      {artifact.status === 'ready'
                        ? `${artifact.duration_seconds}s MP4`
                        : artifact.pipeline_step}
                    </span>
                  </div>
                  <p className="text-[13px] font-medium text-[var(--text-primary)] mt-1 line-clamp-1">
                    {artifact.topic}
                  </p>
                  <p className="text-[11.5px] text-[var(--text-muted)] mt-0.5">
                    {artifact.storyboard.length} grounded slides · Inspect &amp; play
                  </p>
                </button>
              ))}

              {/* Saved Study Notes */}
              {notes.map((note) => {
                const isExpanded = expandedNoteId === note.id;
                return (
                  <div
                    key={note.id}
                    className="rounded-xl bg-[var(--bg-tile)] border border-[var(--border-hairline)] dark:border-transparent p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setExpandedNoteId(isExpanded ? null : note.id)}
                        className="flex-1 min-w-0 text-left"
                      >
                        <div className="text-[10.5px] font-medium uppercase tracking-wide text-[var(--text-muted)]">
                          {note.kind.replace('_', ' ')}
                        </div>
                        <p className="text-[13px] font-medium text-[var(--text-primary)] mt-0.5 line-clamp-1">
                          {note.title}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteNote(note.id)}
                        aria-label={`Delete note ${note.title}`}
                        className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--status-error)] hover:bg-[var(--bg-tile-hover)] shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p
                      className={`text-[12px] text-[var(--text-secondary)] mt-1.5 leading-relaxed whitespace-pre-wrap ${
                        isExpanded ? '' : 'line-clamp-2'
                      }`}
                    >
                      {note.content}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
