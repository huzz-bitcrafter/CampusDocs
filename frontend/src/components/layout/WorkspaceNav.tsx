import { useEffect, useMemo, useState, type MouseEvent } from 'react';
import {
  Bell, BookOpenText, Hash, Share2, CalendarDays, CircleHelp, Columns2, FileText, Film, FolderOpen, Home, LayoutPanelLeft, LogOut,
  Menu, Moon, PanelLeftClose, PanelLeftOpen, Search, Settings, Sun, Upload, X, type LucideIcon,
} from 'lucide-react';
import type { ThemeMode } from '../../hooks/useTheme';
import type { Space, User, Workspace } from '../../types/api';
import type { View } from '../../utils/pageLocation';
import { BrandLogo } from '../common/BrandLogo';
import { NavigationDialog } from './NavigationDialog';
import { WorkspaceActions, type ActionTarget, type WorkspaceActionsProps } from './WorkspaceActions';
import { WorkspacePageTree } from './WorkspacePageTree';
import { workspaceTree } from './workspaceTree';

interface WorkspaceNavProps extends WorkspaceActionsProps {
  activeView: View;
  onChangeView: (view: View) => void;
  activeSourceCount: number;
  studioOpen: boolean;
  onToggleStudio: () => void;
  onOpenUpload: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  user: User;
  onLogout: () => void;
  onSearch: () => void;
  onChannels?: () => void;
  onStudy?: () => void;
  onShare?: () => void;
  onNotifications: () => void;
  onCalendar: () => void;
  workspaces: Workspace[];
  activeWorkspace: Workspace;
  spaces: Space[];
  onOpenWorkspace: (id: string) => void;
}

const drawerQuery = '(max-width: 767px)';
const iconButton = 'shrink-0 flex items-center justify-center size-9 rounded-lg hover:bg-[var(--bg-rail-hover)] hover:text-[var(--text-primary)]';

export function WorkspaceNav(props: WorkspaceNavProps) {
  // A new account gets its own saved rail preference and closed menus.
  return <Sidebar key={props.user.id} {...props} />;
}

