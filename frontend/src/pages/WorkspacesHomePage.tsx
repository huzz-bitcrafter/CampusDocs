import { GeminiMark } from '../components/common/GeminiMark';
import { useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronRight,
  Columns2,
  Compass,
  FileText,
  Globe,
  LayoutGrid,
  List,
  ListFilter,
  Moon,
  MoreVertical,
  Pencil,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  Sun,
  Trash2,
} from 'lucide-react';
import { ConfirmPageDelete, HomeOverview } from '../components/home/HomeOverview';
import type { NewPage, Space, QuotaSnapshot, User, Workspace } from '../types/api';
import type { ThemeMode } from '../hooks/useTheme';
import { BrandLogo } from '../components/common/BrandLogo';
import {
  FeaturedEditorialCover,
  WorkspaceTactileIcon,
} from '../components/dashboard/WorkspaceArtwork';
import { DashboardSettingsPopover } from '../components/dashboard/DashboardSettingsPopover';

type DashboardTab = 'all' | 'mine' | 'featured' | 'archives';
type SortMode = 'recent' | 'sources' | 'alpha';

interface WorkspacesHomePageProps {
  spaces: Space[];
  activeSpaceId: string | null;
  onOpenCalendar?: () => void;
  onQuickCreate: (page: NewPage) => Promise<void>;
  onUpdatePage: (id: string, changes: Partial<Workspace>) => Promise<void>;
  user: User;
  workspaces: Workspace[];
  quota: QuotaSnapshot | null;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenWorkspace: (workspaceId: string, targetView?: 'notebook' | 'workspace') => void;
  onCreateWorkspaceClick: () => void;
  onCustomizeWorkspace: (workspace: Workspace, focusTitle?: boolean) => void;
  onDeleteWorkspace: (workspaceId: string) => Promise<void>;
  onOpenDocumentsView: () => void;
  onOpenSettingsModal: () => void;
  onLogout: () => void;
  onNotify: (msg: string, tone?: 'success' | 'warning' | 'error' | 'info') => void;
}

