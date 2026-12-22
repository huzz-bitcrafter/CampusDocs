import {
  ChevronLeft,
  ChevronRight,
  MousePointerClick,
  Search,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

interface PageControlsProps {
  format: string;
  pageNumber: number;
  totalPages: number;
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  searchOpen: boolean;
  onToggleSearch: () => void;
  selectModeActive: boolean;
  onToggleSelectMode: () => void;
  onPrevPage: () => void;
  onNextPage: () => void;
}

export function PageControls({
  format,
  pageNumber,
  totalPages,
  zoom,
  onZoomIn,
  onZoomOut,
  searchOpen,
  onToggleSearch,
  selectModeActive,
  onToggleSelectMode,
  onPrevPage,
  onNextPage,
}: PageControlsProps) {
  return (
    <div
      className="min-h-[48px] px-2 flex-wrap border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 shrink-0 relative"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      {/* Left: Zoom -, Zoom +, Search, Select text button with dark tooltip badge */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={onZoomOut}
          disabled={zoom <= 80}
          aria-label={`Zoom out ${format}`}
          title="Zoom out"
          className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] disabled:opacity-40 transition-colors"
        >
          <ZoomOut className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onZoomIn}
          disabled={zoom >= 135}
          aria-label={`Zoom in ${format}`}
          title="Zoom in"
          className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] disabled:opacity-40 transition-colors"
        >
          <ZoomIn className="w-4 h-4" />
        </button>

        <span className="font-mono-code text-[11px] text-[var(--text-muted)] px-1 hidden sm:inline">
          {zoom}%
        </span>

        <button
          type="button"
          onClick={onToggleSearch}
          aria-label={`Search inside ${format} page`}
          aria-pressed={searchOpen}
          title="Search in page"
          className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
            searchOpen
              ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]'
          }`}
        >
          <Search className="w-4 h-4" />
        </button>

        {/* Select text button + hover tooltip badge */}
        <div className="relative group">
          <div className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity absolute -top-9 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-[#282A2C] border border-white/10 text-[#E3E3E3] px-2.5 py-1 text-[11px] font-medium shadow-md">
            Select text
            <span
              className="absolute left-1/2 -bottom-1 -translate-x-1/2 w-2 h-2 rotate-45 bg-[#282A2C]"
              aria-hidden="true"
            />
          </div>
          <button
            type="button"
            onClick={onToggleSelectMode}
            aria-label={`Select text on ${format} page`}
            aria-pressed={selectModeActive}
            title="Highlight a passage to Explain, Summarise, or extract Key Points"
            className={`w-8 h-8 rounded-lg flex items-center justify-center border transition-colors ${
              selectModeActive
                ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
            }`}
          >
            <MousePointerClick className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Right: Page X of Y navigation */}
      <div
        className="flex items-center gap-1.5"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') onPrevPage();
          if (e.key === 'ArrowRight') onNextPage();
        }}
        aria-label={`${format} page navigation`}
      >
        <button
          type="button"
          onClick={onPrevPage}
          disabled={pageNumber <= 1}
          aria-label={`Previous ${format} page`}
          className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] disabled:opacity-35 transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <span className="font-mono-code text-[12px] font-semibold text-[var(--text-primary)] whitespace-nowrap px-1">
          Page {pageNumber} of {totalPages}
        </span>

        <button
          type="button"
          onClick={onNextPage}
          disabled={pageNumber >= totalPages}
          aria-label={`Next ${format} page`}
          className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] disabled:opacity-35 transition-colors"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
