import { photoQuality } from './photo-quality';

/** A card-sized checkerboard: sharp edges, mid luminance. */
function checkerboard(width: number, height: number, dark: number, light: number, cell = 8) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d')!;
  for (let y = 0; y < height; y += cell) {
    for (let x = 0; x < width; x += cell) {
      const value = (x / cell + y / cell) % 2 === 0 ? dark : light;
      context.fillStyle = `rgb(${value},${value},${value})`;
      context.fillRect(x, y, cell, cell);
    }
  }
  return canvas;
}

function blurred(source: HTMLCanvasElement, radius: number) {
  const canvas = document.createElement('canvas');
  canvas.width = source.width;
  canvas.height = source.height;
  const context = canvas.getContext('2d')!;
  context.filter = `blur(${radius}px)`;
  context.drawImage(source, 0, 0);
  return canvas;
}

describe('photoQuality', () => {
  it('a large, sharp, well-lit photo has no warnings', async () => {
    const bitmap = await createImageBitmap(checkerboard(1600, 1010, 60, 200));
    expect(photoQuality(bitmap)).toEqual([]);
    bitmap.close();
  });

  it('warns when the shorter edge is under 800 px', () => {
    expect(photoQuality(checkerboard(1200, 760, 60, 200))).toEqual(['small']);
  });

  it('warns when the photo is blurred', () => {
    expect(photoQuality(blurred(checkerboard(1600, 1010, 60, 200), 24))).toEqual(['blurry']);
  });

  it('warns when the photo is too dark', () => {
    expect(photoQuality(checkerboard(1600, 1010, 0, 60))).toEqual(['dark']);
  });

  it('warns when the photo is too bright', () => {
    expect(photoQuality(checkerboard(1600, 1010, 190, 255))).toEqual(['bright']);
  });

  it('reports every problem at once', () => {
    expect(photoQuality(blurred(checkerboard(600, 380, 0, 40), 24))).toEqual([
      'small',
      'blurry',
      'dark',
    ]);
  });
});
