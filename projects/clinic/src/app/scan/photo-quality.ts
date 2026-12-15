/** A reason a card photo may read badly. Shown under the preview; it never blocks sending. */
export type PhotoWarning = 'small' | 'blurry' | 'dark' | 'bright';

/** An image that can be drawn on a canvas and has a size (ImageBitmap, canvas, image). */
export type PhotoSource = CanvasImageSource & { readonly width: number; readonly height: number };

/** Below this shorter edge (px) the card text is too small to read. */
export const MIN_SHORT_EDGE = 800;
/** The sharpness check runs on a grey copy at most this long, so the threshold is size-independent. */
export const CHECK_EDGE = 640;
/** Laplacian variance below this: no sharp edges, the photo is blurred or shaken. */
export const BLUR_THRESHOLD = 50;
/** Mean luminance (0–255) below this is too dark, above `BRIGHT_LUMINANCE` too bright or glare. */
export const DARK_LUMINANCE = 50;
export const BRIGHT_LUMINANCE = 210;

/**
 * Checks a photo before it is sent: size, sharpness and exposure. Works on a grey downscale in
 * memory only; the image is never stored or logged.
 */
export function photoQuality(image: PhotoSource): PhotoWarning[] {
  const warnings: PhotoWarning[] = [];
  if (Math.min(image.width, image.height) < MIN_SHORT_EDGE) {
    warnings.push('small');
  }
  const grey = greyDownscale(image);
  if (!grey) {
    return warnings;
  }
  if (laplacianVariance(grey) < BLUR_THRESHOLD) {
    warnings.push('blurry');
  }
  const mean = meanOf(grey.pixels);
  if (mean < DARK_LUMINANCE) {
    warnings.push('dark');
  } else if (mean > BRIGHT_LUMINANCE) {
    warnings.push('bright');
  }
  return warnings;
}

interface Grey {
  pixels: Float32Array;
  width: number;
  height: number;
}

function greyDownscale(image: PhotoSource): Grey | null {
  if (!image.width || !image.height) {
    return null;
  }
  const scale = Math.min(1, CHECK_EDGE / Math.max(image.width, image.height));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) {
    return null;
  }
  context.drawImage(image, 0, 0, width, height);
  const rgba = context.getImageData(0, 0, width, height).data;
  const pixels = new Float32Array(width * height);
  for (let i = 0; i < pixels.length; i++) {
    pixels[i] = 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2];
  }
  return { pixels, width, height };
}

/** Variance of the 4-neighbour Laplacian; too small an image to measure counts as sharp. */
function laplacianVariance({ pixels, width, height }: Grey): number {
  if (width < 3 || height < 3) {
    return Number.POSITIVE_INFINITY;
  }
  let sum = 0;
  let sumSquares = 0;
  let count = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const value =
        4 * pixels[i] - pixels[i - 1] - pixels[i + 1] - pixels[i - width] - pixels[i + width];
      sum += value;
      sumSquares += value * value;
      count++;
    }
  }
  const mean = sum / count;
  return sumSquares / count - mean * mean;
}

function meanOf(pixels: Float32Array): number {
  let sum = 0;
  for (const value of pixels) {
    sum += value;
  }
  return sum / pixels.length;
}
