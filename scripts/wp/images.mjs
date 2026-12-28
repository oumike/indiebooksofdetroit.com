import sharp from 'sharp';

const MAX_EDGE = 2000;

/**
 * Resize an upload for committing to the repo. sharp drops all metadata
 * (EXIF, GPS, XMP) unless asked to keep it; rotate() bakes the EXIF
 * orientation into the pixels first so nothing ends up sideways.
 */
export async function shrinkImage(input) {
  const { format } = await sharp(input).metadata();
  const pipeline = sharp(input, { animated: format === 'gif' })
    .rotate()
    .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: 'inside', withoutEnlargement: true });

  if (format === 'png') return { data: await pipeline.png({ compressionLevel: 9 }).toBuffer(), ext: '.png' };
  if (format === 'gif') return { data: await pipeline.gif().toBuffer(), ext: '.gif' };
  return { data: await pipeline.jpeg({ quality: 85, mozjpeg: true }).toBuffer(), ext: '.jpg' };
}

const SIZE_SUFFIX = /-(?:\d+x\d+|scaled)(?=\.\w+$)/;
const https = (url) => url.replace(/^http:/, 'https:');

/**
 * Returns url → the file to download for it: the media item's main file
 * (source_url) for any of its variants, whatever the scheme. Posts mix
 * http:// and https:// links to the same upload.
 */
export function mediaSourceLookup(media) {
  const byUrl = new Map();
  for (const m of media) {
    const main = https(m.source_url);
    byUrl.set(main, main);
    for (const size of Object.values(m.media_details?.sizes ?? {})) byUrl.set(https(size.source_url), main);
    if (m.media_details?.original_image) byUrl.set(main.replace(/[^/]+$/, m.media_details.original_image), main);
  }
  return (url) => {
    const u = https(url);
    return byUrl.get(u) ?? byUrl.get(u.replace(SIZE_SUFFIX, '')) ?? u;
  };
}
