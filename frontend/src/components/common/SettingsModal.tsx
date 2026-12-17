import { useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Cpu,
  Mic,
  Moon,
  Server,
  ShieldAlert,
  Sun,
  Volume2,
  X,
} from 'lucide-react';
import { apiClient } from '../../api/client';
import type { HealthStatus, QuotaSnapshot } from '../../types/api';
import type { ThemeMode } from '../../hooks/useTheme';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  theme: ThemeMode;
  onSetTheme: (theme: ThemeMode) => void;
  isSttSupported: boolean;
  isTtsSupported: boolean;
  autoSpeakVoice: boolean;
  onToggleAutoSpeak: (enabled: boolean) => void;
  simulate429: boolean;
  onToggleSimulate429: (enabled: boolean) => void;
}

export function SettingsModal({
  isOpen,
  onClose,
  theme,
  onSetTheme,
  isSttSupported,
  isTtsSupported,
  autoSpeakVoice,
  onToggleAutoSpeak,
  simulate429,
  onToggleSimulate429,
}: SettingsModalProps) {
  const [quota, setQuota] = useState<QuotaSnapshot | null>(null);
  const [health, setHealth] = useState<HealthStatus | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    Promise.all([apiClient.getQuota(), apiClient.getHealth()])
      .then(([q, h]) => {
        if (!active) return;
        setQuota(q);
        setHealth(h);
      })
      .catch(() => {
        // Ignore diagnostics failure
      });
    return () => {
      active = false;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const rpmPct = quota ? Math.min(100, Math.round((quota.rpm_used / quota.rpm_limit) * 100)) : 0;
  const rpdPct = quota ? Math.min(100, Math.round((quota.rpd_used / quota.rpd_limit) * 100)) : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-[540px] max-h-[88vh] flex flex-col rounded-[24px] border border-[var(--border-subtle)] bg-[var(--bg-island)] text-[var(--text-primary)] overflow-hidden"
        style={{ boxShadow: 'var(--shadow-popover)' }}
      >
        {/* Fixed Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-hairline)] shrink-0">
          <div>
            <h2
              id="settings-modal-title"
              className="text-[17px] font-medium tracking-[-0.015em] text-[var(--text-primary)]"
            >
              Settings &amp; Diagnostics
            </h2>
            <p className="text-[12.5px] text-[var(--text-muted)] mt-0.5">
              Appearance theme, Gemini Free-Tier quota telemetry, and speech API checks
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings modal"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-tile)] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body (never clips behind footer) */}
        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-4">
          {/* Theme Switcher */}
          <div>
            <span className="block text-[13px] font-medium text-[var(--text-primary)] mb-2.5">
              Appearance Theme
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onSetTheme('light')}
                aria-pressed={theme === 'light'}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-[13px] font-medium transition-colors ${
                  theme === 'light'
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-sky)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-tile)] text-[var(--text-secondary)] hover:bg-[var(--bg-tile-hover)]'
                }`}
              >
                <Sun className="w-4 h-4" />
                <span>Light Theme</span>
              </button>
              <button
                type="button"
                onClick={() => onSetTheme('dark')}
                aria-pressed={theme === 'dark'}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-[13px] font-medium transition-colors ${
                  theme === 'dark'
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-sky)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-tile)] text-[var(--text-secondary)] hover:bg-[var(--bg-tile-hover)]'
                }`}
              >
                <Moon className="w-4 h-4" />
                <span>Dark Theme</span>
              </button>
            </div>
          </div>

          {/* Gemini Free-Tier Quota Meters */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-tile)] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-[var(--accent-sky)]" />
                <span className="text-[13px] font-medium text-[var(--text-primary)]">
                  Gemini Free-Tier Quota
                </span>
              </div>
              <span className="font-mono-code text-[11px] font-medium text-[var(--text-secondary)]">
                {quota?.model ||
                  (health as (HealthStatus & { gemini_model?: string; model?: string }) | null)
                    ?.gemini_model ||
                  (health as (HealthStatus & { gemini_model?: string; model?: string }) | null)
                    ?.model ||
                  'gemini-3.5-flash-lite'}{' '}
                · Free Tier
              </span>
            </div>

            <div className="space-y-2.5">
              <div>
                <div className="flex justify-between text-[12px] mb-1">
                  <span className="text-[var(--text-secondary)]">Requests / Minute (RPM)</span>
                  <span className="font-mono-code font-medium text-[var(--text-primary)]">
                    {quota?.rpm_used ?? 0} / {quota?.rpm_limit ?? 15}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[var(--bg-well)] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.max(4, rpmPct)}%`,
                      backgroundColor:
                        rpmPct >= 85 ? 'var(--status-error)' : 'var(--accent-primary)',
                    }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[12px] mb-1">
                  <span className="text-[var(--text-secondary)]">Requests / Day (RPD)</span>
                  <span className="font-mono-code font-medium text-[var(--text-primary)]">
                    {quota?.rpd_used ?? 0} / {quota?.rpd_limit ?? 1500}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[var(--bg-well)] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.max(4, rpdPct)}%`,
                      backgroundColor: 'var(--status-success)',
                    }}
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)] text-[12px]">
              <span className="text-[var(--text-secondary)]">Response Cache Hit Rate</span>
              <span className="font-mono-code font-medium text-[var(--text-primary)]">
                {Math.round((quota?.cache_hit_rate ?? 0) * 100)}% saved
              </span>
            </div>
          </div>

          {/* Browser Speech API Compatibility */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-tile)] p-4 space-y-2.5">
            <span className="block text-[13px] font-medium text-[var(--text-primary)]">
              Browser Speech API Diagnostics
            </span>
            <div className="flex items-center justify-between text-[13px]">
              <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                <Mic className="w-4 h-4" />
                <span>SpeechRecognition (Voice Input)</span>
              </div>
              <span
                className="font-mono-code text-[11px] font-semibold"
                style={{
                  color: isSttSupported ? 'var(--status-success)' : 'var(--status-warning)',
                }}
              >
                {isSttSupported ? 'SUPPORTED' : 'TEXT FALLBACK'}
              </span>
            </div>
            <div className="flex items-center justify-between text-[13px]">
              <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                <Volume2 className="w-4 h-4" />
                <span>SpeechSynthesis (Audio Overviews)</span>
              </div>
              <span
                className="font-mono-code text-[11px] font-semibold"
                style={{
                  color: isTtsSupported ? 'var(--status-success)' : 'var(--status-warning)',
                }}
              >
                {isTtsSupported ? 'SUPPORTED' : 'UNAVAILABLE'}
              </span>
            </div>

            <label className="flex items-center justify-between pt-2.5 border-t border-[var(--border-subtle)] text-[13px] cursor-pointer">
              <span className="text-[var(--text-secondary)]">
                Auto-speak answers after voice questions
              </span>
              <input
                type="checkbox"
                checked={autoSpeakVoice}
                onChange={(e) => onToggleAutoSpeak(e.target.checked)}
                className="w-4 h-4 accent-[var(--accent-primary)] rounded"
              />
            </label>
          </div>

          {/* API Connection & Demo Simulation */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-tile)] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Server className="w-4 h-4 text-[var(--accent-sky)]" />
                <span className="text-[13px] font-medium text-[var(--text-primary)]">
                  API Transport Mode
                </span>
              </div>
              <span
                className="font-mono-code text-[11px] font-semibold px-2 py-0.5 rounded-md"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent-sky)',
                }}
              >
                {apiClient.isMockMode ? 'MOCK PREVIEW' : 'LIVE FASTAPI'}
              </span>
            </div>
            <div className="text-[12px] text-[var(--text-secondary)] flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 shrink-0">
                <Cpu className="w-3.5 h-3.5" />
                Base URL
              </span>
              <code className="font-mono-code text-[11px] text-[var(--text-primary)] truncate">
                {apiClient.baseUrl}
              </code>
            </div>
            {health && (
              <div className="flex items-center gap-2 text-[12px] text-[var(--text-secondary)]">
                <CheckCircle2
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: 'var(--status-success)' }}
                />
                <span>
                  DB: {health.db} · ChromaDB: {health.chroma} · FFmpeg: {health.ffmpeg}
                </span>
              </div>
            )}

            {apiClient.isMockMode && (
              <label className="flex items-start justify-between gap-3 pt-2.5 border-t border-[var(--border-subtle)] cursor-pointer">
                <div>
                  <span className="flex items-center gap-1.5 text-[13px] font-medium text-[var(--text-primary)]">
                    <ShieldAlert
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: 'var(--status-warning)' }}
                    />
                    Simulate Gemini 429 Rate Limit
                  </span>
                  <span className="block text-[12px] text-[var(--text-muted)] mt-0.5">
                    Triggers the non-crashing GEMINI_RATE_LIMITED cooldown banner on the next query.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={simulate429}
                  onChange={(e) => onToggleSimulate429(e.target.checked)}
                  className="w-4 h-4 mt-1 accent-[var(--accent-primary)] rounded shrink-0"
                />
              </label>
            )}
          </div>
        </div>

        {/* Clean Separated Sticky Footer */}
        <div className="px-6 py-3.5 border-t border-[var(--border-hairline)] bg-[var(--bg-island)] flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-full bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white text-[13.5px] font-medium transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
