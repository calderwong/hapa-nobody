import { GRI_YESIL, KAHVE, type Iris } from '../goz/kisilik.ts';
import { ADAM, type Kisi } from '../sozlesme/kisi.ts';
import { hasShape } from './shape.ts';
import type { Identity } from './recipe.ts';

export const EYES: Record<Identity['iris'], Iris> = {
  hazel: GRI_YESIL,
  brown: KAHVE,
  blue: { ...GRI_YESIL, ana: [0.075, 0.151, 0.205], halka: [0.115, 0.159, 0.182], altin: 0.05, doygun: 1 },
  green: { ...GRI_YESIL, ana: [0.12, 0.199, 0.104], halka: [0.163, 0.13, 0.046], doygun: 1 },
};

export function tint(pigment: number, flush: number): [number, number] {
  return [Math.exp(pigment * (pigment < 0 ? 0.006 : 0.014)), Math.exp(flush * 0.004)];
}

/** The upstream name selects measured age/skin tables. Never use a display
 * name there. The mechanics always run at 58, even while viewing other ages. */
export function personFrom(face?: Identity): Kisi {
  if (!face || (!face.motion && !face.groom && face.seed === ADAM.tohum && !hasShape(face.shape, face.traits) && !face.pigment && !face.flush && (!face.hair || face.hair === 'natural') && face.iris === 'hazel')) return ADAM;
  return {
    ...ADAM, tohum: face.seed, shape: face.shape, traits: face.traits, groom: face.groom, hair: face.hair, motion: face.motion,
    goz: { iris: EYES[face.iris] }, tint: tint(face.pigment, face.flush),
  };
}
