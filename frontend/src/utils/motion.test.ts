import { afterEach, expect, it, vi } from 'vitest';
import { scrollBehavior } from './motion';

afterEach(() => vi.unstubAllGlobals());

it('checks motion preferences at each chat or citation scroll', () => {
  let reduced = true;
  vi.stubGlobal('window', {
    matchMedia: (query: string) => ({
      matches: reduced && query === '(prefers-reduced-motion: reduce)',
    }),
  });
  expect(scrollBehavior()).toBe('instant');
  reduced = false;
  expect(scrollBehavior()).toBe('smooth');
});
