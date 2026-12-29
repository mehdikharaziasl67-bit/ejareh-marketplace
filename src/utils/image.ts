/**
 * Standard size for listing images: a uniform 100×80 aspect ratio (5:4)
 * with a minimum resolution, so every listing card renders identically.
 * Uploads that deviate are rejected in the listing wizard (see
 * validateListingImageSize).
 */
export const LISTING_IMAGE_STANDARD = {
  ratioWidth: 100,
  ratioHeight: 80,
  minWidth: 1000,
  minHeight: 800,
  /** Relative tolerance allowed around the standard aspect ratio. */
  ratioTolerance: 0.05,
} as const;

/** Reads the natural pixel dimensions of an image file (EXIF orientation applied). */
export async function readImageDimensions(
  file: File,
): Promise<{ width: number; height: number }> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const size = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return size;
  } catch {
    // Fallback for browsers without createImageBitmap/images-orientation support.
    const url = URL.createObjectURL(file);
    try {
      return await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
        img.onerror = () => reject(new Error('خواندن ابعاد تصویر ناموفق بود.'));
        img.src = url;
      });
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

/**
 * Returns a Persian rejection message when an image does not meet the
 * listing standard (100×80 ratio, minimum 1000×800), or null when valid.
 */
export function validateListingImageSize(
  fileName: string,
  width: number,
  height: number,
): string | null {
  const { ratioWidth, ratioHeight, minWidth, minHeight, ratioTolerance } =
    LISTING_IMAGE_STANDARD;
  const expectedRatio = ratioWidth / ratioHeight;
  const actualRatio = height > 0 ? width / height : 0;
  if (Math.abs(actualRatio - expectedRatio) / expectedRatio > ratioTolerance) {
    return `تصویر «${fileName}» با ابعاد ${width}×${height} پیکسل با نسبت استاندارد 100×80 (5 به 4) مطابقت ندارد و اضافه نشد. لطفاً تصویر را با همین نسبت برش دهید (مثلاً 1250×1000 پیکسل).`;
  }
  if (width < minWidth || height < minHeight) {
    return `تصویر «${fileName}» با ابعاد ${width}×${height} پیکسل کوچک‌تر از حداقل استاندارد (${minWidth}×${minHeight} پیکسل) است و اضافه نشد.`;
  }
  return null;
}

/**
 * Compresses an uploaded image file client-side into a compact JPEG data URL
 * so it can be persisted reliably in PostgreSQL and validated by the server.
 */
export async function compressImageToDataUrl(
  file: File,
  maxDimension = 960,
  quality = 0.78
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('فقط فایل‌های تصویری مجاز هستند.');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('خواندن فایل تصویر ناموفق بود.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('فرمت تصویر پشتیبانی نمی‌شود.'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('پردازش تصویر در مرورگر انجام نشد.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        if (dataUrl.length > 440_000) {
          const smaller = canvas.toDataURL('image/jpeg', 0.58);
          if (smaller.length > 440_000) {
            reject(new Error('حجم تصویر بیش از حد زیاد است. لطفاً عکس سبک‌تری انتخاب کنید.'));
            return;
          }
          resolve(smaller);
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
