import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { BookOpen, FileText, Film, MessageSquare, Minimize2, PanelLeft, PanelRight } from 'lucide-react';

type View = 'notebook' | 'workspace';
type Focus = 'split' | 'pdf' | 'chat';
type Tab = 'sources' | 'pdf' | 'chat' | 'studio';

interface Layout {
  sourcesCollapsed: boolean;
  studioCollapsed: boolean;
  splitPdfOpen: boolean;
  pdfWidthPct: number;
  focus: Focus;
  mobileTab: Tab;
}

export function layoutKey(view: View, userId: string, workspaceId: string) {
  return `campusdocs.layout.v1:${view}:${encodeURIComponent(userId)}:${encodeURIComponent(workspaceId)}`;
}

export function readLayout(key: string, view: View): Layout {
  const defaults: Layout = {
    sourcesCollapsed: false,
    studioCollapsed: false,
    splitPdfOpen: view === 'workspace',
    pdfWidthPct: 48,
    focus: 'split',
    mobileTab: 'chat',
  };
  try {
    const saved = JSON.parse(window.localStorage.getItem(key) ?? 'null');
    if (!saved) return defaults;
    return {
      sourcesCollapsed: saved.sourcesCollapsed === true,
      studioCollapsed: saved.studioCollapsed === true,
      splitPdfOpen: defaults.splitPdfOpen || saved.splitPdfOpen === true,
      pdfWidthPct: Number.isFinite(saved.pdfWidthPct)
        ? Math.max(30, Math.min(68, saved.pdfWidthPct))
        : defaults.pdfWidthPct,
      focus: saved.focus === 'pdf' || saved.focus === 'chat' ? saved.focus : 'split',
      mobileTab: saved.mobileTab === 'sources' || saved.mobileTab === 'pdf' ||
        (view === 'notebook' && saved.mobileTab === 'studio') ? saved.mobileTab : 'chat',
    };
  } catch {
    return defaults;
  }
}

function usePanelWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    setWidth(element.clientWidth);
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => setWidth(element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}

export function useWorkspaceLayout(view: View, userId: string, workspaceId: string, openPdf = false) {
  const key = layoutKey(view, userId, workspaceId);
  const { ref, width } = usePanelWidth();
  const initial = () => {
    const layout = readLayout(key, view);
    if (openPdf) {
      layout.splitPdfOpen = true;
      layout.focus = 'split';
      layout.mobileTab = 'pdf';
    }
    return { key, openPdf, layout };
  };
  const [state, setState] = useState(initial);
  // Switch atomically so the previous page's layout never gets written to the new key.
  if (state.key !== key || state.openPdf !== openPdf) {
    setState(state.key !== key || openPdf ? initial() : { ...state, openPdf });
  }
  useEffect(() => {
    try {
      window.localStorage.setItem(state.key, JSON.stringify(state.layout));
    } catch {
      // Storage may be blocked or full. The controls still work for this visit.
    }
  }, [state]);
  const update = (changes: Partial<Layout>) => {
    setState((current) => ({ ...current, layout: { ...current.layout, ...changes } }));
  };
  return { ref, width, compact: width > 0 && width < 1000, layout: state.layout, update };
}

export function PanelTabs({
  view, active, onChange, sourceCount, viewerLabel = 'PDF',
}: {
  view: View;
  active: Tab;
  onChange: (tab: Tab) => void;
  sourceCount: number;
  viewerLabel?: string;
}) {
  const tabs: Tab[] = view === 'notebook' ? ['sources', 'chat', 'pdf', 'studio'] : ['sources', 'pdf', 'chat'];
  const labels = {
    sources: view === 'notebook' ? 'Sources' : `Sources (${sourceCount})`,
    chat: 'Chat',
    pdf: view === 'notebook' ? viewerLabel : `${viewerLabel} Viewer`,
    studio: 'Studio',
  };
  const icons = { sources: BookOpen, chat: MessageSquare, pdf: FileText, studio: Film };
  return (
    <div
      role="tablist"
      aria-label="Workspace mobile panels"
      className="flex mx-2 mb-2 p-1 rounded-full bg-[var(--bg-island)] border border-[var(--border-subtle)] shrink-0"
    >
      {tabs.map((tab, index) => {
        const Icon = icons[tab];
        return (
          <button
            key={tab}
            id={`panel-tab-${tab}`}
            role="tab"
            type="button"
            tabIndex={active === tab ? 0 : -1}
            aria-selected={active === tab}
            aria-controls="active-mobile-panel"
            className="flex flex-1 items-center justify-center gap-1.5 min-h-8 rounded-full text-[12px] font-medium text-[var(--text-muted)] aria-selected:bg-[var(--bg-tile)] aria-selected:text-[var(--text-primary)]"
            onClick={() => onChange(tab)}
            onKeyDown={(event) => {
              const { key } = event;
              if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) return;
              event.preventDefault();
              const delta = key === 'ArrowLeft' ? -1 : 1;
              const next = key === 'Home' ? 0 : key === 'End' ? tabs.length - 1
                : (index + delta + tabs.length) % tabs.length;
              onChange(tabs[next]);
              document.getElementById(`panel-tab-${tabs[next]}`)?.focus();
            }}
          >
            <Icon aria-hidden="true" className="hidden sm:inline w-3.5 h-3.5" />
            {labels[tab]}
          </button>
        );
      })}
    </div>
  );
}

