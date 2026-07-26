import { describe, expect, it } from 'vitest';
import { parseMarkdown } from '@/utils/import';

describe('Markdown import parser', () => {
  it('parses CRLF frontmatter and JSON-safe metadata', () => {
    const source = [
      '---',
      'title: "C Major: position one"',
      'category: theory',
      'tags: ["和弦", "C Major"]',
      'date: 2026-07-26T12:00:00.000Z',
      '---',
      '',
      '# Content'
    ].join('\r\n');

    expect(parseMarkdown(source)).toEqual({
      title: 'C Major: position one',
      category: 'theory',
      tags: ['和弦', 'C Major'],
      content: '# Content'
    });
  });

  it('uses a first-level heading when frontmatter is absent', () => {
    const note = parseMarkdown('# 每日练习\n\n内容');
    expect(note.title).toBe('每日练习');
    expect(note.category).toBe('practice');
  });
});
