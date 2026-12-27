import { chatPrompts } from './ChatOptions';
import { type FormEvent } from 'react';
import {
  BookOpen,
  Eraser,
  Globe,
  Layers,
  Loader2,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Square,
} from 'lucide-react';
import type { ChatMode, ChatModelOption, VoiceState } from '../../types/api';

interface ComposerBarProps {
  value: string;
  onChange: (val: string) => void;
  onSubmit: () => void;
  onClearConversation: () => void;
  activeSourceCount: number;
  isSubmitting: boolean;
  voiceState: VoiceState;
  interimTranscript: string;
  onToggleVoice: () => void;
  onStopSpeaking: () => void;
  disabled: boolean;
  chatMode?: ChatMode;
  onChatModeChange?: (mode: ChatMode) => void;
  models?: ChatModelOption[];
  selectedModel?: string;
  onModelChange?: (modelId: string) => void;
  onStopStreaming?: () => void;
}

const MODE_OPTIONS: Array<{ id: ChatMode; label: string; icon: typeof BookOpen }> = [
  { id: 'sources', label: 'Sources', icon: BookOpen },
  { id: 'hybrid', label: 'Hybrid', icon: Layers },
  { id: 'web', label: 'Web', icon: Globe },
  { id: 'general', label: 'General', icon: Sparkles },
];

