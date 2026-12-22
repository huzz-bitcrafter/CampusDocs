import { describe, expect, it, afterEach, vi } from 'vitest';
import { readLocation, viewPath } from '../utils/pageLocation';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('page links', () => {
  const url = (path: string) => new URL(path, 'https://campus.test');
  it('restores only an internal page or Files view after login', () => {
    expect(readLocation(url('/login?redirect=%2Flearn%2Fpage_12'), true)).toEqual({ view: 'notebook', id: 'page_12' });
    expect(readLocation(url('/login?redirect=%2Ffiles'), true)).toEqual({ view: 'files' });
    for (const path of ['https://other.test/learn/123', '//other.test/learn/123', '/learn/a%2Fb', '/admin']) {
      expect(readLocation(url('/login?redirect=' + encodeURIComponent(path)), true)).toEqual({ view: 'home' });
    }
  });
  it('round-trips previous study views', () => {
    for (const view of ['notebook', 'workspace', 'documents'] as const) {
      expect(readLocation(url(viewPath(view, 'abc-123')))).toEqual({ id: 'abc-123', view });
    }
  });
});

describe('mock directory', () => {
  it('retains page edits and account boundaries across sign-ins', async () => {
    const entries = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (key: string) => entries.get(key), setItem: (key: string, value: string) => entries.set(key, value) });
    const { mockAdapter: client } = await import('./mockAdapter');
    const alice = await client.login('alice@example.edu', 'demo');
    const space = await client.createSpace({ name: 'Semester 2' });
    const root = await client.createWorkspace({ name: 'Math', subject_code: 'M1', space_id: space.id });
    const sub = await client.createWorkspace({ name: 'Vectors', subject_code: 'M2', space_id: space.id, parent_id: root.id });
    await expect(client.updateWorkspace(root.id, { parent_id: sub.id })).rejects.toThrow();
    await client.updateWorkspace(root.id, { space_id: null });
    const locked = await client.updateWorkspace(root.id, { is_locked: true, name: 'Mathematics' });
    await expect(client.deleteWorkspace(root.id)).rejects.toMatchObject({ status: 423 });
    await expect(client.updateWorkspace(root.id, { name: 'Attempted edit' })).rejects.toMatchObject({ status: 423 });
    expect((await client.touchWorkspace(root.id)).updated_at).toBe(locked.updated_at);
    await client.updateWorkspace(root.id, { is_starred: true });
    await client.logout();
    const bob = await client.login('bob@example.edu', 'demo');
    expect(bob.user.id).not.toBe(alice.user.id);
    expect(await client.getSpaces()).toEqual([]);
    await expect(client.duplicateWorkspace(root.id)).rejects.toThrow();
    await client.login('alice@example.edu', 'demo');
    const pages = await client.getWorkspaces();
    expect(pages.find(w => w.id === root.id)).toMatchObject({ name: 'Mathematics', is_locked: true, is_starred: true });
    expect(pages.find(w => w.id === sub.id)).toMatchObject({ visibility: 'private', space_id: null });
    expect((await client.duplicateWorkspace(root.id)).is_locked).toBe(false);
  });
});
