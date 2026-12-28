import { FPS } from '../motion/take.ts';
import { checksum } from './pack.ts';
import type { Picture } from './render.ts';
import { imageBlob } from './ui.ts';

type Chunk = Uint8Array<ArrayBuffer>;
const octets = (...bytes: number[]) => Uint8Array.from(bytes);
const word = (value: number) => octets(value >> 24, value >> 16, value >> 8, value);
const ascii = (text: string) => new TextEncoder().encode(text);
const limit = 64 * 1024 * 1024;
export type Writer = {
  add: (picture: Picture, index: number) => Promise<void>;
  finish: () => Promise<Blob>;
  close: () => void;
};

// One silent, fixed-rate track. One cluster covers the entire 4–12 second
// take. VP8 in realtime mode has no reordered frames. Timestamps are in ms.
function element(id: number, ...parts: BlobPart[]) {
  const data = new Blob(parts);
  if (data.size > limit) throw Error('The take exceeded 64 MiB.');
  const first = id <= 255 ? 3 : id <= 65535 ? 2 : id <= 0xffffff ? 1 : 0;
  return new Blob([word(id).slice(first), word(0x10000000 + data.size), data]);
}
export async function videoWriter(width: number, height: number, frames: number): Promise<Writer> {
  const config: VideoEncoderConfig = { codec: 'vp8', width, height, framerate: FPS,
    bitrate: 2_600_000, latencyMode: 'realtime', hardwareAcceleration: 'prefer-software' };
  if (!globalThis.VideoEncoder || !(await VideoEncoder.isConfigSupported(config)).supported)
    throw Error('VP8 encoding is unavailable in this browser. Choose Animated PNG.');
  const blocks: Blob[] = [];
  let bytes = 0, error: Error | undefined;
  const encoder = new VideoEncoder({
    output(chunk) {
      bytes += chunk.byteLength;
      if (bytes > limit) { error = Error('The take exceeded 64 MiB.'); return; }
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      const ms = Math.round(chunk.timestamp / 1000);
      blocks.push(element(0xa3, octets(0x81, ms >> 8, ms, chunk.type === 'key' ? 0x80 : 0), data));
    },
    error(e) { error = e; },
  });
  encoder.configure(config);
  return {
    async add(frame, i) {
      if (error) throw error;
      const video = new VideoFrame(frame.data, {format:'RGBA', codedWidth:width, codedHeight:height,
        timestamp: Math.round(1e6*i/FPS), duration: Math.round(1e6/FPS) });
      try { encoder.encode(video, { keyFrame: i % (2*FPS) === 0 }); }
      finally { video.close(); }
      if (encoder.encodeQueueSize >= 4) await encoder.flush();
    },
    async finish() {
      await encoder.flush();
      if (error) throw error;
      if (blocks.length !== frames) throw Error('Missing encoded frames. Try Animated PNG.');
      const ebml = element(0x1a45dfa3, element(0x4286, octets(1)), element(0x42f7,octets(1)),
        element(0x42f2,octets(4)), element(0x42f3,octets(8)), element(0x4282,ascii('webm')),
        element(0x4287,octets(2)), element(0x4285,octets(2)));
      const duration = new DataView(new ArrayBuffer(8));
      duration.setFloat64(0, frames * 1000 / FPS);
      const app = ascii('Hapa Nobody / Ediz Ege Mercan');
      const info = element(0x1549a966, element(0x2ad7b1,word(1000000)), element(0x4489,duration.buffer),
        element(0x4d80,app), element(0x5741,app));
      const track = element(0x1654ae6b, element(0xae, element(0xd7, octets(1)), element(0x73c5,octets(1)),
        element(0x83,octets(1)),element(0x86,ascii('V_VP8')),element(0x23e383, word(Math.round(1e9/FPS))),
        element(0xe0,element(0xb0,word(width)),element(0xba,word(height)))));
      const cluster = element(0x1f43b675, element(0xe7,octets(0)), ...blocks);
      return new Blob([ebml, element(0x18538067, info, track, cluster)], {type:'video/webm'});
    },
    close() { if (encoder.state !== 'closed') encoder.close(); blocks.length = 0; },
  };
}

// Lossless alternative. Reuse the browser's PNG encoder and keep only the
// compressed data. A 64 MiB ceiling prevents an unbounded sequence in RAM.
function pngPart(type: string, bytes: Chunk) {
  const record = new Uint8Array(4 + bytes.length);
  record.set(ascii(type)); record.set(bytes, 4);
  return new Blob([word(bytes.length), record, word(checksum(record))]);
}
export function animatedPng(frames: number): Writer {
  const parts: BlobPart[] = [];
  let size = 0, sequence = 0, done = 0;
  return {
    async add(picture, index) {
      const png = new Uint8Array(await (await imageBlob(picture)).arrayBuffer());
      size += png.length;
      if (size > limit) throw Error('The take exceeded 64 MiB. Choose a shorter duration or WebM.');
      const v = new DataView(png.buffer);
      if (v.getUint32(0) !== 0x89504e47 || png[25] !== 6 || png[24] !== 8) throw Error('The browser did not produce RGBA PNG.');
      if (index === 0) {
        parts.push(png.slice(0,33), pngPart('acTL',octets(...word(frames),...word(0))));
        parts.push(pngPart('tEXt',ascii('Source\0Based on Nobody by Ediz Ege Mercan https://github.com/EddizEge/nobody')));
      }
      parts.push(pngPart('fcTL',octets(...word(sequence++),...word(picture.width),...word(picture.height),
        ...word(0),...word(0),0,1,0,FPS,0,0)));
      let found = false;
      for (let i = 33; i + 12 <= png.length; i += v.getUint32(i)+12) {
        if (v.getUint32(i+4) !== 0x49444154) continue;
        const length = v.getUint32(i);
        found = true;
        if (!index) parts.push(png.slice(i,i+12+length));
        else {
          const chunk = new Uint8Array(length+4);
          chunk.set(word(sequence++)); chunk.set(png.subarray(i+8,i+8+length),4);
          parts.push(pngPart('fdAT',chunk));
        }
      }
      if (!found) throw Error('PNG frame missing.');
      done++;
    },
    async finish() {
      if (done !== frames) throw Error('Incomplete animation.');
      return new Blob([...parts,pngPart('IEND',octets())], {type:'image/apng'});
    },
    close() { parts.length = 0; },
  };
}
