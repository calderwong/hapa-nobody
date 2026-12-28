import { LINEUP_FILE, type Lineup } from '../identity/lineup.ts';
import type { Recipe } from '../identity/recipe.ts';
import type { Plan } from '../identity/shots.ts';

export function filename(name: string) {
  return 'nobody-' + (name.toLowerCase().replace(/[^\p{Letter}\p{Number}]+/gu, '-').replace(/^-|-$/g, '') || 'portrait');
}
export const sequenceName = (i: number) => 'view-' + String(i + 1).padStart(2, '0') + '.png';

export function manifest(r: Recipe, out: Plan, group?: Lineup) {
  const { shots, ...sheet } = out;
  return {
    ...(!group ? { schema: 'hapa-nobody/references@1', identity: r.id, recipe: 'identity.nobody.json' } : {
      schema: 'hapa-nobody/lineup-views@1', recipe: LINEUP_FILE,
      members: group.members.map((m, i) => ({ member: i + 1, id: m.id, name: m.name })),
    }),
    setup: 'setup.nobody-shots.json',
    renderer: 'studio-cpu-v1', sheet: { ...sheet, file: 'sheet.png' },
    frames: shots.map((s, i) => ({
      ...s, file: sequenceName(i), x: i % out.columns * out.scale,
      y: Math.floor(i / out.columns) * (out.scale * 1.25 + out.labelHeight),
      width: out.scale, height: out.scale * 1.25,
    })),
  };
}

// Stored ZIP, classic offsets, fixed file names and date. The entries are
// already PNGs or short JSON documents. No external archiver or URL needed.
const table = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let x = i;
  for (let j = 0; j < 8; j++) x = (x >>> 1) ^ (x & 1 ? 0xedb88320 : 0);
  table[i] = x;
}
export function checksum(data: Uint8Array) {
  let v = 0xffffffff;
  for (let i = 0; i < data.length; i++) v = table[(v ^ data[i]) & 255] ^ (v >>> 8);
  return (v ^ 0xffffffff) >>> 0;
}
export async function zip(files: Map<string, Blob>) {
  const payload: BlobPart[] = [], directory: BlobPart[] = [];
  let offset = 0, size = 0;
  for (const [name, blob] of files) {
    if (!/^[a-z0-9][a-z0-9.-]*$/.test(name) || offset + blob.size > 128 * 1024 * 1024 || files.size > 32)
      throw Error('Reference pack exceeds its size or naming limit.');
    const filename = new TextEncoder().encode(name);
    const crc = checksum(new Uint8Array(await blob.arrayBuffer()));
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(12, 33, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, blob.size, true);
    local.setUint32(22, blob.size, true);
    local.setUint16(26, filename.length, true);
    const central = new DataView(new ArrayBuffer(46));
    central.setUint32(0, 0x02014b50, true);
    central.setUint16(4, 20, true);
    new Uint8Array(central.buffer).set(new Uint8Array(local.buffer, 4), 6);
    central.setUint32(42, offset, true);
    payload.push(local.buffer, filename, blob);
    directory.push(central.buffer, filename);
    offset += 30 + filename.length + blob.size;
    size += 46 + filename.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.size, true);
  end.setUint16(10, files.size, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  return new Blob([...payload, ...directory, end.buffer], { type: 'application/zip' });
}
