import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { calendarDays } from '../../pages/CalendarPage';
import { readBoard } from '../../pages/CanvasPage';
import { Failure, localDay, localInput } from './Status';

describe('Calendar boundaries', () => {
  it('builds complete Monday-based weeks across leap-year month boundaries', () => {
    const days = calendarDays(new Date(2024, 1, 29), 'Month');
    expect(days).toHaveLength(42);
    expect(days[0].getDay()).toBe(1);
    expect(days.some((date) => localDay(date) === '2024-02-29')).toBe(true);
    const week = calendarDays(new Date(2024, 2, 3), 'Week');
    expect(week).toHaveLength(7);
    expect(localDay(week[0])).toBe('2024-02-26');
    expect(localDay(week[6])).toBe('2024-03-03');
  });

  it('round-trips local date inputs without moving the selected day', () => {
    const date = new Date(2027, 3, 20, 13, 45);
    expect(localInput(date.toISOString())).toBe('2027-04-20T13:45');
    expect(localInput('unavailable')).toBe('');
  });
});

describe('Canvas persistence', () => {
  it('preserves node metadata and retains only edges with existing destinations', () => {
    const board = readBoard({
      nodes_json: [
        {
          id: 'a',
          x: 12,
          y: 33,
          text: '<script>hello</script>',
          color: 'custom',
        },
        { id: 'b', x: 'invalid', y: null, text: 'Second' },
      ],
      edges_json: [
        { id: 'ab', from: 'a', to: 'b' },
        { id: 'missing', from: 'a', to: 'other' },
      ],
    });
    expect(board.nodes[0]).toMatchObject({
      x: 12,
      y: 33,
      color: 'custom',
      text: '<script>hello</script>',
    });
    expect(Number.isFinite(board.nodes[1].x)).toBe(true);
    expect(board.edges.map((edge) => edge.id)).toEqual(['ab']);
  });
});

describe('Recovery states', () => {
  it('escapes upstream error messages and leaves an actionable retry', () => {
    const html = renderToStaticMarkup(
      <Failure error="<img src=x>" retry={() => {}} />,
    );
    expect(html).toContain('role="alert"');
    expect(html).toContain('&lt;img src=x&gt;');
    expect(html).toContain('Retry');
    expect(html).not.toContain('<img');
  });
});
