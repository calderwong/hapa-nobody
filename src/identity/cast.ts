import { fit } from './reference.ts';
import { type Recipe, validate, newId, upgrade, resolve, signedNoise, IRIS, HAIR } from './recipe.ts';
import { shapeFrom } from './shape.ts';
import { traitsFrom, UNCUT } from './traits.ts';
import { motionSeed, NATURAL, STYLES } from './motion.ts';

export interface CastOptions {
  seed: number;
  spread: number;
  appearance: boolean;
  grooming: boolean;
  behavior: boolean;
}

export function castDefaults(r: Recipe): CastOptions {
  return { seed: r.seed, spread: 80, appearance: true, grooming: true, behavior: true };
}

/** Each named stream is independent, so disabling a category never shifts the
 * anatomy or the next person's result. A new job gets new record IDs. The UI
 * reuses its IDs while editing this cast, including across pause and replay. */
export function castFrom(lead: Recipe, options: CastOptions, ids = [newId(), newId(), newId()]): Recipe[] {
  const source = validate(lead);
  if (ids.length !== 3 || new Set([lead.id,...ids]).size !== 4) throw Error('Choose three new IDs.');
  const { seed, spread } = options;
  if (!Number.isInteger(seed) || seed < 0 || seed > 999999) throw Error('Use a cast seed from 0 to 999999.');
  if (!Number.isInteger(spread) || spread < 0 || spread > 100) throw Error('Use a spread from 0 to 100.');
  const fraction = spread / 100;
  const guided = fit(source.references);
  const base = resolve(source);
  return ids.map((id, index) => {
    const r = upgrade(structuredClone(source));
    r.id = id;
    r.seed = (seed + 104729 * (index + 1)) % 1_000_000;
    r.name = 'Study ' + r.seed;
    const noise = (name: string) => signedNoise(r.seed,'cast.' + name);
    const u = (name: string) => (1 + noise(name)) / 2;
    const blend = (a: number, b: number) => fraction ? Math.round(a + (b-a)*fraction) : a;
    const value = (key: string) => 96 * Math.sign(noise(key)) * Math.pow(Math.abs(noise(key)),.68);
    const choice = <T>(key: string, choices: readonly T[]) => choices[Math.floor(u(key) * choices.length)];
    // Bake the candidate into editable trims. Resolve the old face first,
    // then invert the seed/reference mix on measured axes, so a new seed
    // cannot leak into protected proportions, pigment or a pinned idle.
    r.variation = 0;
    r.shape = shapeFrom(k => {
      const measured = guided.keys.some(a => a === k);
      const amount = measured ? source.influence / 100 : 0;
      if (amount === 1) return source.shape[k];
      const desired = base.shape[k] + fraction * (1-amount) * (value(k)-base.shape[k]);
      const fromReference = guided.shape[k] * amount;
      const diff = desired - fromReference;
      return Math.round(10*diff / (1-Math.sign(diff)*fromReference/100)) / 10;
    });
    r.pigment = base.pigment;
    r.flush = base.flush;
    r.traits = traitsFrom(k => blend(source.traits?.[k] ?? 0,value(k)));
    if (options.appearance) {
      if (u('eye-change') < fraction) r.iris = choice('iris',IRIS);
      r.pigment = blend(r.pigment,-52 + 138*u('pigment'));
      r.flush = blend(r.flush,55*noise('flush'));
    }
    if (options.grooming) {
      if (u('hair-change') < fraction) r.hair = choice('hair',HAIR);
      const g = source.groom ?? UNCUT;
      r.groom = {
        ...(g.care ? {care:structuredClone(g.care)} : {}),
        scalp: blend(g.scalp, 8 + 132*u('scalp')),
        stubble: blend(g.stubble, Math.max(0, 203*u('stubble') - 43)),
        brows: blend(g.brows, 42 + 92*u('brows')),
      };
    }
    if (options.behavior) {
      const style = STYLES[choice('style',Object.keys(STYLES))];
      r.motion = { ...NATURAL, ...style, offset: 4 + index * 3 + Math.floor(u('offset') * 3) };
    } else {
      r.motion = { ...(source.motion ?? NATURAL), seed: motionSeed(source.motion, source.seed) };
    }
    return validate(r);
  });
}
