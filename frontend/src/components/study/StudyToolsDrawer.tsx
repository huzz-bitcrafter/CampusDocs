import { useEffect, useId, useRef, useState } from 'react';
import {
  MessageSquare,
  BookOpen,
  FileText,
  GraduationCap,
  Home,
  Layers,
  Presentation,
  Search,
  X,
} from 'lucide-react';
import type { SearchHit } from '../../api/expansionTypes';
import { NoteTools } from './NoteTools';
import { CardTools } from './CardTools';
import { QuizTools } from './QuizTools';
import { SlideSearchTools } from './SlideSearchTools';

interface Props {
  initialTab?: Section;
  initialItemId?: string;
  initialCardId?: string;
  chat: React.ReactNode;
  workspaceId: string;
  workspaceName?: string;
  open: boolean;
  onClose: () => void;
  onNotify?: (message: string, tone?: 'success' | 'warning' | 'error' | 'info') => void;
  onNavigate?: (hit: SearchHit) => void;
}
const sections = [
  ['home', 'Home', Home],
  ['chat', 'Chat', MessageSquare],
  ['summary', 'Summary', BookOpen],
  ['notes', 'Notes', FileText],
  ['flashcards', 'Flashcards', Layers],
  ['quiz', 'Quiz', GraduationCap],
  ['slides', 'Slides', Presentation],
  ['search', 'Search', Search],
] as const;
type Section = (typeof sections)[number][0];
const descriptions = {
  chat: 'Ask a question in this conversation.',
  summary: 'Generate a source-grounded overview.',
  notes: 'Write, export and index your notes.',
  flashcards: 'Review and track what you remember.',
  quiz: 'Practice questions and review mistakes.',
  slides: 'Edit a deck for your next presentation.',
  search: 'Find content across your workspaces.',
};
export function StudyToolsDrawer(props: Props) {
  if (!props.open) return null;
  return <ToolDialog key={props.workspaceId} {...props} />;
}
function ToolDialog({
  workspaceId,
  workspaceName,
  onClose,
  onNavigate,
  initialTab,
  initialItemId,
  initialCardId,
  chat,
}: Props) {
  const [tab, setTab] = useState<Section>(initialTab ?? 'home');
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    dialog.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus();
    return () => {
      dialog.close();
      if (!document.activeElement || document.activeElement === document.body) {
        const back = document.querySelector<HTMLElement>('[aria-label="Study library"],[aria-label="Open navigation"]');
        back?.focus({ preventScroll: true });
      }
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label="Study tools panel"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="study-tools fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-dvh w-full max-w-[920px] border-l border-[var(--border-subtle)] bg-[var(--bg-island)] text-[var(--text-primary)] p-0 backdrop:bg-black/40"
    >
      <div className="flex h-full min-w-0 flex-col">
        <header className="flex items-center justify-between gap-4 border-b border-[var(--border-subtle)] p-5">
          <div>
            <h2 className="text-lg font-semibold">Study Tools</h2>
            <p className="mt-1 text-xs break-words text-[var(--text-muted)]">
              {workspaceName ?? 'Current workspace'}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close study tools"
            onClick={onClose}
            className="ui-icon-button"
          >
            <X size={20} />
          </button>
        </header>
        <div
          role="tablist"
          aria-label="Study tool sections"
          className="flex shrink-0 gap-1 overflow-x-auto border-b border-[var(--border-subtle)] px-4 py-3"
          onKeyDown={(event) => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
            event.preventDefault();
            const current = sections.findIndex((s) => s[0] === tab);
            const next =
              event.key === 'Home'
                ? 0
                : event.key === 'End'
                  ? sections.length - 1
                  : (current + (event.key === 'ArrowRight' ? 1 : sections.length - 1)) % sections.length;
            setTab(sections[next][0]);
            document.getElementById(id + '-' + sections[next][0])?.focus();
          }}
        >
          {sections.map(([key, label, Icon]) => (
            <button
              type="button"
              role="tab"
              key={key}
              id={id + '-' + key}
              aria-controls={id + '-' + key + '-panel'}
              aria-selected={tab === key}
              tabIndex={tab === key ? 0 : -1}
              onClick={() => setTab(key)}
              className="flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm text-[var(--text-secondary)] aria-selected:bg-[var(--accent-soft)] aria-selected:text-[var(--accent-sky)]"
            >
              <Icon size={16} aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
          {sections.map(([key]) => (
            <section
              className={key === 'chat' ? 'h-full flex flex-col' : undefined}
              key={key}
              role="tabpanel"
              id={id + '-' + key + '-panel'}
              aria-labelledby={id + '-' + key}
              hidden={tab !== key}
            >
              {key === 'chat' ? (
                tab === 'chat' ? (
                  chat
                ) : null
              ) : key === 'home' ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {sections.slice(1).map(([target, label, Icon]) => (
                    <button
                      key={target}
                      type="button"
                      onClick={() => {
                        setTab(target);
                        document.getElementById(id + '-' + target)?.focus();
                      }}
                      className="flex items-center gap-3 rounded-xl border border-[var(--border-subtle)] p-5 text-left hover:bg-[var(--bg-tile)]"
                    >
                      <span className="ui-glyph" data-tool={target}>
                        <Icon aria-hidden="true" size={19} />
                      </span>
                      <span>
                        <strong className="block text-sm">{label}</strong>
                        <span className="mt-1 block text-xs text-[var(--text-secondary)]">
                          {descriptions[target as keyof typeof descriptions]}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              ) : key === 'notes' || key === 'summary' ? (
                <NoteTools
                  wid={workspaceId}
                  summary={key === 'summary'}
                  active={tab === key}
                  initialId={key === initialTab ? initialItemId : undefined}
                />
              ) : key === 'flashcards' ? (
                <CardTools
                  initialCardId={initialCardId}
                  wid={workspaceId}
                  active={tab === key}
                  initialId={key === initialTab ? initialItemId : undefined}
                />
              ) : key === 'quiz' ? (
                <QuizTools
                  wid={workspaceId}
                  active={tab === key}
                  initialId={key === initialTab ? initialItemId : undefined}
                />
              ) : (
                <SlideSearchTools
                  wid={workspaceId}
                  search={key === 'search'}
                  active={tab === key}
                  onNavigate={onNavigate}
                  initialId={key === initialTab ? initialItemId : undefined}
                />
              )}
            </section>
          ))}
        </div>
      </div>
    </dialog>
  );
}
