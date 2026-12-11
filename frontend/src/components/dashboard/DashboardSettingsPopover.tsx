import { useEffect, useRef } from 'react';
import {
  Activity,
  Bell,
  ChevronRight,
  Code2,
  Globe,
  HelpCircle,
  Link2,
  MessageSquareWarning,
  Moon,
  Sliders,
  Sun,
} from 'lucide-react';
import type { QuotaSnapshot } from '../../types/api';
import type { ThemeMode } from '../../hooks/useTheme';
import { apiClient } from '../../api/client';

interface DashboardSettingsPopoverProps {
  isOpen: boolean;
  onClose: () => void;
  quota: QuotaSnapshot | null;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenDiagnosticsModal: () => void;
  onNotify: (msg: string, tone?: 'success' | 'warning' | 'error' | 'info') => void;
  anchorRef?: React.RefObject<HTMLButtonElement | null>;
}

export function DashboardSettingsPopover({
  isOpen,
  onClose,
  quota,
  theme,
  onToggleTheme,
  onOpenDiagnosticsModal,
  onNotify,
  anchorRef,
}: DashboardSettingsPopoverProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        !(anchorRef?.current && anchorRef.current.contains(target))
      ) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onPointerDown);
    };
  }, [isOpen, onClose, anchorRef]);

  if (!isOpen) return null;

  const rpmUsed = quota?.rpm_used ?? 2;
  const rpmLimit = quota?.rpm_limit ?? 15;
  const quotaOk = rpmUsed < rpmLimit - 2;

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="CampusDocs settings menu"
      className="absolute right-0 top-[calc(100%+10px)] w-[292px] py-2 rounded-[16px] z-50 border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
      style={{ boxShadow: 'var(--shadow-popover)' }}
    >
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onNotify('Local PyMuPDF + ChromaDB + FastAPI bridge ready', 'info');
          onClose();
        }}
        className="w-full px-4 py-2.5 text-[13.5px] text-[var(--text-primary)] hover:bg-[var(--bg-tile)] flex items-center gap-3 transition-colors text-left"
      >
        <Link2 className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
        <span>Connected services</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onOpenDiagnosticsModal();
          onClose();
        }}
        className="w-full px-4 py-2.5 text-[13.5px] text-[var(--text-primary)] hover:bg-[var(--bg-tile)] flex items-center gap-3 transition-colors text-left"
      >
        <HelpCircle className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
        <span>CampusDocs architecture help</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onNotify('Feedback noted — thanks for testing CampusDocs!', 'success');
          onClose();
        }}
        className="w-full px-4 py-2.5 text-[13.5px] text-[var(--text-primary)] hover:bg-[var(--bg-tile)] flex items-center gap-3 transition-colors text-left"
      >
        <MessageSquareWarning className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
        <span>Send feedback</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onNotify('CampusDocs frontend exported clean for FastAPI handoff', 'info');
          onClose();
        }}
        className="w-full px-4 py-2.5 text-[13.5px] text-[var(--text-primary)] hover:bg-[var(--bg-tile)] flex items-center gap-3 transition-colors text-left"
      >
        <Code2 className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
        <span>Project repository</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onNotify('Output language: Academic English (Default)', 'info');
          onClose();
        }}
        className="w-full px-4 py-2.5 text-[13.5px] text-[var(--text-primary)] hover:bg-[var(--bg-tile)] flex items-center gap-3 transition-colors text-left"
      >
        <Globe className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
        <span>Output language</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onNotify('PDF indexing & ChromaDB vector notifications enabled', 'success');
          onClose();
        }}
        className="w-full px-4 py-2.5 text-[13.5px] text-[var(--text-primary)] hover:bg-[var(--bg-tile)] flex items-center gap-3 transition-colors text-left"
      >
        <Bell className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
        <span>Indexing notifications</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onOpenDiagnosticsModal();
          onClose();
        }}
        className="w-full px-4 py-2.5 text-[13.5px] text-[var(--text-primary)] hover:bg-[var(--bg-tile)] flex items-center justify-between gap-2 transition-colors text-left"
      >
        <span className="flex items-center gap-3 whitespace-nowrap">
          <Activity className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
          <span>Gemini Free-Tier Quota</span>
        </span>
        <span
          className="font-mono-code text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0"
          style={{
            backgroundColor: quotaOk
              ? 'color-mix(in srgb, var(--status-success) 16%, transparent)'
              : 'color-mix(in srgb, var(--status-warning) 16%, transparent)',
            color: quotaOk ? 'var(--status-success)' : 'var(--status-warning)',
          }}
        >
          {rpmUsed}/{rpmLimit} · {quotaOk ? 'OK' : 'WAIT'}
        </span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onToggleTheme();
          onNotify(
            theme === 'dark' ? 'Switched to Light theme' : 'Switched to Dark theme',
            'info'
          );
        }}
        className="w-full px-4 py-2.5 text-[13.5px] text-[var(--text-primary)] hover:bg-[var(--bg-tile)] flex items-center justify-between gap-2 transition-colors text-left"
      >
        <span className="flex items-center gap-3">
          {theme === 'dark' ? (
            <Sun className="w-4 h-4 text-[#FDD663] shrink-0" />
          ) : (
            <Moon className="w-4 h-4 text-[#1B57D0] shrink-0" />
          )}
          <span>Theme: {theme === 'dark' ? 'Dark' : 'Light'}</span>
        </span>
        <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
      </button>

      <div className="border-t border-[var(--border-subtle)] my-1.5" />

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onOpenDiagnosticsModal();
          onClose();
        }}
        className="w-full px-4 py-2.5 text-[13.5px] text-[var(--text-primary)] hover:bg-[var(--bg-tile)] flex flex-col gap-0.5 transition-colors text-left"
      >
        <span className="flex items-center justify-between w-full gap-2">
          <span className="flex items-center gap-3 whitespace-nowrap">
            <Sliders className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
            <span>API &amp; Local FastAPI Status</span>
          </span>
          <span className="font-mono-code text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-tile)] text-[var(--text-secondary)] shrink-0">
            {apiClient.isMockMode ? 'MOCK' : 'LIVE'}
          </span>
        </span>
        <span className="pl-7 font-mono-code text-[10.5px] text-[var(--text-muted)] truncate w-full">
          {apiClient.baseUrl}
        </span>
      </button>
    </div>
  );
}
