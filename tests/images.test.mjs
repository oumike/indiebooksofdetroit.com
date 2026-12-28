import sharp from 'sharp';
import { describe, expect, test } from 'vitest';
import { shrinkImage } from '../scripts/wp/images.mjs';

async function jpegWithExif(width, height) {
  return sharp({ create: { width, height, channels: 3, background: '#888' } })
    .jpeg()
    .withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '42/1 20/1 0/1' } })
    .withMetadata({ orientation: 6 })
    .toBuffer();
}

test('fixture really carries orientation 6 and EXIF', async () => {
  const meta = await sharp(await jpegWithExif(30, 10)).metadata();
  expect(meta.orientation).toBe(6);
  expect(meta.exif).toBeDefined();
});

describe('shrinkImage', () => {
  test('caps the long edge at 2000 px and strips all metadata including GPS', async () => {
    const out = await shrinkImage(await jpegWithExif(3000, 1000));
    const meta = await sharp(out.data).metadata();
    expect(out.ext).toBe('.jpg');
    expect(Math.max(meta.width, meta.height)).toBe(2000);
    expect(meta.exif).toBeUndefined();
    expect(meta.orientation).toBeUndefined();
  });

  test('applies EXIF orientation so a rotated photo stays upright', async () => {
    const out = await shrinkImage(await jpegWithExif(3000, 1000));
    const meta = await sharp(out.data).metadata();
    // Orientation 6 = rotate 90°, so a 3000x1000 landscape becomes portrait.
    expect(meta.height).toBeGreaterThan(meta.width);
  });

  test('does not enlarge small images', async () => {
    const small = await sharp({ create: { width: 800, height: 600, channels: 3, background: '#888' } }).jpeg().toBuffer();
    const meta = await sharp((await shrinkImage(small)).data).metadata();
    expect(meta.width).toBe(800);
  });

  test('keeps PNG as PNG', async () => {
    const png = await sharp({ create: { width: 10, height: 10, channels: 4, background: '#0000' } }).png().toBuffer();
    expect((await shrinkImage(png)).ext).toBe('.png');
  });
});
