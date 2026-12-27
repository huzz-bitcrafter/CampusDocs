import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StudyToolsDrawer } from './StudyToolsDrawer';

describe('StudyToolsDrawer (C-15 Phase 3 static views)', () => {
  it('renders nothing when closed and renders all eight accessible tool tabs when open', () => {
    const closed = renderToStaticMarkup(
      <StudyToolsDrawer chat={<p>Chat</p>} workspaceId="ws-1" open={false} onClose={() => {}} />,
    );
    expect(closed).toBe('');

    const openHtml = renderToStaticMarkup(
      <StudyToolsDrawer chat={<p>Chat</p>} workspaceId="ws-1" open onClose={() => {}} />,
    );
    expect(openHtml).toContain('Study Tools');
    for (const label of ['Home', 'Chat', 'Summary', 'Notes', 'Flashcards', 'Quiz', 'Slides', 'Search']) {
      expect(openHtml).toContain(label);
    }
    expect(openHtml).toContain('role="tablist"');
    expect(openHtml).toContain('aria-selected="true"');
  });
});
