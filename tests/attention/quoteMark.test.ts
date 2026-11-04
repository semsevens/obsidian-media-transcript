import { describe, expect, it } from 'vitest';
import { quoteMark, parseMarkFragment, markFragment } from '../../src/modules/attention/store/quoteMark';
import { Annotation, Anchor } from '../../src/modules/attention/model';

const link = (path: string, subpath: string, alias: string) => `[[${path}${subpath}|${alias}]]`;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const mark = (anchor: Anchor, id = 'k3j9a8'): Annotation =>
  ({ id, anchor, hits: ['2026-11-01T00:00:00Z'], body: null, reviewed: [] });
const ctx = { prefix: '', suffix: '' };

describe('quoteMark', () => {
  it('links a PDF passage to its selection, as PDF++ does', () => {
    const q = quoteMark(mark({ kind: 'pdf', quote: '一段话', ...ctx, spans: [{ page: 3, selection: [10, 2, 12, 5] }] }),
      { targetPath: 'books/x.pdf', link, clock });
    expect(q.link).toBe('[[books/x.pdf#page=3&selection=10,2,12,5|x, p.3]]');
    expect(q.quote).toBe('> [!quote] [[books/x.pdf#page=3&selection=10,2,12,5|x, p.3]]\n> 一段话');
  });

  it('embeds a PDF region as its crop', () => {
    const q = quoteMark(mark({ kind: 'pdf', quote: '', ...ctx, spans: [], region: { page: 2, rect: [10.4, 20.6, 300, 400] } }),
      { targetPath: 'x.pdf', link, clock });
    expect(q.quote).toBe('![[x.pdf#page=2&rect=10,21,300,400|x, p.2]]');
    expect(q.link).toBe('[[x.pdf#page=2&rect=10,21,300,400|x, p.2]]');
  });

  it('links a transcript mark to its line as a time range', () => {
    const q = quoteMark(mark({ kind: 'transcript', quote: '说的话', ...ctx, track: 't.json', seg: 4, start: 83.4, charStart: 0, charEnd: 3 }),
      { targetPath: 'a/talk.vibevoice-4bit.json', link, clock, segmentEnd: 96.2, title: 'talk' });
    expect(q.link).toBe('[[a/talk.vibevoice-4bit.json#t=83,97|talk · 1:23–1:37]]');
    expect(q.quote.split('\n')[1]).toBe('> 说的话');
  });

  it('links a note mark by its id, and quotes a picture as its embed', () => {
    const q = quoteMark(mark({ kind: 'markdown', quote: '![[fig.png]]', ...ctx, from: 0, to: 12 }),
      { targetPath: 'notes/读书.md', link, clock });
    expect(q.link).toBe('[[notes/读书.md#at=k3j9a8|读书]]');
    expect(q.quote).toBe('> [!quote] [[notes/读书.md#at=k3j9a8|读书]]\n> ![[fig.png]]');
  });

  it('reads the fragment back', () => {
    expect(parseMarkFragment(markFragment('k3j9a8'))).toBe('k3j9a8');
    expect(parseMarkFragment('#at=k3j9a8')).toBe('k3j9a8');
    expect(parseMarkFragment('#Heading')).toBeNull();
    expect(parseMarkFragment('')).toBeNull();
  });
});
