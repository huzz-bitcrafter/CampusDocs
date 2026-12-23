import { describe, expect, it } from 'vitest';
import { formatModeBadge, isSafeWebUrl, splitSafeMath } from './chatFormatting';

describe('chatFormatting (C-05)', () => {
  it('leaves currency like $10 and $12.50 as plain text while splitting real math', () => {
    const currency = splitSafeMath('The book costs $10 and the lab manual costs $25.00.');
    expect(currency.every((t) => t.type === 'text')).toBe(true);

    const mixed = splitSafeMath('Price is $10, and energy is $E = mc^2$. Block: $$a^2 + b^2 = c^2$$');
    expect(mixed.some((t) => t.type === 'inline-math' && t.value === 'E = mc^2')).toBe(true);
    expect(mixed.some((t) => t.type === 'block-math' && t.value === 'a^2 + b^2 = c^2')).toBe(true);
  });

  it('allows only http and https web citation URLs', () => {
    expect(isSafeWebUrl('https://datatracker.ietf.org/doc/rfc9114/')).toBe(true);
    expect(isSafeWebUrl('http://example.edu/notes')).toBe(true);
    expect(isSafeWebUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeWebUrl('data:text/html,hi')).toBe(false);
  });

  it('formats grounding mode badges clearly', () => {
    expect(formatModeBadge('hybrid', 'sources_and_web', 2, 3)).toBe('Hybrid · 2 sources · 3 web');
    expect(formatModeBadge('hybrid', 'general_fallback', 0, 0)).toBe('Hybrid · General context');
    expect(formatModeBadge('web', 'web_no_results', 0, 0)).toBe('Web · No live results');
    expect(formatModeBadge('general', 'general_fallback', 0, 0)).toBe('General');
    expect(formatModeBadge('sources', 'sources_only', 1, 0)).toBe('Sources');
  });
});
