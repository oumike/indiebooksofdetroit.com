import { describe, expect, test } from 'vitest';
import { buildTagRedirects, buildUploadRedirects } from '../scripts/wp/redirects.mjs';

const U = 'https://indiebooksofdetroit.com/wp-content/uploads/2025/04/';
const vons = '/2025/04/30/vons-book-shop/';

describe('buildUploadRedirects', () => {
  test('original, scaled and every WP size point at the parent post', () => {
    const media = [{
      id: 1, post: 10, source_url: `${U}IMG_1-scaled.jpg`,
      media_details: { original_image: 'IMG_1.jpg', sizes: { large: { source_url: `${U}IMG_1-1024x766.jpg` } } },
    }];
    const out = buildUploadRedirects(media, new Map([[10, vons]]));
    expect(out).toEqual(expect.arrayContaining([
      { from: '/wp-content/uploads/2025/04/IMG_1-scaled.jpg', to: vons },
      { from: '/wp-content/uploads/2025/04/IMG_1-1024x766.jpg', to: vons },
      { from: '/wp-content/uploads/2025/04/IMG_1.jpg', to: vons },
    ]));
    expect(out).toHaveLength(3);
  });

  test('media not attached to a post points at the home page', () => {
    const out = buildUploadRedirects([{ id: 2, post: 0, source_url: `${U}x.jpg`, media_details: {} }], new Map());
    expect(out).toEqual([{ from: '/wp-content/uploads/2025/04/x.jpg', to: '/' }]);
  });

  test('an attachment page under its post points at the post', () => {
    const out = buildUploadRedirects([{
      id: 4, post: 10, source_url: `${U}P1.jpg`, media_details: {},
      link: 'https://indiebooksofdetroit.com/2025/04/30/vons-book-shop/p1/',
    }], new Map([[10, vons]]));
    expect(out).toContainEqual({ from: '/2025/04/30/vons-book-shop/p1/', to: vons });
  });

  test('an unattached ?attachment_id= link adds no redirect from the home page to itself', () => {
    const out = buildUploadRedirects([{
      id: 5, post: 0, source_url: `${U}z.jpg`, media_details: {}, link: 'https://indiebooksofdetroit.com/?attachment_id=5',
    }], new Map());
    expect(out).toEqual([{ from: '/wp-content/uploads/2025/04/z.jpg', to: '/' }]);
  });

  test('an unattached photo that a post shows points at that post, attachment page included', () => {
    const out = buildUploadRedirects([{
      id: 6, post: 0, source_url: `${U}AisleWay.jpg`,
      media_details: { sizes: { large: { source_url: `${U}AisleWay-1024x766.jpg` } } },
      link: 'https://indiebooksofdetroit.com/aisleway/',
    }], new Map(), new Map([[6, [vons]]]));
    expect(out).toEqual(expect.arrayContaining([
      { from: '/wp-content/uploads/2025/04/AisleWay.jpg', to: vons },
      { from: '/wp-content/uploads/2025/04/AisleWay-1024x766.jpg', to: vons },
      { from: '/aisleway/', to: vons },
    ]));
  });

  test('a photo attached to one post but shown only in another points at the one that shows it', () => {
    const other = '/2024/09/17/road-less-traveled/';
    const out = buildUploadRedirects([{ id: 7, post: 10, source_url: `${U}w.jpg`, media_details: {} }],
      new Map([[10, vons]]), new Map([[7, [other]]]));
    expect(out[0].to).toBe(other);
  });

  test('a photo shown in several posts prefers the post it is attached to', () => {
    const other = '/2024/09/17/road-less-traveled/';
    const out = buildUploadRedirects([{ id: 8, post: 10, source_url: `${U}v.jpg`, media_details: {} }],
      new Map([[10, vons]]), new Map([[8, [other, vons]]]));
    expect(out[0].to).toBe(vons);
  });

  test('media attached to a post that was not imported points at the home page', () => {
    const out = buildUploadRedirects([{ id: 3, post: 999, source_url: `${U}y.jpg`, media_details: {} }], new Map());
    expect(out[0].to).toBe('/');
  });
});

describe('buildTagRedirects', () => {
  test('old tag slugs point at the merged tag page', () => {
    expect(buildTagRedirects([{ slug: 'booksandmortar', name: 'booksandmortar' }])).toEqual([
      { from: '/tag/booksandmortar/', to: '/tag/books-and-mortar/' },
    ]);
  });

  test('a tag whose slug is unchanged gets no redirect', () => {
    expect(buildTagRedirects([{ slug: 'armada', name: 'armada' }])).toEqual([]);
  });
});
