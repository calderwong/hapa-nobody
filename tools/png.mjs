import { crc32, deflateSync } from 'node:zlib';

function chunk(type, data) {
  const bytes = Buffer.alloc(data.length + 12);
  bytes.writeUInt32BE(data.length);
  bytes.write(type, 4, 'ascii');
  bytes.set(data, 8);
  bytes.writeUInt32BE(crc32(bytes.subarray(4, -4)), bytes.length - 4);
  return bytes;
}

// Lossless, unpremultiplied 8-bit RGBA. No external image, browser or native package.
export function png({ width, height, data }) {
  if (width * height * 4 !== data.length) throw Error('Bad pixel buffer');
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0); header.writeUInt32BE(height, 4);
  header[8] = 8; header[9] = 6;
  const row = width * 4, scanlines = Buffer.alloc(height * (row + 1));
  for (let i = 0; i < height; i++) scanlines.set(data.subarray(i * row, (i + 1) * row), i * (row + 1) + 1);
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), chunk('IHDR', header),
    chunk('IDAT', deflateSync(scanlines)), chunk('IEND', Buffer.alloc(0))]);
}
