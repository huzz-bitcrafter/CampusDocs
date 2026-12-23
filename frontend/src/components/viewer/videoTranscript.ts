import type { SourceSegment } from '../../types/api';
import { timestamp } from '../sources/sourceRange';

export function citationSegment(transcript: SourceSegment[], page: number) {
  return transcript.find(row => row.segment_kind === 'transcript' && row.sort_order + 1 === page);
}

export function segmentText(rows: SourceSegment[]) {
  return rows.map(row => {
    const start = timestamp(row.start_sec);
    if (row.segment_kind === 'transcript') return `${start} ${row.text}`;
    const heading = `${start}–${timestamp(row.end_sec)} ${row.title ?? ''}`;
    return `${heading}\n${row.summary || row.text}`;
  }).join('\n');
}

function subtitleTime(seconds: number) {
  const ms = Math.round(seconds * 1000);
  const clock = timestamp(ms / 1000);
  return clock.padStart(8, '00:') + ',' + String(ms % 1000).padStart(3, '0');
}

export function subtitles(transcript: SourceSegment[]) {
  return transcript.map((row, i) =>
    `${i + 1}\n${subtitleTime(row.start_sec)} --> ${subtitleTime(row.end_sec)}\n${row.text}\n`
  ).join('\n');
}
