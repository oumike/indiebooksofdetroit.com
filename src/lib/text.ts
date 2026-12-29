import { decodeHTML } from 'entities';

export function decodeEntities(s: string): string {
  return decodeHTML(s);
}

function stripMarkdown(s: string): string {
  return s
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/[*_`]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** First prose paragraph of a Markdown body, plain text, at most `max` chars plus an ellipsis. */
export function excerpt(markdown: string, max = 160): string {
  const para = markdown
    .split(/\n\s*\n/)
    .map(stripMarkdown)
    .find((p) => p.length > 0) ?? '';
  if (para.length <= max) return para;
  const cut = para.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 0 ? cut.slice(0, lastSpace) : cut).replace(/[\s,;:.]+$/, '')}…`;
}

/** A post's summary: its frontmatter `description`, or else the first paragraph of its body. */
export function postDescription(description: string | undefined, body: string | undefined): string {
  return description ?? excerpt(body ?? '');
}
