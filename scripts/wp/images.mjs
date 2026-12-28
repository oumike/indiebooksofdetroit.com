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
