import type { ChatMode, ChatModelOption } from '../../types/api';
export interface ChatOptionsProps {
  chatMode?: ChatMode;
  onChatModeChange?: (mode: ChatMode) => void;
  models?: ChatModelOption[];
  selectedModel?: string;
  onModelChange?: (id: string) => void;
  onStopStreaming?: () => void;
}
export function ChatOptions({
  chatMode = 'sources',
  onChatModeChange,
  models = [],
  selectedModel,
  onModelChange,
  onStopStreaming,
}: ChatOptionsProps) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <label className="flex items-center gap-2">
        Answer from
        <select
          aria-label="Answer mode"
          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-island)] px-2 py-2"
          value={chatMode}
          onChange={(e) => onChatModeChange?.(e.target.value as ChatMode)}
        >
          {(['sources', 'hybrid', 'web', 'general'] as const).map((mode) => (
            <option key={mode} value={mode}>
              {mode[0].toUpperCase() + mode.slice(1)}
            </option>
          ))}
        </select>
      </label>
      {models.length > 0 && (
        <label className="flex items-center gap-2">
          Model
          <select
            aria-label="Chat model"
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-island)] px-2 py-2"
            value={selectedModel || models[0].id}
            onChange={(e) => onModelChange?.(e.target.value)}
          >
            {models.map((model) => (
              <option key={model.id} value={model.id}>
                {model.label}
              </option>
            ))}
          </select>
        </label>
      )}
      {onStopStreaming && (
        <button
          type="button"
          onClick={onStopStreaming}
          className="rounded-lg px-3 py-2 border border-[var(--border-strong)]"
        >
          Stop response
        </button>
      )}
    </div>
  );
}
