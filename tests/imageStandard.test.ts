import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  LISTING_IMAGE_STANDARD,
  validateListingImageSize,
} from '../src/utils/image.ts';

describe('LISTING_IMAGE_STANDARD', () => {
  it('locks the 100x80 ratio with a 1000x800 minimum', () => {
    assert.equal(LISTING_IMAGE_STANDARD.ratioWidth, 100);
    assert.equal(LISTING_IMAGE_STANDARD.ratioHeight, 80);
    assert.equal(LISTING_IMAGE_STANDARD.minWidth, 1000);
    assert.equal(LISTING_IMAGE_STANDARD.minHeight, 800);
  });
});

describe('validateListingImageSize', () => {
  it('accepts exact-standard and recommended sizes', () => {
    assert.equal(validateListingImageSize('a.jpg', 1000, 800), null);
    assert.equal(validateListingImageSize('a.jpg', 1250, 1000), null);
    assert.equal(validateListingImageSize('a.jpg', 2000, 1600), null);
  });

  it('accepts sizes within the 5% ratio tolerance', () => {
    // 1200x1000 -> ratio 1.20 vs 1.25 (4% off)
    assert.equal(validateListingImageSize('a.jpg', 1200, 1000), null);
  });

  it('rejects non-standard ratios (16:9, 4:3, portrait) naming the file', () => {
    for (const [w, h] of [
      [1600, 900],
      [1600, 1200],
      [800, 1000],
      [1080, 1920],
    ]) {
      const message = validateListingImageSize('photo.jpg', w, h);
      assert.ok(message, `${w}x${h} must be rejected`);
      assert.match(message as string, /photo\.jpg/);
      assert.match(message as string, /100×80/);
    }
  });

  it('rejects correct-ratio images below the minimum resolution', () => {
    const message = validateListingImageSize('small.jpg', 800, 640);
    assert.ok(message);
    assert.match(message as string, /small\.jpg/);
    assert.match(message as string, /1000×800/);
  });

  it('rejects degenerate dimensions instead of dividing by zero', () => {
    assert.ok(validateListingImageSize('zero.jpg', 1000, 0));
  });
});
