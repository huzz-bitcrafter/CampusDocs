import {
  Columns2,
  FileText,
  Film,
  HelpCircle,
  Home,
  LayoutPanelLeft,
  LogOut,
  Moon,
  Settings,
  Sun,
  Upload,
} from 'lucide-react';
import { BrandLogo } from '../common/BrandLogo';
import type { ThemeMode } from '../../hooks/useTheme';
import type { User } from '../../types/api';

interface DarkIconRailProps {
  activeView: 'home' | 'notebook' | 'workspace' | 'documents';
  onChangeView: (view: 'home' | 'notebook' | 'workspace' | 'documents') => void;
  activeSourceCount: number;
  studioOpen: boolean;
  onToggleStudio: () => void;
  onOpenUpload: () => void;
  onOpenSettings: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  user: User;
  onLogout: () => void;
}

export function DarkIconRail({
  activeView,
  onChangeView,
  activeSourceCount,
  studioOpen,
  onToggleStudio,
  onOpenUpload,
  onOpenSettings,
  theme,
  onToggleTheme,
  user,
  onLogout,
}: DarkIconRailProps) {
  const initials = user.full_name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const navBtnClass = (isActive: boolean) =>
    `relative w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
      isActive
        ? 'bg-[var(--bg-rail-active)] text-[var(--bg-rail-text-active)]'
        : 'text-[var(--bg-rail-text)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-rail-hover)]'
    }`;

  return (
    <nav
      aria-label="Primary navigation"
      className="w-[56px] shrink-0 flex flex-col items-center justify-between py-3 select-none border-r z-20 transition-colors"
      style={{
        backgroundColor: 'var(--bg-rail)',
        borderColor: 'var(--bg-rail-border)',
      }}
    >
      {/* Top group */}
      <div className="flex flex-col items-center gap-2.5">
        <button
          type="button"
          onClick={() => onChangeView('home')}
          aria-label="CampusDocs Dashboard Home"
          title="All Workspaces Dashboard"
          className="rounded-xl hover:opacity-90 transition-opacity"
        >
          <BrandLogo size={34} />
        </button>

        <div
          className="w-6 h-px my-0.5"
          style={{ backgroundColor: 'var(--border-subtle)' }}
        />

        <button
          type="button"
          onClick={() => onChangeView('home')}
          aria-label="Workspaces Home"
          aria-current={activeView === 'home' ? 'page' : undefined}
          title="All Workspaces Dashboard"
          className={navBtnClass(activeView === 'home')}
        >
          <Home className="w-[18px] h-[18px]" />
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => onChangeView('notebook')}
            aria-label={`Notebook 3-Pane Studio (${activeSourceCount} active ${activeSourceCount === 1 ? 'source' : 'sources'})`}
            aria-current={activeView === 'notebook' ? 'page' : undefined}
            title="Workspace Studio (Sources · Chat · Studio)"
            className={navBtnClass(activeView === 'notebook')}
          >
            <LayoutPanelLeft className="w-[18px] h-[18px]" />
          </button>
          <span
            aria-hidden="true"
            className="pointer-events-none font-mono-code absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--accent-primary)] text-white text-[10px] font-bold flex items-center justify-center shadow-sm"
            title={`${activeSourceCount} active ${activeSourceCount === 1 ? 'source' : 'sources'}`}
          >
            {activeSourceCount}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onChangeView('workspace')}
          aria-label="Split PDF Workspace"
          aria-current={activeView === 'workspace' ? 'page' : undefined}
          title="Split PDF & Chat Workspace"
          className={navBtnClass(activeView === 'workspace')}
        >
          <Columns2 className="w-[18px] h-[18px]" />
        </button>

        <button
          type="button"
          onClick={() => onChangeView('documents')}
          aria-label="Documents Manager"
          aria-current={activeView === 'documents' ? 'page' : undefined}
          title="Documents Manager"
          className={navBtnClass(activeView === 'documents')}
        >
          <FileText className="w-[18px] h-[18px]" />
        </button>

        <button
          type="button"
          onClick={onOpenUpload}
          aria-label="Upload PDFs"
          title="Upload PDFs"
          className={navBtnClass(false)}
        >
          <Upload className="w-[18px] h-[18px]" />
        </button>

        <button
          type="button"
          onClick={onToggleStudio}
          aria-label="Explainer Video Studio"
          aria-pressed={studioOpen}
          title="Explainer Video Studio"
          className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
            studioOpen
              ? 'bg-[var(--accent-primary)] text-white'
              : 'text-[var(--bg-rail-text)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-rail-hover)]'
          }`}
        >
          <Film className="w-[18px] h-[18px]" />
        </button>
      </div>

      {/* Bottom group */}
      <div className="flex flex-col items-center gap-2">
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
          title={theme === 'light' ? 'Switch to Dark Theme' : 'Switch to Light Theme'}
          className="w-9 h-9 rounded-xl flex items-center justify-center text-[var(--bg-rail-text)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-rail-hover)] transition-colors"
        >
          {theme === 'light' ? (
            <Moon className="w-[17px] h-[17px]" />
          ) : (
            <Sun className="w-[17px] h-[17px] text-[#FDD663]" />
          )}
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Help and Diagnostics"
          title="Diagnostics & Quota"
          className="w-9 h-9 rounded-xl flex items-center justify-center text-[var(--bg-rail-text)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-rail-hover)] transition-colors"
        >
          <HelpCircle className="w-[17px] h-[17px]" />
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Settings"
          title="Settings"
          className="w-9 h-9 rounded-xl flex items-center justify-center text-[var(--bg-rail-text)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-rail-hover)] transition-colors"
        >
          <Settings className="w-[17px] h-[17px]" />
        </button>

        <div
          title={`${user.full_name} (${user.email})`}
          className="w-8 h-8 rounded-full bg-[var(--accent-primary)] text-white text-[11px] font-bold flex items-center justify-center ring-2 ring-[#00C896]"
        >
          {initials}
        </div>

        <button
          type="button"
          onClick={onLogout}
          aria-label="Sign out"
          title="Sign out"
          className="w-9 h-9 rounded-xl flex items-center justify-center text-[var(--bg-rail-text)] hover:text-[var(--status-error)] hover:bg-[var(--bg-rail-hover)] transition-colors"
        >
          <LogOut className="w-[17px] h-[17px]" />
        </button>
      </div>
    </nav>
  );
}
