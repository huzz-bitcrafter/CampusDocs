/** Safe inline formatting helpers for C-05 chat: currency-safe math + [Wn] web markers. */

import type { ChatMode, GroundingStatus } from '../types/api';

export interface TextOrMathToken {
  type: 'text' | 'inline-math' | 'block-math';
  value: string;
}

/**
 * Split text into plain text, block math ($$...$$), and inline math ($...$).
 * Deliberately leaves currency like "$10" or "$50.00 to $80.00" as plain text.
 */
export function splitSafeMath(input: string): TextOrMathToken[] {
  if (!input) return [];
  const tokens: TextOrMathToken[] = [];
  // Block math first: $$...$$
  const blockRe = /\$\$([\s\S]+?)\$\$/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = blockRe.exec(input)) !== null) {
    if (match.index > last) {
      tokens.push(...splitInlineMath(input.slice(last, match.index)));
    }
    tokens.push({ type: 'block-math', value: match[1].trim() });
    last = match.index + match[0].length;
  }
  if (last < input.length) {
    tokens.push(...splitInlineMath(input.slice(last)));
  }
  return tokens;
}

function splitInlineMath(segment: string): TextOrMathToken[] {
  const tokens: TextOrMathToken[] = [];
  // Require non-space at both ends, and skip pure currency amounts like "$10" or "$12.50".
  const inlineRe = /\$([^\s$](?:[^$]*[^\s$])?)\$/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = inlineRe.exec(segment)) !== null) {
    const inner = match[1];
    // Ignore currency patterns (e.g. "$10 and $20" produces inner "10 and ").
    if (/^\d+(?:[.,]\d+)?(?:\s|$)/.test(inner) && !/[\\^_=+\-*/<>]/.test(inner)) {
      continue;
    }
    if (match.index > last) {
      tokens.push({ type: 'text', value: segment.slice(last, match.index) });
    }
    tokens.push({ type: 'inline-math', value: inner });
    last = match.index + match[0].length;
  }
  if (last < segment.length) {
    tokens.push({ type: 'text', value: segment.slice(last) });
  }
  return tokens;
}

export function isSafeWebUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function formatModeBadge(
  mode: ChatMode | undefined,
  groundingStatus: GroundingStatus | null | undefined,
  sourceCount: number,
  webCount: number
): string {
  const label =
    mode === 'web'
      ? 'Web'
      : mode === 'hybrid'
        ? 'Hybrid'
        : mode === 'general'
          ? 'General'
          : 'Sources';
  if (mode === 'hybrid') {
    const parts: string[] = [];
    if (sourceCount > 0) parts.push(`${sourceCount} ${sourceCount === 1 ? 'source' : 'sources'}`);
    if (webCount > 0) parts.push(`${webCount} web`);
    if (parts.length > 0) return `${label} · ${parts.join(' · ')}`;
    if (groundingStatus === 'general_fallback') return 'Hybrid · General context';
  }
  if (mode === 'web' && groundingStatus === 'web_no_results') {
    return 'Web · No live results';
  }
  return label;
}
