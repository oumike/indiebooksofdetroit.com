import TurndownService from 'turndown';

const IMAGE_FILE = /\.(jpe?g|png|gif|webp|avif)$/i;
const SITE = 'https://indiebooksofdetroit.com';

const clean = (url) => (url ?? '').split(/[?#]/)[0];
const hasClass = (node, cls) => node.classList?.contains(cls) ?? false;
const escapeAlt = (s) => s.replace(/[[\]\\]/g, '\\$&').replace(/\s+/g, ' ').trim();

/**
 * Convert a WordPress (Gutenberg + classic) post body to Markdown.
 *
 * imageMap: every WP image URL a post may reference (original, -scaled, sized) → './local.jpg'
 * audioMap: every audio URL → its public path. An unmapped image or audio file
 * throws, so the importer can never silently drop media.
 */
export function htmlToMarkdown(html, imageMap, audioMap = new Map()) {
  const localImage = (url) => {
    const local = imageMap.get(clean(url));
    if (!local) throw new Error(`No local image for ${clean(url)}`);
    return local;
  };

  /** An <img> as Markdown, wrapped in its link only when that link goes somewhere other than an image file. */
  const imageMd = (img) => {
    const md = `![${escapeAlt(img.getAttribute('alt') ?? '')}](${localImage(img.getAttribute('src'))})`;
    const anchor = img.closest('a');
    const href = clean(anchor?.getAttribute('href'));
    return anchor && href && !IMAGE_FILE.test(href) ? `[${md}](${anchor.getAttribute('href')})` : md;
  };

  const captionOf = (node) => {
    const cap = Array.from(node.childNodes).find((c) => c.nodeName === 'FIGCAPTION') ?? node.querySelector('figcaption');
    const text = cap?.textContent.replace(/\s+/g, ' ').trim();
    return text ? `\n*${text}*` : '';
  };

  const td = new TurndownService({ headingStyle: 'atx', bulletListMarker: '-', emDelimiter: '*', codeBlockStyle: 'fenced' });
  td.remove(['script', 'style', 'button', 'svg', 'noscript']);

  td.addRule('gallery', {
    filter: (n) =>
      (n.nodeName === 'FIGURE' && hasClass(n, 'wp-block-gallery')) ||
      (n.nodeName === 'UL' && (hasClass(n, 'blocks-gallery-grid') || hasClass(n, 'wp-block-gallery'))),
    replacement: (_content, node) => {
      const items = Array.from(node.querySelectorAll('img')).map((img) => {
        const figure = img.closest('figure');
        const caption = figure && figure !== node ? captionOf(figure) : '';
        return imageMd(img) + caption;
      });
      return `\n\n<div class="gallery">\n\n${items.join('\n\n')}\n\n</div>\n\n`;
    },
  });

  td.addRule('imageFigure', {
    filter: (n) => n.nodeName === 'FIGURE' && hasClass(n, 'wp-block-image') && n.querySelector('img'),
    replacement: (_content, node) => `\n\n${imageMd(node.querySelector('img'))}${captionOf(node)}\n\n`,
  });

  td.addRule('embed', {
    filter: (n) => n.nodeName === 'FIGURE' && hasClass(n, 'wp-block-embed'),
    replacement: (_content, node) => {
      const iframe = node.querySelector('iframe');
      const id = iframe?.getAttribute('src')?.match(/youtube\.com\/embed\/([\w-]+)/)?.[1];
      if (!id) throw new Error(`Unsupported embed: ${node.outerHTML.slice(0, 200)}`);
      const title = (iframe.getAttribute('title') ?? 'Video').replace(/"/g, '&quot;');
      return `\n\n<div class="video"><iframe src="https://www.youtube-nocookie.com/embed/${id}" title="${title}" loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>\n\n`;
    },
  });

  td.addRule('audio', {
    filter: 'audio',
    replacement: (_content, node) => {
      const src = clean(node.getAttribute('src') ?? node.querySelector('source')?.getAttribute('src'));
      const local = audioMap.get(src);
      if (!local) throw new Error(`No local audio for ${src}`);
      return `\n\n<audio controls preload="none" src="${local}"></audio>\n\n`;
    },
  });

  td.addRule('image', {
    filter: 'img',
    replacement: (_content, node) => imageMd(node),
  });

  // A link wrapping an image: the image rule already decided whether to keep the link.
  td.addRule('imageLink', {
    filter: (n) => n.nodeName === 'A' && n.querySelector('img'),
    replacement: (content) => content,
  });

  // Same-site links become root-relative so they survive the move.
  const body = html.replace(new RegExp(`href="${SITE}/(?!wp-content/)`, 'g'), 'href="/');
  return `${td.turndown(body).trim()}\n`;
}
