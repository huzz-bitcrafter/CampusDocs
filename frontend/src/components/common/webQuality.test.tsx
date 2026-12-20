import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Message, User, Workspace } from '../../types/api';
import * as ragLogic from '../../utils/ragLogic';
import { ChatPanel } from '../chat/ChatPanel';
import { DarkIconRail } from '../layout/DarkIconRail';
import { ConversationSidebar } from '../layout/ConversationSidebar';
import { NotebookChatPanel } from '../notebook/NotebookChatPanel';
import { AuthPage } from '../../pages/AuthPage';

const USER: User = {
  id: 'u-1',
  email: 'student@campus.edu',
  full_name: 'QA Student',
  created_at: '2026-12-18T00:00:00Z',
};

const WORKSPACE: Workspace = {
  id: 'ws-1',
  user_id: 'u-1',
  name: 'Computer Networks',
  subject_code: 'CS302',
  description: 'TCP Congestion Control',
  doc_count: 1,
  max_docs: 50,
  updated_at: '2026-12-18T00:00:00Z',
  created_at: '2026-12-18T00:00:00Z',
};

const MSG_WITH_BOLD: Message = {
  id: 'm-1',
  conversation_id: 'c-1',
  role: 'assistant',
  input_mode: 'text',
  content: 'TCP uses **Fast Recovery** [1] after triple duplicate ACKs.',
  citations: [
    {
      index: 1,
      document_id: 'd-1',
      file_name: 'tcp.pdf',
      page_number: 2,
      chunk_id: 'd-1_p2_c0',
      excerpt: 'Fast Recovery halves cwnd.',
      score: 0.88,
    },
  ],
  insufficient_evidence: false,
  created_at: '2026-12-18T00:00:00Z',
};

describe('Website quality, accessibility & consistency regression tests (TDD)', () => {
  it('ChatPanel formats **bold** markdown via shared helper instead of rendering raw asterisks', () => {
    const splitter = (ragLogic as Record<string, unknown>).splitBoldMarkdownRuns;
    expect(typeof splitter).toBe('function');

    const html = renderToStaticMarkup(
      <ChatPanel
        workspace={WORKSPACE}
        messages={[MSG_WITH_BOLD]}
        activeSourceCount={1}
        composerValue=""
        onComposerChange={vi.fn()}
        onSubmitQuery={vi.fn()}
        onClearConversation={vi.fn()}
        onCitationJump={vi.fn()}
        onRateMessage={vi.fn()}
        onRequestAudioOverview={vi.fn().mockResolvedValue(undefined)}
        onCreateExplainerFromMessage={vi.fn()}
        isSubmitting={false}
        onSelectAllSources={vi.fn()}
        onCopySuccess={vi.fn()}
        voiceState="idle"
        interimTranscript=""
        voiceError={null}
        onToggleVoice={vi.fn()}
        audioPlayer={{
          activeId: null,
          isPlaying: false,
          isPaused: false,
          speed: 1,
          progress: 0,
          play: vi.fn(),
          pause: vi.fn(),
          resume: vi.fn(),
          replay: vi.fn(),
          stop: vi.fn(),
          changeSpeed: vi.fn(),
        }}
        rateLimitBanner={null}
        onDismissRateLimit={vi.fn()}
      />
    );
    expect(html).toContain('<strong');
    expect(html).toContain('Fast Recovery');
    expect(html).not.toContain('**Fast Recovery**');
  });

  it('NotebookChatPanel uses singular "1 PDF" grammar while retrieving', () => {
    const html = renderToStaticMarkup(
      <NotebookChatPanel
        workspace={WORKSPACE}
        messages={[]}
        activeSourceCount={1}
        composerValue=""
        onComposerChange={vi.fn()}
        onSubmitQuery={vi.fn()}
        onClearConversation={vi.fn()}
        onCitationJump={vi.fn()}
        onRateMessage={vi.fn()}
        onRequestAudioOverview={vi.fn().mockResolvedValue(undefined)}
        onSaveToNote={vi.fn()}
        onTriggerStudioAudio={vi.fn()}
        onOpenCustomize={vi.fn()}
        onSelectAllSources={vi.fn()}
        onCopySuccess={vi.fn()}
        isSubmitting={true}
        voiceState="idle"
        interimTranscript=""
        voiceError={null}
        onToggleVoice={vi.fn()}
        audioPlayer={{
          activeId: null,
          isPlaying: false,
          isPaused: false,
          speed: 1,
          progress: 0,
          play: vi.fn(),
          pause: vi.fn(),
          resume: vi.fn(),
          replay: vi.fn(),
          stop: vi.fn(),
          changeSpeed: vi.fn(),
        }}
        rateLimitBanner={null}
        onDismissRateLimit={vi.fn()}
      />
    );
    expect(html).toContain('from 1 PDF…');
    expect(html).not.toContain('1 PDFs');
  });

  it('AuthPage provides <main> landmark and email/password autocomplete hints', () => {
    const html = renderToStaticMarkup(<AuthPage onAuthenticated={vi.fn()} />);
    expect(html).toContain('<main');
    expect(html).toMatch(/autocomplete="email"/i);
    expect(html).toMatch(/autocomplete="current-password"/i);
  });

  it('DarkIconRail and ConversationSidebar match visible label in accessible names (a11y)', () => {
    const railHtml = renderToStaticMarkup(
      <DarkIconRail
        activeView="notebook"
        onChangeView={vi.fn()}
        activeSourceCount={2}
        studioOpen={false}
        onToggleStudio={vi.fn()}
        onOpenUpload={vi.fn()}
        onOpenSettings={vi.fn()}
        theme="dark"
        onToggleTheme={vi.fn()}
        user={USER}
        onLogout={vi.fn()}
      />
    );
    expect(railHtml).toContain('aria-label="Notebook 3-Pane Studio (2 active sources)"');
    expect(railHtml).toMatch(/<\/button><span[^>]*aria-hidden="true"[^>]*>2<\/span>/);

    const sidebarHtml = renderToStaticMarkup(
      <ConversationSidebar
        workspace={WORKSPACE}
        conversations={[]}
        activeConversationId={null}
        activeDocumentId={null}
        onSelectDocumentToView={vi.fn()}
        onSelectConversation={vi.fn()}
        onNewConversation={vi.fn()}
        onDeleteConversation={vi.fn()}
        documents={[
          {
            id: 'd-1',
            workspace_id: 'ws-1',
            original_filename: 'tcp.pdf',
            file_size_bytes: 1000,
            page_count: 2,
            chunk_count: 4,
            status: 'ready',
            indexing_progress: 100,
            is_selected: true,
            error_code: null,
            error_message: null,
            indexed_at: '2026-12-18T00:00:00Z',
            created_at: '2026-12-18T00:00:00Z',
          },
        ]}
        onToggleSource={vi.fn()}
        onBulkToggleSources={vi.fn()}
        onOpenUpload={vi.fn()}
      />
    );
    expect(sidebarHtml).toContain('aria-label="Active Sources: deselect all"');
  });
});
