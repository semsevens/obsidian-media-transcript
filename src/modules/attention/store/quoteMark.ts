/**
 * A mark, copied as a quote that leads back to it.
 *
 * "Copy details" writes a mark out to be read; this writes it out to be
 * *followed*: pasted into a note or a drawing, its link opens the file at the
 * mark. Each kind of file is linked in the terms its own reader already
 * understands, so the link keeps working wherever it is clicked:
 *
 *   a PDF passage   [[x.pdf#page=3&selection=…|x, p.3]]   PDF++ selects it
 *   a PDF region    ![[x.pdf#page=3&rect=…|x, p.3]]       PDF++ crops it
 *   a recording     [[x.json#t=83,97|x · 1:23–1:37]]      plays the passage
 *   a note          [[x#at=k3j9a8|x]]                     this plugin shows it
 *
 * A note has nothing to point into but headings and block ids, and a block id
 * would mean writing into the note. The mark already has an id that follows
 * its passage through edits, so the link names that.
 */

import { Annotation, pdfPage } from '../model';
import { readable, readablePdf } from '../anchor/cjk';
import { isImageQuote } from '../anchor/imageAnchor';

/** The subpath that names a mark in a note: `#at=<id>`. */
export const MARK_FRAGMENT = 'at';

export function markFragment(id: string): string {
  return `#${MARK_FRAGMENT}=${id}`;
}

/** The mark a subpath names, or null. */
export function parseMarkFragment(subpath: string | undefined | null): string | null {
  const m = /^#?at=([A-Za-z0-9_-]+)$/.exec((subpath ?? '').trim());
  return m ? m[1] : null;
}

export interface QuoteOptions {
  /** Vault path of the file the mark is filed under. */
  targetPath: string;
  /** A link to `path` at `subpath`, shown as `alias` — in the vault's own link style. */
  link: (path: string, subpath: string, alias: string) => string;
  /** For a recording: the end of the line the mark is on, if known. */
  segmentEnd?: number;
  /** For a recording: what it is called (the media's name, not the track's). */
  title?: string;
  /** Seconds → `1:23`. */
  clock: (seconds: number) => string;
}

export interface MarkQuote {
  /** A callout: the link, then the words — for a note. */
  quote: string;
  /** The link alone — for a drawing, or a line of a note. */
  link: string;
}

export function quoteMark(annotation: Annotation, o: QuoteOptions): MarkQuote {
  const { anchor } = annotation;
  const base = baseName(o.targetPath);

  if (anchor.kind === 'pdf') {
    const page = pdfPage(anchor);
    const alias = `${base}, p.${page}`;
    if (anchor.region) {
      const rect = anchor.region.rect.map(v => Math.round(v)).join(',');
      const link = o.link(o.targetPath, `#page=${page}&rect=${rect}`, alias);
      // The region as a picture: PDF++ draws `![[…&rect=…]]` as the crop, and
      // clicking it opens the page there.
      return { quote: `!${link}`, link };
    }
    const span = anchor.spans[0];
    const subpath = span ? `#page=${span.page}&selection=${span.selection.join(',')}` : `#page=${page}`;
    const link = o.link(o.targetPath, subpath, alias);
    return { quote: callout(link, readablePdf(anchor.quote)), link };
  }

  if (anchor.kind === 'transcript') {
    const start = Math.max(0, Math.floor(anchor.start));
    const end = Math.max(start + 1, Math.ceil(o.segmentEnd ?? anchor.start + 1));
    const title = o.title ?? base;
    const link = o.link(o.targetPath, `#t=${start},${end}`, `${title} · ${o.clock(start)}–${o.clock(end)}`);
    return { quote: callout(link, readable(anchor.quote)), link };
  }

  const link = o.link(o.targetPath, markFragment(annotation.id), base);
  // A picture is quoted as itself: its embed, as the note has it.
  const words = isImageQuote(anchor.quote) ? anchor.quote.trim() : readable(anchor.quote);
  return { quote: callout(link, words), link };
}

function callout(link: string, text: string): string {
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(l => l !== '');
  return [`> [!quote] ${link}`, ...lines.map(l => `> ${l}`)].join('\n');
}

/** `a/b/talk.vibevoice-4bit.json` → `talk.vibevoice-4bit`; `a/x.pdf` → `x`. */
function baseName(path: string): string {
  const name = path.split('/').pop() ?? path;
  return name.replace(/\.[^.]+$/, '');
}
