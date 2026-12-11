import { ImagePlus, Pin, SlidersHorizontal } from 'lucide-react';
import type { Workspace } from '../../types/api';
import { WorkspaceTactileIcon } from '../dashboard/WorkspaceArtwork';

interface WorkspaceHeroBannerProps {
  workspace: Workspace;
  activeSourceCount: number;
  defaultSummarySegments: { text: string; bold?: boolean }[];
  onOpenCustomize: () => void;
}

function formatBannerDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return 'Jun 2026';
  }
}

export function WorkspaceHeroBanner({
  workspace,
  activeSourceCount,
  defaultSummarySegments,
  onOpenCustomize,
}: WorkspaceHeroBannerProps) {
  const hasCover = Boolean(workspace.cover_image_url);
  const usingPinnedSummary = Boolean(workspace.use_custom_summary && workspace.custom_summary);
  const subjectInitial = (workspace.subject_code || workspace.name || 'C').slice(0, 1).toUpperCase();

  return (
    <div className="mb-4">
      {hasCover ? (
        /* Editorial Full-Bleed Rounded Hero Cover Banner */
        <div className="relative w-full h-[220px] rounded-[20px] overflow-hidden mb-5 group">
          <img
            src={workspace.cover_image_url!}
            alt={`${workspace.name} workspace cover`}
            className="w-full h-full object-cover"
          />

          {/* Multi-stop dark bottom-left readability scrim */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'linear-gradient(180deg, rgba(14,14,16,0.08) 0%, rgba(14,14,16,0.55) 55%, rgba(14,14,16,0.92) 100%)',
            }}
          />

          {/* Top-right hover Customize pill */}
          <button
            type="button"
            onClick={onOpenCustomize}
            className="absolute top-3.5 right-3.5 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity bg-[#0E0E10]/75 hover:bg-[#282A2C] text-[#E3E3E3] text-[12px] font-medium px-3 py-1.5 rounded-full flex items-center gap-1.5 backdrop-blur-sm border border-white/[0.12]"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Customize</span>
          </button>

          {/* Bottom-left editorial stack */}
          <div className="absolute bottom-5 left-6 right-6">
            <div className="flex items-center gap-2 mb-2">
              <span className="w-[22px] h-[22px] rounded-full bg-[#E46962] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                {subjectInitial}
              </span>
              <span className="text-[13px] font-medium text-[#E3E3E3]">
                {workspace.subject_code
                  ? `${workspace.subject_code} · Academic Workspace`
                  : 'ECE Dept · Academic Workspace'}
              </span>
            </div>

            <h1 className="text-[26px] sm:text-[28px] leading-[34px] font-medium tracking-[-0.02em] text-white line-clamp-2">
              {workspace.name}
            </h1>

            <p className="mt-1 text-[13px] text-[#C4C7C5] tabular-nums">
              {activeSourceCount} {activeSourceCount === 1 ? 'source' : 'sources'} ·{' '}
              {formatBannerDate(workspace.updated_at)}
            </p>
          </div>
        </div>
      ) : (
        /* Clean Compact Default Header (No Cover Set) */
        <div className="mb-4 group">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <WorkspaceTactileIcon icon={workspace.icon} size={36} />
              <div className="min-w-0">
                <h1 className="text-[24px] sm:text-[26px] leading-[32px] font-medium tracking-[-0.02em] text-[var(--text-primary)] truncate">
                  {workspace.name}
                </h1>
                <div className="flex items-center gap-2 mt-0.5 text-[12.5px] text-[var(--text-muted)]">
                  <span className="tabular-nums">
                    {activeSourceCount} {activeSourceCount === 1 ? 'source' : 'sources'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-code text-[11.5px] text-[var(--text-secondary)]">
                    {workspace.subject_code}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenCustomize}
              className="opacity-75 group-hover:opacity-100 inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] px-2.5 py-1 rounded-full hover:bg-[var(--bg-tile)] transition-all shrink-0"
            >
              <ImagePlus className="w-3.5 h-3.5" />
              <span>Add cover</span>
            </button>
          </div>
        </div>
      )}

      {/* Unboxed Editorial Overview Summary Directly Below Banner */}
      <div className="space-y-2">
        {usingPinnedSummary && (
          <div
            title="Custom summary pinned by student — 0 Gemini Free-Tier tokens consumed on workspace load"
            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--bg-tile)] text-[11px] font-medium text-[var(--accent-sky)]"
          >
            <Pin className="w-3 h-3" />
            <span>Pinned summary · 0 Gemini tokens used</span>
          </div>
        )}

        <p className="text-[14.5px] leading-[24px] text-[var(--text-primary)]">
          {usingPinnedSummary
            ? workspace.custom_summary
            : defaultSummarySegments.map((seg, i) =>
                seg.bold ? (
                  <strong key={i} className="font-semibold text-[var(--text-emphasis)]">
                    {seg.text}
                  </strong>
                ) : (
                  <span key={i}>{seg.text}</span>
                )
              )}
        </p>
      </div>
    </div>
  );
}
