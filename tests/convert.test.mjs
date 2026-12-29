import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { htmlToMarkdown } from '../scripts/wp/convert.mjs';

const U = 'https://indiebooksofdetroit.com/wp-content/uploads/2025/04/';
const imageMap = new Map([
  [`${U}A-scaled.jpg`, './A.jpg'],
  [`${U}A-1024x766.jpg`, './A.jpg'],
  [`${U}B-scaled.jpg`, './B.jpg'],
  [`${U}C.jpg`, './C.jpg'],
  [`${U}D.jpg`, './D.jpg'],
]);

const fixture = (name) => readFileSync(new URL(`./fixtures/${name}.html`, import.meta.url), 'utf8');

/** Map every wp-content upload URL in the html (incl. srcset) to a fake local file. */
function mapAll(html) {
  const m = new Map();
  for (const [url] of html.matchAll(/https?:\/\/indiebooksofdetroit\.com\/wp-content\/uploads\/[^\s"'?]+/g)) {
    m.set(url, `./${url.split('/').pop()}`);
  }
  return m;
}

describe('htmlToMarkdown', () => {
  test('gallery becomes a gallery div with one image per paragraph', () => {
    const html = `<figure class="wp-block-gallery has-nested-images"><figure class="wp-block-image"><a href="${U}A-scaled.jpg"><img src="${U}A-1024x766.jpg" alt="Shelf"></a></figure><figure class="wp-block-image"><img src="${U}B-scaled.jpg" alt=""></figure></figure>`;
    expect(htmlToMarkdown(html, imageMap).trim()).toBe(
      '<div class="gallery">\n\n![Shelf](./A.jpg)\n\n![](./B.jpg)\n\n</div>',
    );
  });

  test('old-style ul.blocks-gallery-grid becomes a gallery div', () => {
    const html = `<figure class="wp-block-gallery"><ul class="blocks-gallery-grid"><li class="blocks-gallery-item"><figure><img src="${U}C.jpg" alt=""></figure></li><li class="blocks-gallery-item"><figure><img src="${U}D.jpg" alt=""></figure></li></ul></figure>`;
    expect(htmlToMarkdown(html, imageMap).trim()).toBe(
      '<div class="gallery">\n\n![](./C.jpg)\n\n![](./D.jpg)\n\n</div>',
    );
  });

  test('standalone image keeps its caption as an italic line', () => {
    const html = `<figure class="wp-block-image"><img src="${U}C.jpg" alt="Front"><figcaption>The front door</figcaption></figure>`;
    expect(htmlToMarkdown(html, imageMap).trim()).toBe('![Front](./C.jpg)\n*The front door*');
  });

  test('image linking to another site stays a link', () => {
    const html = `<p><a href="https://example.com"><img src="${U}D.jpg" alt="Sign"></a></p>`;
    expect(htmlToMarkdown(html, imageMap).trim()).toBe('[![Sign](./D.jpg)](https://example.com)');
  });

  test('image linking to its own upload loses the link', () => {
    const html = `<figure class="wp-block-image"><a href="${U}A-scaled.jpg"><img src="${U}A-1024x766.jpg" alt=""></a></figure>`;
    expect(htmlToMarkdown(html, imageMap).trim()).toBe('![](./A.jpg)');
  });

  test('unmapped upload image throws so the importer cannot silently lose a photo', () => {
    expect(() => htmlToMarkdown(`<img src="${U}missing.jpg">`, imageMap)).toThrow(/missing\.jpg/);
  });

  test('YouTube embed becomes a privacy-enhanced iframe', () => {
    const md = htmlToMarkdown(fixture('john-king-detroit'), mapAll(fixture('john-king-detroit')));
    expect(md).toMatch(/<iframe src="https:\/\/www\.youtube-nocookie\.com\/embed\/1AxmCoDGSKs"[^>]*><\/iframe>/);
    expect(md).toContain('<div class="gallery">');
  });

  test('a classic [gallery] shortcode becomes a gallery div, dropping file and attachment-page links', () => {
    const html = `<div id='gallery-7' class='gallery galleryid-49 gallery-columns-3 gallery-size-thumbnail'><figure class='gallery-item'>
      <div class='gallery-icon landscape'><a href='${U}E.jpg'><img src="${U}E-150x150.jpg" alt="" /></a></div>
      <figcaption class='wp-caption-text gallery-caption' id='gallery-7-68'>
        Front of the store.
      </figcaption></figure><figure class='gallery-item'>
      <div class='gallery-icon landscape'><a href='https://indiebooksofdetroit.com/2018/08/07/squirreled-away-books/f/'><img src="${U}F-150x150.jpg" alt="" /></a></div></figure></div>`;
    expect(htmlToMarkdown(html, mapAll(html))).toBe(
      '<div class="gallery">\n\n![](./E-150x150.jpg)\n*Front of the store.*\n\n![](./F-150x150.jpg)\n\n</div>\n',
    );
  });

  test('a photo linked to its own WordPress attachment page loses the link, on http or https', () => {
    const img = 'https://indiebooksofdetroit.com/wp-content/uploads/2018/08/P8040053-1024x768.jpg';
    for (const scheme of ['https', 'http']) {
      const html = `<p><a href="${scheme}://indiebooksofdetroit.com/2018/08/07/squirreled-away-books/p8040053/"><img src="${img}" alt=""></a></p>`;
      expect(htmlToMarkdown(html, mapAll(html))).toBe('![](./P8040053-1024x768.jpg)\n');
    }
  });

  test('same-site text links become root-relative on http too', () => {
    const md = htmlToMarkdown('<p>See <a href="http://indiebooksofdetroit.com/2021/06/27/betties-pages/">this</a>.</p>', new Map());
    expect(md).toBe('See [this](/2021/06/27/betties-pages/).\n');
  });

  test('audio players and their MP3 links are dropped, with IE shim removed', () => {
    const md = htmlToMarkdown(fixture('prosperos-books-and-media'), mapAll(fixture('prosperos-books-and-media')));
    expect(md).not.toMatch(/audio|mp3|script|createElement|sumat\.org/i);
  });

  test('text introducing the removed interviews is dropped too', () => {
    const prosperos = htmlToMarkdown(fixture('prosperos-books-and-media'), mapAll(fixture('prosperos-books-and-media')));
    expect(prosperos).not.toMatch(/interview|cojoradio/i);
    expect(prosperos).toContain('find more about this bookstore');

    const readItAgain = htmlToMarkdown(
      '<p>Read It Again Books has been a mainstay.&nbsp; The following is a two part interview (big thanks to Anthony Cojocari who edited them for me) I conducted with the owner as well as some photos.&nbsp; Enjoy!</p>\n<p>Part 1:</p>\n<p>Part 2:</p>\n<p>After.</p>',
      new Map(),
    );
    expect(readItAgain).toBe('Read It Again Books has been a mainstay.\n\nAfter.\n');
  });

  test('columns and group wrappers are flattened, keeping their images', () => {
    const html = fixture('betties-pages');
    const md = htmlToMarkdown(html, mapAll(html));
    expect(md).not.toMatch(/<div class="wp-block|flex-basis/);
    expect(md).toMatch(/!\[[^\]]*\]\(\.\/P6250094-scaled\.jpg\)/);
  });

  test('a full real post leaves no WordPress markup behind', () => {
    for (const name of ['vons-book-shop', 'john-king-detroit', 'betties-pages']) {
      const md = htmlToMarkdown(fixture(name), mapAll(fixture(name)));
      expect(md, name).not.toMatch(/<figure|wp-block|wp-content\/uploads|<button|<svg|data-wp-/);
    }
  });
});
