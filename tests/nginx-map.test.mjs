import { describe, expect, test } from 'vitest';
import { toNginxMap } from '../scripts/gen-nginx-map.mjs';

describe('toNginxMap', () => {
  test('one sorted line per entry, quoting a from with spaces', () => {
    expect(toNginxMap([{ from: '/b/', to: '/' }, { from: '/a b/', to: '/x/' }])).toBe('"/a b/" /x/;\n/b/ /;\n');
  });

  test('escapes quotes and backslashes inside a quoted from', () => {
    expect(toNginxMap([{ from: '/say "hi"\\/', to: '/' }])).toBe('"/say \\"hi\\"\\\\/" /;\n');
  });

  test('quotes a from that holds nginx syntax characters', () => {
    expect(toNginxMap([{ from: '/a;b{c}#/', to: '/' }])).toBe('"/a;b{c}#/" /;\n');
  });
});