export function PanelFocusControls({
  focus,
  onFocus,
  viewerLabel = 'PDF',
}: {
  viewerLabel?: string;
  focus: Focus;
  onFocus: (focus: Focus) => void;
}) {
  const choices = [
    { pane: 'pdf', label: `Maximize ${viewerLabel} viewer`, Icon: PanelLeft },
    { pane: 'chat', label: 'Maximize chat', Icon: PanelRight },
  ] as const;
  return (
    <div role="group" aria-label="Panel layout" className="flex rounded-full bg-[var(--bg-island)] border border-[var(--border-subtle)]">
      {choices.map(({ pane, label, Icon }) => {
        const active = focus === pane;
        const title = active ? 'Restore layout' : label;
        return (
          <button
            type="button"
            key={pane}
            title={title}
            aria-label={title}
            aria-pressed={active}
            onClick={() => onFocus(active ? 'split' : pane)}
            className="flex items-center justify-center w-8 h-8 rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-tile)] aria-pressed:text-[var(--accent-sky)]"
          >
            {active ? <Minimize2 className="w-4 h-4" /> : <Icon className="w-4 h-4" />}
          </button>
        );
      })}
    </div>
  );
}

// Preserve the preferred ratio on wide screens while keeping both toolbars usable on narrow ones.
export function splitBounds(width: number) {
  if (width <= 0) return { min: 30, max: 68 };
  return {
    min: Math.min(48, Math.max(30, Math.ceil((290 / width) * 100))),
    max: Math.max(48, Math.min(68, Math.floor((1 - 320 / width) * 100))),
  };
}

export function WorkspacePanels({
  layout,
  onResize,
  pdf,
  chat,
  viewerLabel = 'PDF',
}: {
  viewerLabel?: string;
  layout: Layout;
  onResize: (percent: number) => void;
  pdf: ReactNode;
  chat: ReactNode;
}) {
  const { ref, width } = usePanelWidth();
  const showPdf = layout.focus === 'pdf' || (layout.focus === 'split' && layout.splitPdfOpen);
  const showChat = layout.focus !== 'pdf';
  const split = showPdf && showChat;
  const { min, max } = splitBounds(width - 12);
  const clamp = (value: number) => Math.max(min, Math.min(max, Math.round(value)));
  const percent = clamp(layout.pdfWidthPct);

  return (
    <div ref={ref} className="flex flex-1 min-w-0 min-h-0 overflow-hidden">
      {showPdf && (
        <div className="flex min-w-0 h-full [&>*]:flex-1" style={{ flex: split ? percent : 1 }}>
          {pdf}
        </div>
      )}
      {split && (
        <div
          role="separator"
          tabIndex={0}
          aria-orientation="vertical"
          aria-label={`Resize ${viewerLabel} viewer and chat panels`}
          aria-valuenow={percent}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuetext={`${viewerLabel} ${percent}%, chat ${100 - percent}%`}
          title="Drag or use arrow keys to resize. Double-click to reset."
          onPointerDown={(event) => {
            if (event.button === 0) event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            if (!event.currentTarget.hasPointerCapture(event.pointerId) || width <= 12) return;
            const left = ref.current!.getBoundingClientRect().left;
            onResize(clamp(((event.clientX - left - 6) / (width - 12)) * 100));
          }}
          onDoubleClick={() => onResize(48)}
          onKeyDown={(event) => {
            const positions: Record<string, number> = {
              ArrowLeft: percent - 2, ArrowRight: percent + 2, Home: min, End: max,
            };
            if (Object.hasOwn(positions, event.key)) {
              event.preventDefault();
              onResize(clamp(positions[event.key]));
            }
          }}
          className="group w-3 flex items-center justify-center shrink-0 cursor-col-resize select-none touch-none focus-visible:outline-offset-[-2px]"
        >
          <span className="w-1 h-12 rounded-full bg-[var(--border-strong)] group-hover:bg-[var(--accent-primary)] group-focus-visible:bg-[var(--accent-primary)]" />
        </div>
      )}
      {showChat && (
        <div className="flex min-w-0 h-full [&>*]:flex-1" style={{ flex: split ? 100 - percent : 1 }}>
          {chat}
        </div>
      )}
    </div>
  );
}
