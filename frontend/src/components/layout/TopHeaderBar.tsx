import {
  ChevronDown,
  FileText,
  Film,
  FolderOpen,
  PanelLeftOpen,
  Plus,
  Sparkles,
} from 'lucide-react';
import type { DocumentItem, QuotaSnapshot, Workspace } from '../../types/api';

interface TopHeaderBarProps {
  workspaces: Workspace[];
  activeWorkspace: Workspace;
  onSelectWorkspace: (workspaceId: string) => void;
  onCreateWorkspace: () => void;
  activeSourceCount: number;
  quota: QuotaSnapshot | null;
  activeDocument: DocumentItem | null;
  availableDocuments: DocumentItem[];
  onSelectActiveDocument: (docId: string) => void;
  onOpenDocumentsView: () => void;
  onToggleStudio: () => void;
  studioOpen: boolean;
  onOpenSettings: () => void;
  sidebarCollapsed: boolean;
  onExpandSidebar: () => void;
  rateLimitActive: boolean;
}

export function TopHeaderBar({
  workspaces,
  activeWorkspace,
  onSelectWorkspace,
  onCreateWorkspace,
  activeSourceCount,
  quota,
  activeDocument,
  availableDocuments,
  onSelectActiveDocument,
  onOpenDocumentsView,
  onToggleStudio,
  studioOpen,
  onOpenSettings,
  sidebarCollapsed,
  onExpandSidebar,
  rateLimitActive,
}: TopHeaderBarProps) {
  const quotaNearLimit =
    rateLimitActive || (quota ? quota.rpm_used >= quota.rpm_limit - 2 : false);

  return (
    <header className="shrink-0 z-10">
      {/* Main 56px Header Bar */}
      <div
        className="h-[56px] px-4 flex items-center justify-between gap-3 border-b border-[var(--border-subtle)]"
        style={{ backgroundColor: 'var(--bg-canvas)' }}
      >
        {/* Left: Workspace Badge & Subject Switcher */}
        <div className="flex items-center gap-2.5 min-w-0">
          {sidebarCollapsed && (
            <button
              type="button"
              onClick={onExpandSidebar}
              aria-label="Expand conversation sidebar"
              className="p-1.5 rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] transition-colors shrink-0"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          )}

          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-full bg-[var(--accent-soft)] text-[var(--accent-primary)] flex items-center justify-center shrink-0">
              <FolderOpen className="w-4 h-4" />
            </div>

            <div className="flex items-center gap-1 min-w-0">
              <div className="relative flex items-center min-w-0">
                <select
                  aria-label="Switch subject workspace"
                  value={activeWorkspace.id}
                  onChange={(e) => onSelectWorkspace(e.target.value)}
                  className="appearance-none bg-transparent pr-5 py-1 text-[13.5px] sm:text-[14px] font-semibold text-[var(--text-primary)] cursor-pointer focus:outline-none truncate max-w-[175px] sm:max-w-[260px]"
                >
                  {workspaces.map((ws) => (
                    <option
                      key={ws.id}
                      value={ws.id}
                      className="bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                    >
                      {ws.name} · {ws.subject_code}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="w-3.5 h-3.5 text-[var(--text-muted)] pointer-events-none -ml-4 shrink-0"
                  aria-hidden="true"
                />
              </div>

              <button
                type="button"
                onClick={onCreateWorkspace}
                aria-label="Create new subject workspace"
                title="Create new subject workspace"
                className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--accent-primary)] hover:bg-[var(--accent-soft)] transition-colors shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Right: CampusDocs Gemini Free Tier, Source Counter, Quota, Studio, Documents */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div
            className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-[12px] font-medium text-[var(--text-secondary)] whitespace-nowrap shrink-0"
            title="Sole LLM provider: Google Gemini Free Tier"
          >
            <Sparkles className="w-3.5 h-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
            <span>Gemini · Free Tier</span>
          </div>

          <button
            type="button"
            onClick={onOpenDocumentsView}
            className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12px] font-semibold whitespace-nowrap shrink-0 transition-colors"
            style={{
              backgroundColor:
                activeSourceCount > 0
                  ? 'var(--accent-soft)'
                  : 'color-mix(in srgb, var(--status-warning) 14%, transparent)',
              color:
                activeSourceCount > 0 ? 'var(--accent-primary)' : 'var(--status-warning)',
            }}
            title="Manage active workspace PDF sources"
          >
            <span className="font-mono-code tabular-nums">{activeSourceCount}</span>
            <span>{activeSourceCount === 1 ? 'source' : 'sources'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-surface-muted)] text-[12px] font-medium whitespace-nowrap shrink-0 transition-colors"
            style={{
              color: quotaNearLimit ? 'var(--status-warning)' : 'var(--status-success)',
            }}
            title="View Gemini Free-Tier RPM/RPD quota telemetry"
          >
            <span className="font-mono-code text-[11px] font-semibold">
              {quotaNearLimit ? 'Quota: Cooldown' : 'Quota: OK'}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleStudio}
            aria-pressed={studioOpen}
            className={`hidden sm:inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border text-[12px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
              studioOpen
                ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
                : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]'
            }`}
          >
            <Film className="w-3.5 h-3.5" />
            <span>Studio</span>
          </button>

          <button
            type="button"
            onClick={onOpenDocumentsView}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] text-[12px] font-semibold whitespace-nowrap shrink-0 transition-colors"
          >
            <FileText className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Documents</span>
            <span className="sm:hidden">Docs</span>
          </button>
        </div>
      </div>

      {/* 36px Active-Document Sub-Banner (Matches Screenshot 1) */}
      <div
        className="h-[36px] px-3 sm:px-4 flex items-center justify-center gap-2 border-b border-[var(--border-subtle)] text-[12px] overflow-hidden"
        style={{ backgroundColor: 'var(--bg-surface-muted)' }}
      >
        <span className="hidden sm:inline text-[var(--text-secondary)] whitespace-nowrap shrink-0">
          Ask me about
        </span>
        {availableDocuments.length > 0 && activeDocument ? (
          <>
            <select
              aria-label="Select document in PDF viewer"
              value={activeDocument.id}
              onChange={(e) => onSelectActiveDocument(e.target.value)}
              className="bg-transparent font-semibold text-[var(--text-primary)] cursor-pointer focus:outline-none max-w-[180px] sm:max-w-[240px] truncate min-w-0"
            >
              {availableDocuments.map((doc) => (
                <option
                  key={doc.id}
                  value={doc.id}
                  className="bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                >
                  {doc.original_filename}
                </option>
              ))}
            </select>
            <span className="text-[var(--text-muted)] shrink-0" aria-hidden="true">
              ·
            </span>
            <button
              type="button"
              onClick={onOpenDocumentsView}
              className="font-semibold text-[var(--accent-primary)] underline underline-offset-2 hover:text-[var(--accent-hover)] whitespace-nowrap shrink-0"
            >
              View Doc
            </button>
          </>
        ) : (
          <span className="text-[var(--text-muted)] truncate">No indexed PDF selected yet</span>
        )}
      </div>
    </header>
  );
}