function formatShortDate(iso: string): string {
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

function publisherMonogram(publisher = 'CD'): { label: string; bg: string; fg: string } {
  const lower = publisher.toLowerCase();
  if (lower.includes('ieee')) return { label: 'IE', bg: '#FFFFFF', fg: '#111111' };
  if (lower.includes('mit')) return { label: 'MI', bg: '#B45309', fg: '#FFFFFF' };
  if (lower.includes('gate')) return { label: 'G', bg: '#E11D48', fg: '#FFFFFF' };
  return { label: 'PN', bg: '#E5E7EB', fg: '#111111' };
}

export function WorkspacesHomePage({
  spaces,
  activeSpaceId,
  onQuickCreate,
  onOpenCalendar,
  onUpdatePage,
  user,
  workspaces,
  quota,
  theme,
  onToggleTheme,
  onOpenWorkspace,
  onCreateWorkspaceClick,
  onCustomizeWorkspace,
  onDeleteWorkspace,
  onOpenDocumentsView,
  onOpenSettingsModal,
  onLogout,
  onNotify,
}: WorkspacesHomePageProps) {
  const [deleting, setDeleting] = useState<Workspace | null>(null);
  const [activeTab, setActiveTab] = useState<DashboardTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [sortMode, setSortMode] = useState<SortMode>('recent');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [appMenuOpen, setAppMenuOpen] = useState(false);
  const [openCardMenuId, setOpenCardMenuId] = useState<string | null>(null);

  const settingsBtnRef = useRef<HTMLButtonElement | null>(null);

  const initials = user.full_name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const featuredWorkspaces = useMemo(() => {
    return workspaces.filter((ws) => {
      if (!ws.is_featured) return false;
      if (!normalizedQuery) return true;
      return (
        ws.name.toLowerCase().includes(normalizedQuery) ||
        ws.subject_code.toLowerCase().includes(normalizedQuery) ||
        (ws.publisher ?? '').toLowerCase().includes(normalizedQuery)
      );
    });
  }, [workspaces, normalizedQuery]);

  const recentWorkspaces = useMemo(() => {
    const filtered = workspaces.filter((ws) => {
      if (ws.is_featured) return false;
      if (activeTab === 'archives' && !ws.is_archived) return false;
      if (!normalizedQuery) return true;
      return (
        ws.name.toLowerCase().includes(normalizedQuery) ||
        ws.subject_code.toLowerCase().includes(normalizedQuery) ||
        ws.description.toLowerCase().includes(normalizedQuery)
      );
    });

    const sorted = [...filtered];
    if (sortMode === 'sources') {
      sorted.sort((a, b) => b.doc_count - a.doc_count);
    } else if (sortMode === 'alpha') {
      sorted.sort((a, b) => a.name.localeCompare(b.name));
    }
    return sorted;
  }, [workspaces, activeTab, normalizedQuery, sortMode]);

  const showFeaturedSection = activeTab === 'all' || activeTab === 'featured';
  const showRecentSection = activeTab !== 'featured';

  const cycleSort = () => {
    const next: SortMode =
      sortMode === 'recent' ? 'sources' : sortMode === 'sources' ? 'alpha' : 'recent';
    setSortMode(next);
    const label =
      next === 'recent'
        ? 'Sorted by recently updated'
        : next === 'sources'
          ? 'Sorted by source count'
          : 'Sorted alphabetically (A–Z)';
    onNotify(label, 'info');
  };

  const resolveTargetWorkspaceId = (ws: Workspace) =>
    workspaces.find(page => page.id === ws.linked_workspace_id)?.id ?? ws.id;

  return (
    <div
      className="flex-1 min-w-0 h-full overflow-y-auto bg-[var(--bg-obsidian-canvas)] text-[var(--text-primary)] selection:bg-[#2563EB]/30 transition-colors"
      onClick={() => {
        if (openCardMenuId) setOpenCardMenuId(null);
        if (appMenuOpen) setAppMenuOpen(false);
      }}
    >
      {/* Top Navigation Taskbar (64px height, px-4 sm:px-8) */}
      <header className="sticky top-0 z-30 h-[64px] px-2 min-[360px]:px-4 sm:px-8 bg-[var(--bg-obsidian-canvas)] flex items-center justify-between gap-1 min-[360px]:gap-3 border-b border-[var(--border-hairline)]">
        {/* Left Cluster: Brand + Filter Tabs */}
        <div className="flex items-center min-w-0">
          <button
            type="button"
            onClick={() => {
              setActiveTab('all');
              setSearchQuery('');
            }}
            className="flex items-center gap-2.5 shrink-0 rounded-lg group"
          >
            <BrandLogo size={28} className="transition-transform group-hover:scale-105" />
            <span className="max-[500px]:sr-only text-[18px] font-medium tracking-[-0.015em] text-[var(--text-primary)]">
              CampusDocs
            </span>
          </button>

          <nav
            aria-label="Workspace filter tabs"
            className="hidden min-[1720px]:flex items-center ml-8 gap-1"
          >
            <button
              type="button"
              onClick={() => setActiveTab('all')}
              className={`rounded-full px-4 py-1.5 text-[13.5px] transition-colors ${
                activeTab === 'all'
                  ? 'bg-[var(--bg-tile)] text-[var(--text-primary)] font-medium'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] font-normal'
              }`}
            >
              All
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('mine')}
              className={`rounded-full px-3.5 py-1.5 text-[13.5px] transition-colors ${
                activeTab === 'mine'
                  ? 'bg-[var(--bg-tile)] text-[var(--text-primary)] font-medium'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] font-normal'
              }`}
            >
              My workspaces
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('featured')}
              className={`rounded-full px-3.5 py-1.5 text-[13.5px] inline-flex items-center gap-1.5 transition-colors ${
                activeTab === 'featured'
                  ? 'bg-[var(--bg-tile)] text-[var(--text-primary)] font-medium'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] font-normal'
              }`}
            >
              <Compass className="w-4 h-4 shrink-0" />
              <span>Featured</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('archives')}
              className={`rounded-full px-3.5 py-1.5 text-[13.5px] transition-colors ${
                activeTab === 'archives'
                  ? 'bg-[var(--bg-tile)] text-[var(--text-primary)] font-medium'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] font-normal'
              }`}
            >
              Subject archives
            </button>
          </nav>
        </div>

        {/* Right Cluster: Search Pill, Theme Toggle Pill, Grid/List Toggle, Gear, FREE TIER, 9-Dot, Avatar */}
        <div className="flex items-center gap-0.5 min-[360px]:gap-2 sm:gap-2.5 shrink-0">
          {/* Search Input Pill */}
          <div className="relative hidden lg:flex items-center">
            <Search
              className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search workspaces"
              aria-label="Search workspaces"
              className="w-[195px] xl:w-[245px] h-9 rounded-full bg-[var(--bg-island)] border border-[var(--border-subtle)] pl-9 pr-3.5 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none transition-colors"
            />
          </div>

          {/* Appearance Theme Switcher (Homepage Taskbar) */}
          <div
            role="group"
            aria-label="Appearance theme"
            className="h-9 rounded-full bg-[var(--bg-island)] border border-[var(--border-subtle)] p-0.5 flex items-center"
          >
            <button
              type="button"
              onClick={() => {
                if (theme !== 'light') onToggleTheme();
              }}
              aria-label="Switch to light mode"
              aria-pressed={theme === 'light'}
              title="Light mode"
              className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                theme === 'light'
                  ? 'bg-[var(--bg-tile-hover)] text-[#D97706]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Sun className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (theme !== 'dark') onToggleTheme();
              }}
              aria-label="Switch to dark mode"
              aria-pressed={theme === 'dark'}
              title="Dark mode"
              className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                theme === 'dark'
                  ? 'bg-[var(--bg-tile-hover)] text-[#8AB4F8]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Moon className="w-4 h-4" />
            </button>
          </div>

          {/* Grid / List Segmented Pill */}
          <div
            role="group"
            aria-label="Workspace layout view"
            className="h-9 rounded-full bg-[var(--bg-island)] border border-[var(--border-subtle)] p-0.5 flex items-center"
          >
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
              aria-pressed={viewMode === 'grid'}
              className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                viewMode === 'grid'
                  ? 'bg-[var(--bg-tile-hover)] text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="List view"
              aria-pressed={viewMode === 'list'}
              className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                viewMode === 'list'
                  ? 'bg-[var(--bg-tile-hover)] text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>

          {/* Settings Gear + Floating Popover */}
          <div className="relative">
            <button
              ref={settingsBtnRef}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setAppMenuOpen(false);
                setSettingsOpen((o) => !o);
              }}
              aria-label="Open CampusDocs settings"
              aria-expanded={settingsOpen}
              className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors ${
                settingsOpen
                  ? 'bg-[var(--bg-tile)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-tile)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Settings className="w-[18px] h-[18px]" />
            </button>

            <DashboardSettingsPopover
              isOpen={settingsOpen}
              onClose={() => setSettingsOpen(false)}
              quota={quota}
              theme={theme}
              onToggleTheme={onToggleTheme}
              onOpenDiagnosticsModal={onOpenSettingsModal}
              onNotify={onNotify}
              anchorRef={settingsBtnRef}
            />
          </div>

          {/* Gemini Free-Tier Status Pill */}
          <button
            type="button"
            onClick={onOpenSettingsModal}
            title="Google Gemini Free Tier — click to view RPM/RPD telemetry"
            className="hidden sm:inline-flex items-center bg-[var(--bg-island)] hover:bg-[var(--bg-tile)] border border-[var(--border-subtle)] text-[10.5px] font-semibold tracking-wider px-2.5 py-1 rounded-md text-[var(--text-primary)] transition-colors whitespace-nowrap"
          >
            <GeminiMark /> <span className="ml-1.5">Free tier</span>
          </button>

          {/* 9-Dot App Switcher Grid */}
          <div className="relative hidden sm:block">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSettingsOpen(false);
                setAppMenuOpen((o) => !o);
              }}
              aria-label="CampusDocs views switcher"
              aria-expanded={appMenuOpen}
              className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--bg-tile)] hover:text-[var(--text-primary)] transition-colors"
            >
              <svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true">
                <circle cx="3.5" cy="3.5" r="1.4" />
                <circle cx="9" cy="3.5" r="1.4" />
                <circle cx="14.5" cy="3.5" r="1.4" />
                <circle cx="3.5" cy="9" r="1.4" />
                <circle cx="9" cy="9" r="1.4" />
                <circle cx="14.5" cy="9" r="1.4" />
                <circle cx="3.5" cy="14.5" r="1.4" />
                <circle cx="9" cy="14.5" r="1.4" />
                <circle cx="14.5" cy="14.5" r="1.4" />
              </svg>
            </button>

            {appMenuOpen && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute right-0 top-[calc(100%+10px)] w-[228px] py-2 rounded-[16px] z-50 border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                style={{ boxShadow: 'var(--shadow-popover)' }}
              >
                <div className="px-4 py-1.5 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  CampusDocs Views
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAppMenuOpen(false);
                    onOpenWorkspace(workspaces.find(w => w.id === 'ws_cn_cs302')?.id ?? workspaces[0].id, 'notebook');
                  }}
                  className="w-full px-4 py-2.5 text-[13.5px] hover:bg-[var(--bg-tile)] flex items-center gap-3 text-left"
                >
                  <BookOpen className="w-4 h-4 text-[var(--accent-sky)]" />
                  <span>Notebook 3-Pane Studio</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAppMenuOpen(false);
                    onOpenWorkspace(workspaces.find(w => w.id === 'ws_cn_cs302')?.id ?? workspaces[0].id, 'workspace');
                  }}
                  className="w-full px-4 py-2.5 text-[13.5px] hover:bg-[var(--bg-tile)] flex items-center gap-3 text-left"
                >
                  <Columns2 className="w-4 h-4 text-[var(--accent-sky)]" />
                  <span>Split PDF + RAG Chat</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAppMenuOpen(false);
                    onOpenDocumentsView();
                  }}
                  className="w-full px-4 py-2.5 text-[13.5px] hover:bg-[var(--bg-tile)] flex items-center gap-3 text-left"
                >
                  <FileText className="w-4 h-4 text-[var(--accent-sky)]" />
                  <span>Documents Manager</span>
                </button>
              </div>
            )}
          </div>

          {/* User Avatar (32px circle with emerald ring #00C896) */}
          <button
            type="button"
            onClick={onLogout}
            title={`${user.full_name} (${user.email}) — Click to sign out`}
            aria-label={`${initials} · Account ${user.full_name}`}
            className="w-8 h-8 rounded-full bg-[var(--bg-island)] text-[var(--text-primary)] text-[11.5px] font-semibold flex items-center justify-center shrink-0 ring-2 ring-[#00C896] hover:opacity-90 transition-opacity"
          >
            {initials}
          </button>
        </div>
      </header>

      {/* Keep filters and search below the header when the wordmark needs room. */}
      <div className="min-[1720px]:hidden px-4 pt-2 pb-1 space-y-2.5">
        <div className="relative lg:hidden flex items-center">
          <Search
            className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search workspaces"
            aria-label="Search workspaces"
            className="w-full h-9 rounded-full bg-[var(--bg-island)] border border-[var(--border-subtle)] pl-9 pr-3.5 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'mine', label: 'My workspaces' },
              { id: 'featured', label: 'Featured' },
              { id: 'archives', label: 'Subject archives' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-[13px] transition-colors ${
                activeTab === tab.id
                  ? 'bg-[var(--bg-tile)] text-[var(--text-primary)] font-medium'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Content Container */}
      <main className="max-w-[1440px] mx-auto px-4 sm:px-8 pt-8 sm:pt-10 pb-14 space-y-10">
        {activeTab === 'all' && !normalizedQuery && (
          <HomeOverview
            onOpenCalendar={onOpenCalendar}
            name={user.full_name}
            spaces={spaces}
            activeSpaceId={activeSpaceId}
            workspaces={workspaces}
            onQuickCreate={onQuickCreate}
            onOpenWorkspace={onOpenWorkspace}
            onRename={page => onCustomizeWorkspace(page, true)}
            onUpdatePage={onUpdatePage}
            onDelete={setDeleting}
          />
        )}
        {/* SECTION 1: Featured workspaces */}
        {showFeaturedSection && featuredWorkspaces.length > 0 && (
          <section aria-labelledby="featured-workspaces-heading">
            <div className="flex items-center justify-between mb-4">
              <h1
                id="featured-workspaces-heading"
                className="text-[18px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]"
              >
                Featured workspaces
              </h1>

              <button
                type="button"
                onClick={() => setActiveTab(activeTab === 'featured' ? 'all' : 'featured')}
                className="text-[13.5px] font-normal text-[var(--text-muted)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 transition-colors"
              >
                <span>{activeTab === 'featured' ? 'Show all sections' : 'View all'}</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {featuredWorkspaces.map((ws) => {
                const mono = publisherMonogram(ws.publisher);
                const menuOpen = openCardMenuId === ws.id;
                return (
                  <article
                    key={ws.id}
                    className={`h-[188px] rounded-[20px] overflow-visible relative group shadow-sm ${
                      menuOpen ? 'z-30' : 'z-0'
                    }`}
                  >
                    {/* Accessible Full-Card Stretched Trigger */}
                    <button
                      type="button"
                      onClick={() => onOpenWorkspace(resolveTargetWorkspaceId(ws), 'notebook')}
                      aria-label={`Open ${ws.name}`}
                      className="absolute inset-0 z-10 rounded-[20px] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                    />

                    {/* Clipped Editorial Cover Background */}
                    <div className="absolute inset-0 rounded-[20px] overflow-hidden pointer-events-none">
                      {ws.cover_image_url ? (
                        <img
                          src={ws.cover_image_url}
                          alt=""
                          aria-hidden="true"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <FeaturedEditorialCover variant={ws.cover_variant} />
                      )}

                      {/* Smooth Top + Bottom Editorial Gradient Scrim */}
                      <div
                        className="absolute inset-0 pointer-events-none"
                        style={{
                          background:
                            'linear-gradient(180deg, rgba(14,14,16,0.44) 0%, rgba(14,14,16,0.16) 30%, rgba(14,14,16,0.74) 62%, rgba(14,14,16,0.95) 100%)',
                        }}
                      />
                    </div>

                    {/* Card Overlay Content */}
                    <div className="relative z-10 h-full p-4 flex flex-col justify-between pointer-events-none">
                      {/* Top Row: Floating White Source Badge + Publisher + 3-Dot */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-col gap-2 min-w-0">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-7 h-7 rounded-lg bg-white/92 text-[#111111] flex items-center justify-center shrink-0 shadow-sm">
                              <BookOpen className="w-3.5 h-3.5" />
                            </span>
                            <span
                              className="w-6 h-6 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 shadow-sm"
                              style={{ backgroundColor: mono.bg, color: mono.fg }}
                            >
                              {mono.label}
                            </span>
                            <span className="text-[12.5px] font-medium text-white/95 truncate drop-shadow-sm">
                              {ws.publisher ?? 'CampusDocs Academic'}
                            </span>
                          </div>
                        </div>

                        <div className="relative z-20 pointer-events-auto">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenCardMenuId(menuOpen ? null : ws.id);
                            }}
                            aria-label={`Workspace options for ${ws.name}`}
                            aria-expanded={menuOpen}
                            className="w-7 h-7 rounded-full flex items-center justify-center text-white/85 hover:text-white hover:bg-black/40 transition-colors shrink-0"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>

                          {menuOpen && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              role="menu"
                              className="absolute right-0 top-8 w-[215px] py-1.5 rounded-[14px] z-50 border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                              style={{ boxShadow: 'var(--shadow-popover)' }}
                            >
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenCardMenuId(null);
                                  onCustomizeWorkspace(ws, false);
                                }}
                                className="w-full px-3.5 py-2 text-[13px] hover:bg-[var(--bg-tile)] flex items-center gap-2.5 text-left"
                              >
                                <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                                <span>Customize workspace</span>
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenCardMenuId(null);
                                  onCustomizeWorkspace(ws, true);
                                }}
                                className="w-full px-3.5 py-2 text-[13px] hover:bg-[var(--bg-tile)] flex items-center gap-2.5 text-left"
                              >
                                <Pencil className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                                <span>Rename title</span>
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenCardMenuId(null);
                                  onOpenWorkspace(resolveTargetWorkspaceId(ws), 'workspace');
                                }}
                                className="w-full px-3.5 py-2 text-[13px] hover:bg-[var(--bg-tile)] flex items-center gap-2.5 text-left"
                              >
                                <Columns2 className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                                <span>Open Split PDF View</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Bottom Row: Editorial Title + Metadata + Globe */}
                      <div>
                        <h2 className="text-[17px] font-medium tracking-[-0.01em] text-white leading-snug line-clamp-2">
                          {ws.name}
                        </h2>
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <p className="text-[12px] font-normal text-[#C4C7C5] tabular-nums">
                            {formatShortDate(ws.updated_at)} · {ws.doc_count}{' '}
                            {ws.doc_count === 1 ? 'source' : 'sources'}
                          </p>
                          <Globe className="w-4 h-4 text-[#E3E3E3]/85 shrink-0" aria-hidden="true" />
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* SECTION 2: Recent workspaces */}
        {showRecentSection && (
          <section aria-labelledby="recent-workspaces-heading">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2.5">
                <h2
                  id="recent-workspaces-heading"
                  className="text-[18px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]"
                >
                  {activeTab === 'archives' ? 'Subject archives' : 'Recent workspaces'}
                </h2>

                <button
                  type="button"
                  onClick={cycleSort}
                  aria-label="Sort workspaces"
                  title={`Sort: ${sortMode}`}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-tile)] transition-colors"
                >
                  <ListFilter className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={onCreateWorkspaceClick}
                className="bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white text-[13.5px] font-medium px-4 py-2.5 rounded-lg inline-flex items-center gap-2 shadow-sm transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4 stroke-[2.25]" />
                <span>New workspace</span>
              </button>
            </div>

            {recentWorkspaces.length === 0 ? (
              <div className="rounded-[20px] bg-[var(--bg-island)] border border-[var(--border-subtle)] py-12 px-6 text-center">
                <p className="text-[15px] font-medium text-[var(--text-primary)]">
                  No matching subject workspaces found
                </p>
                <p className="text-[13px] text-[var(--text-muted)] mt-1">
                  Try clearing your search filter or create a new workspace for your syllabus PDFs.
                </p>
              </div>
            ) : viewMode === 'grid' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
                {recentWorkspaces.map((ws) => {
                  const menuOpen = openCardMenuId === ws.id;
                  const hasCover = Boolean(ws.cover_image_url);
                  return (
                    <article
                      key={ws.id}
                      className={`h-[164px] rounded-[14px] bg-[var(--bg-island)] hover:bg-[var(--bg-island-hover)] border border-[var(--border-hairline)] transition-colors p-5 flex flex-col justify-between relative group ${
                        menuOpen ? 'z-30' : 'z-0'
                      }`}
                    >
                      {/* Accessible Full-Card Stretched Trigger */}
                      <button
                        type="button"
                        onClick={() => onOpenWorkspace(resolveTargetWorkspaceId(ws), 'notebook')}
                        aria-label={`Open ${ws.name}`}
                        className="absolute inset-0 z-10 rounded-[20px] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                      />

                      {/* Optional Custom Cover Background with Scrim */}
                      {hasCover && (
                        <div className="absolute inset-0 rounded-[20px] overflow-hidden pointer-events-none">
                          <img
                            src={ws.cover_image_url!}
                            alt=""
                            aria-hidden="true"
                            className="w-full h-full object-cover opacity-70 group-hover:opacity-80 transition-opacity"
                          />
                          <div
                            className="absolute inset-0"
                            style={{
                              background:
                                'linear-gradient(180deg, rgba(14,14,16,0.35) 0%, rgba(14,14,16,0.72) 55%, rgba(14,14,16,0.94) 100%)',
                            }}
                          />
                        </div>
                      )}

                      {/* Top Row: Tactile 32px Icon + 3-dot Menu */}
                      <div className="relative z-20 flex items-start justify-between gap-2 pointer-events-none">
                        <WorkspaceTactileIcon icon={ws.icon} size={32} />

                        <div className="relative z-30 pointer-events-auto">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenCardMenuId(menuOpen ? null : ws.id);
                            }}
                            aria-label={`Workspace options for ${ws.name}`}
                            aria-expanded={menuOpen}
                            className={`w-7 h-7 -mr-1.5 -mt-1 rounded-full flex items-center justify-center transition-colors ${
                              hasCover
                                ? 'text-white/85 hover:text-white hover:bg-black/35'
                                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-tile)]'
                            }`}
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>

                          {menuOpen && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              role="menu"
                              className="absolute right-0 top-8 w-[220px] py-1.5 rounded-[14px] z-50 border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                              style={{ boxShadow: 'var(--shadow-popover)' }}
                            >
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenCardMenuId(null);
                                  onCustomizeWorkspace(ws, false);
                                }}
                                className="w-full px-3.5 py-2 text-[13px] hover:bg-[var(--bg-tile)] flex items-center gap-2.5 text-left"
                              >
                                <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                                <span>Customize workspace</span>
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenCardMenuId(null);
                                  onCustomizeWorkspace(ws, true);
                                }}
                                className="w-full px-3.5 py-2 text-[13px] hover:bg-[var(--bg-tile)] flex items-center gap-2.5 text-left"
                              >
                                <Pencil className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                                <span>Rename title</span>
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenCardMenuId(null);
                                  onOpenWorkspace(resolveTargetWorkspaceId(ws), 'workspace');
                                }}
                                className="w-full px-3.5 py-2 text-[13px] hover:bg-[var(--bg-tile)] flex items-center gap-2.5 text-left"
                              >
                                <Columns2 className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                                <span>Open Split PDF View</span>
                              </button>
                              <div className="border-t border-[var(--border-subtle)] my-1" />
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenCardMenuId(null);
                                  setDeleting(ws);
                                }}
                                className="w-full px-3.5 py-2 text-[13px] text-[var(--status-error)] hover:bg-[var(--bg-tile)] flex items-center gap-2.5 text-left"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Delete workspace &amp; vectors</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Bottom Block: Title + Metadata */}
                      <div className="relative z-10 pointer-events-none">
                        <h3
                          className={`text-[16px] font-medium tracking-[-0.01em] leading-snug line-clamp-2 ${
                            hasCover ? 'text-white' : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {ws.name}
                        </h3>
                        <p
                          className={`text-[12.5px] font-normal mt-1.5 tabular-nums ${
                            hasCover ? 'text-[#C4C7C5]' : 'text-[var(--text-muted)]'
                          }`}
                        >
                          {formatShortDate(ws.updated_at)} · {ws.doc_count}{' '}
                          {ws.doc_count === 1 ? 'source' : 'sources'}
                        </p>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              /* Clean List View Mode */
              <div className="space-y-2">
                {recentWorkspaces.map((ws) => (
                  <div
                    key={ws.id}
                    className="relative rounded-[16px] bg-[var(--bg-island)] hover:bg-[var(--bg-island-hover)] border border-[var(--border-hairline)] px-4 py-3 flex items-center justify-between gap-4 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenWorkspace(resolveTargetWorkspaceId(ws), 'notebook')}
                      aria-label={`Open ${ws.name}`}
                      className="absolute inset-0 z-10 rounded-[16px] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                    />

                    <div className="relative z-10 flex items-center gap-3.5 min-w-0 pointer-events-none">
                      <WorkspaceTactileIcon icon={ws.icon} size={28} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-[15px] font-medium text-[var(--text-primary)] truncate">
                            {ws.name}
                          </span>
                          <span className="font-mono-code text-[11px] px-1.5 py-0.5 rounded bg-[var(--bg-tile)] text-[var(--text-muted)] shrink-0">
                            {ws.subject_code}
                          </span>
                        </div>
                        <p className="text-[12px] text-[var(--text-muted)] truncate mt-0.5">
                          {ws.description}
                        </p>
                      </div>
                    </div>

                    <div className="relative z-20 flex items-center gap-5 shrink-0">
                      <span className="hidden sm:inline text-[12.5px] text-[var(--text-muted)] tabular-nums pointer-events-none">
                        {ws.doc_count} {ws.doc_count === 1 ? 'source' : 'sources'}
                      </span>
                      <span className="hidden md:inline text-[12.5px] text-[var(--text-muted)] tabular-nums w-24 text-right pointer-events-none">
                        {formatShortDate(ws.updated_at)}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onCustomizeWorkspace(ws, false);
                        }}
                        aria-label={`Customize ${ws.name}`}
                        className="p-1.5 rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-tile)]"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleting(ws);
                        }}
                        aria-label={`Delete ${ws.name}`}
                        className="p-1.5 rounded-full text-[var(--text-muted)] hover:text-[var(--status-error)] hover:bg-[var(--bg-tile)]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>
      {deleting && (
        <ConfirmPageDelete page={deleting} onClose={() => setDeleting(null)} onDelete={onDeleteWorkspace} />
      )}
    </div>
  );
}
