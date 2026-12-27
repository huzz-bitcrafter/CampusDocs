import { expect, it } from 'vitest';
import { readLocation, viewPath } from './pageLocation';

it.each(['study', 'canvas', 'calendar', 'channels'] as const)(
  'restores the %s view directly and after login',
  (view) => {
    const target = viewPath(view, 'ws-1');
    const url = new URL(target, 'https://campus.example');
    const destination = ['study', 'canvas'].includes(view) ? { view, id: 'ws-1' } : { view };
    expect(readLocation(url)).toEqual(destination);
    expect(readLocation(new URL('/?redirect=' + encodeURIComponent(target), url), true)).toEqual(
      destination,
    );
  },
);

it('does not resolve off-site redirects', () => {
  expect(readLocation(new URL('https://campus.example/?redirect=//example.org/channels'), true)).toEqual(
    { view: 'home' },
  );
});