function Sidebar(props: WorkspaceNavProps) {
  const { user, activeWorkspace, workspaces, spaces, activeSourceCount, activeView, onChangeView, theme } = props;
  const tree = useMemo(() => workspaceTree(spaces, workspaces), [spaces, workspaces]);
  const storageKey = `campusdocs.sidebar.collapsed:${user.id}`;
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem(storageKey) === 'true';
    } catch {
      return false;
    }
  });
  const [mobile, setMobile] = useState(() => typeof window !== 'undefined' && window.matchMedia(drawerQuery).matches);
  const [drawer, setDrawer] = useState(false);
  const [target, setTarget] = useState<ActionTarget>();
  useEffect(() => {
    const media = window.matchMedia(drawerQuery);
    const change = () => {
      setMobile(media.matches);
      setDrawer(false);
    };
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, []);
  const compact = !mobile && collapsed;
  const navigate = (action: () => void) => {
    setTarget(undefined);
    setDrawer(false);
    action();
  };
  const toggle = () => {
    if (mobile) return setDrawer(false);
    setCollapsed(!collapsed);
    try {
      window.localStorage.setItem(storageKey, String(!collapsed));
    } catch {
      // Use the current preference in memory if storage is unavailable.
    }
  };
  const open = (id: string) => navigate(() => props.onOpenWorkspace(id));
  const home = () => onChangeView('home');
  const toggleLabel = mobile ? 'Close navigation' : compact ? 'Expand sidebar' : 'Collapse sidebar';
  const ToggleIcon = mobile ? X : compact ? PanelLeftOpen : PanelLeftClose;

  function link(Icon: LucideIcon, text: string, action: () => void, view?: View, label = text) {
    const current = !!view && activeView === view;
    const video = Icon === Film;
    const active = current || (video && props.studioOpen);
    return (
      <button type="button" onClick={() => navigate(action)}
        aria-label={label} title={label} aria-current={current ? 'page' : undefined}
        aria-pressed={video ? props.studioOpen : undefined}
        className={`relative flex items-center rounded-lg gap-2.5 w-full ${compact ? 'justify-center h-10' : 'px-2 h-9'}
          ${active ? 'bg-[var(--bg-rail-active)] text-[var(--bg-rail-text-active)] font-semibold' : 'hover:bg-[var(--bg-rail-hover)] hover:text-[var(--text-primary)]'}`}>
        <Icon size={17} aria-hidden="true" />
        {!compact && text}
        {view === 'notebook' && (
          <span aria-hidden="true"
            className={`${compact ? 'absolute top-0 right-0' : 'ml-auto'} text-[10px] min-w-4 rounded-full bg-[var(--accent-primary)] text-white font-semibold px-1`}>
            {activeSourceCount}
          </span>
        )}
      </button>
    );
  }
  function utility(Icon: LucideIcon, label: string, action: (event: MouseEvent<HTMLButtonElement>) => void) {
    return (
      <button type="button" onClick={action} className={iconButton} aria-label={label} title={label}>
        <Icon size={17} aria-hidden="true" />
      </button>
    );
  }

  const sidebar = (
    <nav aria-label="Primary navigation"
      className={`flex flex-col shrink-0 text-[13px] font-medium h-full border-r border-[var(--bg-rail-border)] bg-[var(--bg-rail)]
        text-[var(--bg-rail-text)] ${mobile ? 'w-full' : compact ? 'w-14' : 'w-[248px]'}`}>
      <div className={`flex items-center gap-1 px-2 py-2 ${compact ? 'flex-col' : 'justify-between'}`}>
        <button type="button" aria-label="CampusDocs Dashboard Home" title="All Workspaces Dashboard"
          className="flex items-center gap-2 p-1 font-bold text-base text-[var(--text-primary)] rounded-lg"
          onClick={() => navigate(home)}>
          <BrandLogo size={29} />
          {!compact && 'CampusDocs'}
        </button>
        <button type="button" className={iconButton} title={toggleLabel} aria-label={toggleLabel}
          aria-expanded={!compact} onClick={toggle}>
          <ToggleIcon size={18} aria-hidden="true" />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-2 pt-1 pb-2">
        {!compact && (
          <select aria-label="Switch workspace" value={activeWorkspace.id}
            className="w-full mb-2 py-2 px-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
            onChange={(event) => {
              const id = event.target.value;
              if (id) open(id);
              else navigate(() => props.onCreatePage(null, null));
            }}>
            {[...tree.groups, null].map((space) => {
              const choices = tree.options(space?.id ?? null);
              return choices.length ? (
                <optgroup label={space?.name ?? 'Private'} key={space?.id ?? 'private'}>
                  {choices.map(({ page, depth }) => <option key={page.id} value={page.id}>{'— '.repeat(depth)}{page.name}</option>)}
                </optgroup>
              ) : null;
            })}
            <option value="">+ Create workspace</option>
          </select>
        )}
        {link(Home, 'Home', home, 'home', 'Workspaces Home')}
        {link(Search, 'Search', props.onSearch)}
        {link(Bell, 'Notifications', props.onNotifications)}
        {link(CalendarDays, 'Calendar', props.onCalendar, 'calendar')}
        {props.onChannels && link(Hash, 'Channels', props.onChannels, 'channels')}
        {props.onStudy && link(BookOpenText, 'Study library', props.onStudy, 'study')}
        {props.onShare && link(Share2, 'Share page', props.onShare)}
        {link(FolderOpen, 'Files', () => onChangeView('files'), 'files')}

        {!compact && <WorkspacePageTree tree={tree}
          selectedId={activeView === 'notebook' || activeView === 'workspace' ? activeWorkspace.id : undefined}
          onOpenWorkspace={open} onShowActions={setTarget} onMovePage={props.onMovePage}
          onCreatePage={(spaceId, parentId) => navigate(() => props.onCreatePage(spaceId, parentId))} />}

        <div className="mt-2 pt-2 border-t border-[var(--bg-rail-border)]">
          {!compact && <h2 className="px-2 py-1.5 font-semibold">Study tools</h2>}
          {link(LayoutPanelLeft, 'Notebook', () => onChangeView('notebook'), 'notebook',
            `Notebook 3-Pane Studio (${activeSourceCount} active ${activeSourceCount === 1 ? 'source' : 'sources'})`)}
          {link(Columns2, 'Split PDF', () => onChangeView('workspace'), 'workspace', 'Split PDF Workspace')}
          {link(FileText, 'Documents Manager', () => onChangeView('documents'), 'documents')}
          {link(Upload, 'Upload files', props.onOpenUpload)}
          {link(Film, 'Explainer Video Studio', props.onToggleStudio)}
        </div>
      </div>

      <div className={`flex shrink-0 items-center border-t border-[var(--bg-rail-border)] p-2 ${compact ? 'flex-col' : 'justify-between'}`}>
        <span title={`${user.full_name} (${user.email})`}
          className="grid place-items-center rounded-full bg-[var(--accent-primary)] size-7 text-[11px] text-white font-bold">
          {user.full_name.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()}
        </span>
        {utility(theme === 'light' ? Moon : Sun, `Switch to ${theme === 'light' ? 'dark' : 'light'} theme`, props.onToggleTheme)}
        {utility(CircleHelp, 'Help and Diagnostics', (event) => setTarget({ kind: 'help', anchor: event.currentTarget.getBoundingClientRect() }))}
        {utility(Settings, 'Settings', () => navigate(props.onOpenSettings))}
        {utility(LogOut, 'Sign out', () => navigate(props.onLogout))}
      </div>
    </nav>
  );

  return (
    <>
      {mobile ? (
        <div className="flex flex-col items-center shrink-0 w-11 gap-2 py-2 bg-[var(--bg-rail)] border-r border-[var(--bg-rail-border)]">
          <button type="button" className={iconButton} aria-label="Open navigation" aria-haspopup="dialog"
            aria-expanded={drawer} onClick={() => setDrawer(true)}>
            <Menu size={20} aria-hidden="true" />
          </button>
          <button type="button" className={iconButton} aria-label="CampusDocs Dashboard Home" onClick={home}>
            <BrandLogo size={28} />
          </button>
          {drawer && (
            <NavigationDialog title="Workspace navigation" drawer onDismiss={() => setDrawer(false)}>
              {sidebar}
            </NavigationDialog>
          )}
        </div>
      ) : sidebar}
      {target && <WorkspaceActions target={target} tree={tree} actions={props}
        onDismiss={() => setTarget(undefined)} onNavigate={navigate} />}
    </>
  );
}
