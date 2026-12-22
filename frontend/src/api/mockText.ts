import type { DocumentPageContent } from '../types/api';

/** Mirror the local page boundaries used by the server for TXT and Markdown. */
export function textPages(bytes: ArrayBuffer, id: string, filename: string): DocumentPageContent[] {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/\r\n?/g, '\n');
  if (/[\u0000-\u0008\u000b\u000e-\u001f\u007f-\u009f]/.test(text)) throw new Error('Binary data');
  const pages: string[] = [];
  for (const section of text.split('\f')) {
    let chunk: string[] = [];
    // Iterating strings keeps astral characters together when a page wraps.
    for (const char of section) {
      if (chunk.length === 4000) {
        let end = 4000;
        for (const separator of ['\n\n', '\n', ' ']) {
          const tail = chunk.slice(2000).join('');
          const index = tail.lastIndexOf(separator);
          if (index !== -1) {
            end = 2000 + Array.from(tail.slice(0, index)).length + separator.length;
            break;
          }
        }
        const content = chunk.slice(0, end).join('').trim();
        if (content) pages.push(content);
        chunk = chunk.slice(end);
      }
      chunk.push(char);
    }
    const content = chunk.join('').trim();
    if (content) pages.push(content);
  }
  return pages.map((content, index) => ({
    document_id: id, file_name: filename, page_number: index + 1,
    total_pages: pages.length, course_header: filename, section_title: 'Page ' + (index + 1),
    cleaned_text: content, quality_flag: 'ok',
    paragraphs: content.split(/\n\s*\n/).map((text, n) => ({ id: id + '_p' + (index + 1) + '_' + n, text })),
  }));
}
