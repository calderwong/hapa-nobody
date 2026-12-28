import { readCare, type Care } from './growth.ts';

/** Secondary shapes are in the same rest coordinates as the ten calibrated
 * proportions. A zero here has no effect, whatever the variation seed. */
export const TRAITS = {
  temple: 'Temple width',
  arch: 'Outer brow lift',
  tip: 'Nose tip lift',
  malar: 'High cheekbones',
  angle: 'Jaw angle',
  chinWidth: 'Chin width',
  ears: 'Ear projection',
} as const;
export type Trait = keyof typeof TRAITS;
export const traitKeys = Object.keys(TRAITS) as Trait[];
export type Traits = Record<Trait, number>;
export const traitsFrom = (f: (key: Trait) => number): Traits =>
  Object.fromEntries(traitKeys.map(k => [k,f(k)])) as Traits;

export const GROOM = {
  scalp: ['Hair length', 8, 140],
  stubble: ['Stubble length', 0, 160],
  brows: ['Brow thickness', 35, 135],
} as const;
export type Trim = keyof typeof GROOM;
export const trimKeys = Object.keys(GROOM) as Trim[];
export type Groom = Record<Trim, number> & {care?:Care};
export const UNCUT: Readonly<Groom> = Object.freeze({ scalp: 100, stubble: 100, brows: 100 });

export function readGroom(value: unknown): Groom {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== trimKeys.length+Number(Object.hasOwn(value,'care')))
    throw Error('Choose a valid set of grooming controls.');
  const groom:Groom = { ...UNCUT };
  if (Object.hasOwn(value,'care')) groom.care = readCare((value as Groom).care);
  for (const key of trimKeys) {
    const n = (value as Groom)[key], [name,min,max] = GROOM[key];
    if (!Object.hasOwn(value, key) || !Number.isInteger(n) || n < min || n > max)
      throw Error(name + ' must be an integer between ' + min + ' and ' + max + '.');
    groom[key] = n;
  }
  return groom;
}
