import { describe, expect, it } from 'vitest';
import { compressImageToFile, computeScaledSize } from './imageUpload';

describe('imageUpload helpers', () => {
  it('scales down images wider than maxWidth while preserving aspect ratio', () => {
    expect(computeScaledSize(1800, 1200, 900)).toEqual({ width: 900, height: 600 });
  });

  it('keeps images smaller than or equal to maxWidth unchanged', () => {
    expect(computeScaledSize(640, 400, 900)).toEqual({ width: 640, height: 400 });
  });

  it('rejects non-image files in compressImageToFile', async () => {
    const textFile = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    await expect(compressImageToFile(textFile)).rejects.toThrow('bukan gambar');
  });
});
