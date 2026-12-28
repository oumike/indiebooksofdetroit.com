import { normalizeTag } from '../../src/lib/tags.ts';
import { tagUrl } from '../../src/lib/urls.ts';

const pathOf = (url) => new URL(url).pathname;

/**
 * Every URL WordPress ever served for each upload (the original, the -scaled
 * copy and each resized variant) → the post that shows it, or `/`.
 *
 * `shownIn` maps a media id to the post URLs whose body or cover uses it. Most
 * WordPress photos are not attached to any post (`post: 0`), so the attachment
 * alone would send them home. The attached post wins when it is one of the
 * posts showing the photo; otherwise the first post showing it does.
 */
export function buildUploadRedirects(media, postUrlById, shownIn = new Map()) {
  const out = [];
  for (const m of media) {
    const attached = postUrlById.get(m.post);
    const users = shownIn.get(m.id) ?? [];
    const to = (users.includes(attached) ? attached : users[0]) ?? attached ?? '/';
    const paths = new Set([pathOf(m.source_url)]);
    const details = m.media_details ?? {};
    for (const size of Object.values(details.sizes ?? {})) {
      if (size?.source_url) paths.add(pathOf(size.source_url));
    }
    if (details.original_image) {
      const dir = pathOf(m.source_url).replace(/[^/]+$/, '');
      paths.add(dir + details.original_image);
    }
    // The attachment page (<post>/<photo>/); unattached ones are /?attachment_id=N, i.e. the home page.
    if (m.link && pathOf(m.link) !== '/') paths.add(pathOf(m.link));
    for (const from of paths) out.push({ from, to });
  }
  return out;
}

/** Old /tag/<wp-slug>/ → the merged tag page (or / if the tag was dropped). Unchanged slugs need no redirect. */
export function buildTagRedirects(wpTags) {
  const out = [];
  for (const t of wpTags) {
    const from = `/tag/${t.slug}/`;
    const name = normalizeTag(t.name);
    const to = name === null ? '/' : tagUrl(name);
    if (to !== from) out.push({ from, to });
  }
  return out;
}
