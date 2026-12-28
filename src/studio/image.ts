export const MAX_BYTES = 8 * 1024 * 1024;
export const MAX_PIXELS = 16_000_000;
export const MAX_EDGE = 1280;

function check(width: number, height: number) {
  if (!width || !height || width > 16384 || height > 16384 || width * height > MAX_PIXELS)
    throw Error('Choose a reference up to 16 megapixels and 16,384 px per side.');
  return { width, height };
}

/** Probe raster dimensions before asking the browser for decoded pixels. */
export function dimensions(input: ArrayBuffer) {
  const d = new DataView(input);
  if (input.byteLength > MAX_BYTES) throw Error('Choose an image up to 8 MiB.');
  if (d.byteLength < 24) throw Error('Incomplete image.');
  if (d.getUint32(0) === 0x89504e47 && d.getUint32(4) === 0x0d0a1a0a && d.getUint32(12) === 0x49484452)
    return check(d.getUint32(16), d.getUint32(20));
  if (d.getUint16(0) === 0xffd8) {
    let i = 2;
    while (i + 8 < d.byteLength && d.getUint8(i) === 255) {
      while (i < d.byteLength && d.getUint8(i) === 255) i++;
      if (i + 8 >= d.byteLength) break;
      const marker = d.getUint8(i++), length = d.getUint16(i);
      if (length < 2 || marker === 0xda || marker === 0xd9) break;
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker))
        return check(d.getUint16(i + 5), d.getUint16(i + 3));
      i += length;
    }
  }
  if (d.byteLength >= 30 && d.getUint32(0) === 0x52494646 && d.getUint32(8) === 0x57454250) {
    const kind = d.getUint32(12);
    if (kind === 0x56503820) return check(d.getUint16(26, true) & 16383, d.getUint16(28, true) & 16383);
    if (kind === 0x5650384c) {
      const v = d.getUint32(21, true);
      return check(1 + (v & 16383), 1 + ((v >>> 14) & 16383));
    }
    if (kind === 0x56503858)
      return check(1 + (d.getUint32(24, true) & 0xffffff), 1 + (d.getUint32(26, true) >>> 8));
  }
  throw Error('Choose a PNG, JPEG or WebP image.');
}

export async function source(blob: Blob, canvas: HTMLCanvasElement, signal: AbortSignal, maxEdge = MAX_EDGE) {
  if (blob.size > MAX_BYTES) throw Error('Choose an image up to 8 MiB.');
  const bytes = await blob.arrayBuffer();
  dimensions(bytes);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  if (signal.aborted) return;
  const bitmap = await createImageBitmap(blob);
  try {
    if (signal.aborted) return;
    const { width, height } = check(bitmap.width, bitmap.height);
    const scale = Math.min(1, maxEdge / Math.max(width, height));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  } finally {
    bitmap.close();
  }
  return Array.from(digest, x => x.toString(16).padStart(2, '0')).join('');
}
