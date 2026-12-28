import { readLayers, type Layer } from '../motion/repertoire.ts';

/** The behavior clock and the face generator have independent random streams.
 * A performance seed of -1 follows the identity seed, as in the original. */
export const DIALS = {
  activity: ['Idle frequency', 30, 200],
  expression: ['Expression', 20, 160],
  movement: ['Head movement', 15, 165],
  blinks: ['Blink rate', 50, 180],
  breath: ['Breathing rate', 65, 145],
  attention: ['Eye contact', 40, 165],
  warmth: ['Warmth', 0, 200],
} as const;
export type Dial = keyof typeof DIALS;
export const dialKeys = Object.keys(DIALS) as Dial[];
export type Motion = Record<Dial, number> & { seed: number; offset?: number; reactions?: Layer[] };
export const NATURAL: Readonly<Motion> = Object.freeze({
  seed: -1, activity: 100, expression: 100, movement: 100, blinks: 100, breath: 100, attention: 100, warmth: 100,
});
export const STYLES: Record<string, Partial<Motion>> = {
  Natural: {},
  Listening: { activity: 73, movement: 78, attention: 146, warmth: 123, blinks: 89, breath: 87 },
  Curious: { activity: 144, movement: 126, expression: 126, attention: 118, blinks: 114, warmth: 152 },
  Restless: { activity: 180, movement: 141, attention: 57, blinks: 149, breath: 118, expression: 111, warmth: 71 },
  Reserved: { activity: 51, movement: 56, expression: 61, attention: 72, blinks: 77, breath: 78, warmth: 43 },
};

export function motionSeed(settings: Motion | undefined, seed: number) {
  return settings && settings.seed >= 0 ? settings.seed : seed;
}

export function readMotion(input: unknown): Motion {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw Error('Motion must be an object.');
  const m = input as Motion;
  const hasOffset = Object.hasOwn(m,'offset');
  const layers = Object.hasOwn(m,'reactions');
  if (Object.keys(m).length !== dialKeys.length + (hasOffset ? 2 : 1) + Number(layers)) throw Error('Unexpected motion fields.');
  const out: Motion = { ...NATURAL };
  if (layers) out.reactions = readLayers(m.reactions);
  if (hasOffset) {
    if (!Number.isInteger(m.offset) || m.offset! < 0 || m.offset! > 20) throw Error('Idle start must be from 0 to 20 seconds.');
    out.offset = m.offset;
  }
  for (const key of ['seed', ...dialKeys] as const) {
    const [, min, max] = key === 'seed' ? ['', -1, 999999] : DIALS[key];
    if (!Object.hasOwn(m, key) || !Number.isInteger(m[key]) || m[key] < min || m[key] > max)
      throw Error('Motion ' + key + ' must be an integer between ' + min + ' and ' + max + '.');
    out[key] = m[key];
  }
  return out;
}