export function ComposerBar({
  value,
  onChange,
  onSubmit,
  onClearConversation,
  activeSourceCount,
  isSubmitting,
  voiceState,
  interimTranscript,
  onToggleVoice,
  onStopSpeaking,
  disabled,
  chatMode = 'sources',
  onChatModeChange,
  models,
  selectedModel,
  onModelChange,
  onStopStreaming,
}: ComposerBarProps) {
  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!value.trim() || isSubmitting || disabled) return;
    onSubmit();
  };

  return (
    <div
      className="px-4 pt-2.5 pb-2.5 border-t border-[var(--border-subtle)] shrink-0"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      {/* Active Voice Status Strip */}
      {(voiceState === 'listening' || voiceState === 'speaking') && (
        <div
          className="mb-2 px-3 py-1.5 rounded-lg flex items-center justify-between gap-2 text-[12px]"
          style={{
            backgroundColor:
              voiceState === 'listening'
                ? 'color-mix(in srgb, var(--status-info) 12%, var(--bg-canvas))'
                : 'var(--accent-soft)',
          }}
          aria-live="polite"
        >
          <div className="flex items-center gap-2 min-w-0">
            {voiceState === 'listening' ? (
              <>
                <span
                  className="w-2 h-2 rounded-full animate-pulse shrink-0"
                  style={{ backgroundColor: 'var(--status-info)' }}
                />
                <span className="font-medium text-[var(--text-primary)] truncate">
                  {interimTranscript
                    ? `Heard: “${interimTranscript}”`
                    : 'Listening… Speak your academic question'}
                </span>
              </>
            ) : (
              <>
                <div className="flex items-end gap-[2px] h-3 shrink-0" aria-hidden="true">
                  <span className="w-[2px] h-full bg-[var(--accent-primary)] rounded-full eq-bar-1" />
                  <span className="w-[2px] h-full bg-[var(--accent-primary)] rounded-full eq-bar-2" />
                  <span className="w-[2px] h-full bg-[var(--accent-primary)] rounded-full eq-bar-3" />
                </div>
                <span className="font-medium text-[var(--text-primary)]">
                  Speaking grounded answer… Click Mic or Stop to interrupt
                </span>
              </>
            )}
          </div>
          {voiceState === 'speaking' ? (
            <button
              type="button"
              onClick={onStopSpeaking}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--status-error)] shrink-0"
            >
              <Square className="w-2.5 h-2.5 fill-current" />
              Stop
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleVoice}
              className="text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] shrink-0"
            >
              Cancel
            </button>
          )}
        </div>
      )}

      {/* Mode Selector + Model Picker Row (C-05) */}
      {(onChatModeChange || (models && models.length > 0 && onModelChange)) && (
        <div className="mb-2 flex items-center justify-between gap-2 flex-wrap">
          {onChatModeChange && (
            <div
              role="radiogroup"
              onKeyDown={event => {
                const keys = ['ArrowLeft','ArrowUp','ArrowRight','ArrowDown'];
                const i=keys.indexOf(event.key);
                if(i<0) return;
                event.preventDefault();
                const radios = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]'));
                const next=radios[(radios.indexOf(event.target as HTMLButtonElement)+(i<2?-1:1)+radios.length)%radios.length];
                next.focus(); next.click();
              }}
              aria-label="Chat grounding mode"
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-0.5"
            >
              {MODE_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = chatMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active} tabIndex={active ? 0 : -1}
                    onClick={() => onChatModeChange(opt.id)}
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium transition-colors ${
                      active
                        ? 'bg-[var(--accent-primary)] text-white'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}

          {models && models.length > 0 && onModelChange && (
            <select
              aria-label="Select Gemini model"
              value={selectedModel || models[0].id}
              onChange={(e) => onModelChange(e.target.value)}
              className="text-[11px] rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] px-2.5 py-0.5 focus:outline-none focus:border-[var(--accent-primary)]"
            >
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {/* Pill Composer Row (Matches Screenshot 1) */}
      <form onSubmit={handleSubmit} className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={onClearConversation}
          aria-label="Start fresh conversation"
          title="Clear / New conversation"
          className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-transform hover:scale-105 bg-amber-400 text-[#0F1117] shadow-xs"
        >
          <Eraser className="w-[18px] h-[18px]" />
        </button>

        <div className="flex-1 flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-canvas)] pl-4 pr-1.5 py-1 focus-within:border-[var(--accent-primary)] transition-colors">
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={
              voiceState === 'thinking'
                ? 'Searching workspace sources…'
                : chatPrompts[chatMode]
            }
            aria-label={chatPrompts[chatMode]}
            disabled={isSubmitting}
            className="flex-1 min-w-0 bg-transparent text-[13.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none py-1"
          />

          <span
            className="hidden sm:inline-flex items-center font-mono-code text-[11px] font-semibold px-2 py-1 rounded-full shrink-0"
            style={{
              backgroundColor:
                activeSourceCount > 0
                  ? 'var(--bg-surface-muted)'
                  : 'color-mix(in srgb, var(--status-warning) 16%, transparent)',
              color:
                activeSourceCount > 0 ? 'var(--text-secondary)' : 'var(--status-warning)',
            }}
          >
            {activeSourceCount} {activeSourceCount === 1 ? 'source' : 'sources'}
          </span>

          {/* 5-State Voice Mic Button */}
          <button
            type="button"
            onClick={onToggleVoice}
            disabled={voiceState === 'unsupported' || isSubmitting}
            aria-label={
              voiceState === 'unsupported'
                ? 'Voice input unsupported in this browser; use text input'
                : voiceState === 'listening'
                  ? 'Stop listening'
                  : 'Start voice question'
            }
            aria-pressed={voiceState === 'listening'}
            title={
              voiceState === 'unsupported'
                ? 'Voice input unsupported in this browser; use text input'
                : voiceState === 'listening'
                  ? 'Listening… click to stop'
                  : 'Ask with Voice (interrupts active audio)'
            }
            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-all ${
              voiceState === 'listening'
                ? 'voice-listening-ring text-white'
                : voiceState === 'unsupported'
                  ? 'text-[var(--text-muted)] opacity-50 cursor-not-allowed'
                  : 'text-[var(--text-secondary)] hover:text-[var(--accent-primary)] hover:bg-[var(--accent-soft)]'
            }`}
            style={
              voiceState === 'listening'
                ? { backgroundColor: 'var(--status-info)' }
                : undefined
            }
          >
            {voiceState === 'unsupported' ? (
              <MicOff className="w-4 h-4" />
            ) : (
              <Mic className="w-4 h-4" />
            )}
          </button>

          {/* Send / Stop Streaming Button */}
          {isSubmitting && onStopStreaming ? (
            <button
              type="button"
              onClick={onStopStreaming}
              aria-label="Stop generating"
              title="Stop generating"
              className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 bg-[var(--status-error)] text-white"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!value.trim() || isSubmitting || disabled}
              aria-label="Send question"
              className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors bg-[var(--accent-primary)] text-white hover:bg-[var(--accent-hover)] disabled:bg-[var(--bg-surface-muted)] disabled:text-[var(--text-muted)]"
            >
              {isSubmitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
            </button>
          )}
        </div>
      </form>

      <p className="text-[11px] text-[var(--text-muted)] text-center mt-2">
        CampusDocs can make mistakes. Check cited pages, timestamps, and web links for important information.
      </p>
    </div>
  );
}
