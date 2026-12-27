import { createExpansionMock } from './expansionMock';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createExpansionClient } from './expansion';
import type { ExpansionRequest } from './expansion';

afterEach(() => vi.unstubAllGlobals());

describe('expansion API contract', () => {
  it('uses the shared transport, encoded resource IDs, and exact backend request fields', async () => {
    const calls: Array<{ path: string; init?: RequestInit }> = [];
    const request: ExpansionRequest = async <R>(path: string, init?: RequestInit) => {
      calls.push({ path, init });
      return {} as R;
    };
    const client = createExpansionClient(request);
    await client.updateCanvas('a/b', 'canvas', { version: 3, title: 'My notes' });
    await client.setChannelLocked('room', true);
    await client.submitQuizAttempt('ws', 'attempt', { question: 2 });
    await client.search('tax & law', 'page');
    await client.exportFlashcards('ws', 'deck', 'tsv');
    expect(calls[0]).toEqual({
      path: '/workspaces/a%2Fb/canvas/canvas',
      init: { method: 'PATCH', body: JSON.stringify({ version: 3, title: 'My notes' }) },
    });
    expect(calls[1].path).toBe('/channels/room/lock?locked=true');
    expect(JSON.parse(String(calls[2].init?.body))).toEqual({ answers: { question: 2 } });
    expect(calls[3].path).toBe('/search?q=tax+%26+law&kind=page');
    expect(calls[4].path).toBe('/workspaces/ws/flashcard-decks/deck/export?fmt=tsv');
  });

  it('propagates request errors and the search cancellation signal', async () => {
    const controller = new AbortController();
    const failure = new Error('expired session');
    const request: ExpansionRequest = async <R>(_path: string, init?: RequestInit): Promise<R> => {
      expect(init?.signal).toBe(controller.signal);
      throw failure;
    };
    await expect(
      createExpansionClient(request).search('study', undefined, controller.signal),
    ).rejects.toBe(failure);
  });

  it('persists demo canvas edits, rejects stale versions and isolates accounts without live calls', async () => {
    const values = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key),
      setItem: (key: string, value: string) => values.set(key, value),
    });
    const live = vi.fn();
    let owner = 'alice-' + crypto.randomUUID();
    const client = createExpansionClient(live, true, async () => ({ id: owner }));
    const first = await client.createCanvas('ws', {
      title: 'Revision',
      nodes_json: [{ id: 'n', text: 'Concept' }],
    });
    const saved = await client.updateCanvas('ws', first.id, { title: 'Final', version: 1 });
    expect(saved.version).toBe(2);
    await expect(client.updateCanvas('ws', first.id, { version: 1 })).rejects.toMatchObject({
      status: 409,
    });
    expect((await client.listCanvases('ws'))[0].title).toBe('Final');
    const alice = owner;
    owner = 'bob-' + crypto.randomUUID();
    expect(await client.listCanvases('ws')).toEqual([]);
    await expect(client.updateCanvas('ws', first.id, { version: 2 })).rejects.toMatchObject({
      status: 404,
    });
    owner = alice;
    expect((await client.listCanvases('ws'))[0].title).toBe('Final');
    expect(live).not.toHaveBeenCalled();
  });

  it('uses quiz grading, escaped exports, and explicit provider limitations in demo', async () => {
    const client = createExpansionClient(vi.fn(), true, async () => ({ id: crypto.randomUUID() }));
    // Use one stable account through this lifecycle.
    const account = crypto.randomUUID();
    const stable = createExpansionClient(vi.fn(), true, async () => ({ id: account }));
    const quiz = await stable.createQuiz('ws', { title: 'Review' });
    const question = await stable.createQuizQuestion('ws', quiz.id, {
      prompt: 'Pick A',
      options: ['A', 'B'],
      correct_index: 0,
    });
    const attempt = await stable.startQuizAttempt('ws', quiz.id);
    const score = await stable.submitQuizAttempt('ws', attempt.id, { [question.id]: 1 });
    expect(score.missed_question_ids_json).toEqual([question.id]);
    expect(score.score_pct).toBe(0);
    const deck = await stable.createFlashcardDeck('ws', { title: 'My cards' });
    await stable.createFlashcard('ws', deck.id, { front: '"Quoted"', back: 'Answer, two' });
    expect(await stable.exportFlashcards('ws', deck.id, 'csv')).toContain('""Quoted""');
    await expect(client.translate('Hello', 'Spanish')).rejects.toThrow('live');
    await expect(stable.generateQuiz('ws', {})).rejects.toThrow('live');
  });
});

it('persists demo notes per account and workspace through edit, export, search and delete', async () => {
  const user = async () => ({ id: 'alex' });
  const request = createExpansionMock(user);
  const path = '/workspaces/one/notes';
  const { id } = await request<{ id: string }>(path, {
    method: 'POST',
    body: JSON.stringify({ title: 'Topology', markdown: 'Initial' }),
  });
  const item = path + '/' + id;
  await request(item, { method: 'PATCH', body: JSON.stringify({ markdown: 'Edited' }) });
  expect(await createExpansionMock(user)(path + '?kind=note')).toMatchObject([
    { id, markdown_mirror: 'Edited' },
  ]);
  expect(await request(item + '/export/markdown')).toBe('Edited');
  expect(await request('/search?q=topo')).toMatchObject({ results: [{ id, kind: 'note' }] });
  expect(await request('/workspaces/two/notes')).toEqual([]);
  expect(await createExpansionMock(async () => ({ id: 'sam' }))(path)).toEqual([]);
  await request(item, { method: 'DELETE' });
  expect(await request(path)).toEqual([]);
});
