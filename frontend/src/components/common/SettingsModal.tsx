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
import type { HealthStatus, QuotaSnapshot, User } from '../../types/api';
import type { ThemeMode } from '../../hooks/useTheme';

interface SettingsModalProps {
  isOpen: boolean;
  user: User;
  onUpdateProfile: (patch: { full_name: string; daily_flashcard_goal: number }) => Promise<void>;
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

export function SettingsModal(props: SettingsModalProps) {
  return props.isOpen ? <SettingsDialog key={props.user.id} {...props} /> : null;
}

export function QuotaMeters({ quota }: { quota: QuotaSnapshot }) {
  const rows = [
    { label: 'Requests / Minute (RPM)', used: quota.rpm_used, limit: quota.rpm_limit },
    { label: 'Requests / Day (RPD)', used: quota.rpd_used, limit: quota.rpd_limit },
    { label: 'Tokens / Minute (TPM)', used: quota.tpm_used, limit: quota.tpm_limit },
  ];

  return (
    <>
      <div className="font-mono-code text-[11px] text-[var(--text-secondary)] break-words">
        {quota.model} · {quota.tier}
      </div>
      {rows.map(({ label, used, limit }) => {
        const percent = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
        return (
          <div key={label}>
            <div className="flex flex-wrap justify-between gap-x-2 text-[12px] mb-1">
              <span className="text-[var(--text-secondary)]">{label}</span>
              <span className="font-mono-code font-medium text-[var(--text-primary)]">
                {used} / {limit}
              </span>
            </div>
            <div className="h-2 rounded-full bg-[var(--bg-well)] overflow-hidden">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${percent}%`,
                  backgroundColor: percent >= 85 ? 'var(--status-warning)' : 'var(--accent-primary)',
                }}
              />
            </div>
          </div>
        );
      })}
      <div className="flex flex-wrap justify-between gap-x-2 pt-2 border-t border-[var(--border-subtle)] text-[12px]">
        <span className="text-[var(--text-secondary)]">Response Cache Hit Rate</span>
        <span className="font-mono-code font-medium text-[var(--text-primary)]">
          {Math.round(quota.cache_hit_rate * 100)}% saved
        </span>
      </div>
    </>
  );
}

function SettingsDialog({
  user,
  onUpdateProfile,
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
  const [quota, setQuota] = useState<QuotaSnapshot | null>();
  const [health, setHealth] = useState<HealthStatus | null>();
  const [name, setName] = useState(user.full_name);
  const [goal, setGoal] = useState(String(user.daily_flashcard_goal ?? 50));
  const [saving, setSaving] = useState(false);
  const [profileStatus, setProfileStatus] = useState('');

  useEffect(() => {
    let active = true;
    apiClient.getQuota().catch(() => null).then((q) => {
      if (active) setQuota(q);
    });
    apiClient.getHealth().catch(() => null).then((h) => {
      if (active) setHealth(h);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const saveProfile = async () => {
    if (!name.trim() || saving) return;
    setSaving(true);
    setProfileStatus('');
    try {
      await onUpdateProfile({ full_name: name.trim(), daily_flashcard_goal: Number(goal) });
      setName(name.trim());
      setGoal(String(Number(goal)));
      setProfileStatus('Profile saved.');
    } catch {
      setProfileStatus('Could not save your profile. Please try again.');
    } finally {
      setSaving(false);
    }
  };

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
              Profile, appearance, Gemini usage and speech diagnostics
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            autoFocus
            aria-label="Close settings modal"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-tile)] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body (never clips behind footer) */}
        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-4">
          <form
            aria-label="Profile"
            className="space-y-3 text-[13px]"
            onChange={() => setProfileStatus('')}
            onSubmit={(event) => {
              event.preventDefault();
              void saveProfile();
            }}
          >
            <div className="grid gap-3 sm:grid-cols-[1fr_168px]">
              <label className="min-w-0">
                Full name
                <input
                  type="text"
                  autoComplete="name"
                  required
                  maxLength={255}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  disabled={saving}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-tile)]"
                />
              </label>
              <label className="min-w-0">
                Daily flashcard goal
                <input
                  type="number"
                  required
                  min={1}
                  max={1000}
                  step={1}
                  value={goal}
                  onChange={(event) => setGoal(event.target.value)}
                  disabled={saving}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-tile)]"
                />
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                className="px-4 py-2 rounded-full bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-white font-medium disabled:opacity-60"
                disabled={saving || !name.trim()}
              >
                {saving ? 'Saving…' : 'Save profile'}
              </button>
              <span role="status" className="text-[var(--text-secondary)]">{profileStatus}</span>
            </div>
          </form>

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
            </div>
            {quota ? (
              <QuotaMeters quota={quota} />
            ) : (
              <p role="status" className="text-[12px] text-[var(--text-secondary)]">
                {quota === null ? 'Quota unavailable.' : 'Loading quota…'}
              </p>
            )}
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
            {health === null && (
              <p role="status" className="text-[12px] text-[var(--text-secondary)]">
                Health checks unavailable.
              </p>
            )}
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
