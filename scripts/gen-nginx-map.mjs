// Turns src/data/wp-redirects.json into build/redirects.map, the body of the
// nginx `map $uri $wp_redirect { … }` block in nginx.conf.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const NEEDS_QUOTES = /[\s;{}"'#\\]/;
const quote = (s) => (NEEDS_QUOTES.test(s) ? `"${s.replace(/[\\"]/g, '\\$&')}"` : s);

/** One sorted `<from> <to>;` line per redirect. */
export function toNginxMap(entries) {
  return entries
    .map(({ from, to }) => `${quote(from)} ${quote(to)};\n`)
    .sort()
    .join('');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = new URL('../', import.meta.url);
  const entries = JSON.parse(readFileSync(new URL('src/data/wp-redirects.json', root), 'utf8'));
  mkdirSync(new URL('build/', root), { recursive: true });
  writeFileSync(new URL('build/redirects.map', root), toNginxMap(entries));
  console.log(`build/redirects.map: ${entries.length} redirects`);
}
