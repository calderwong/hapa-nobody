import { motionSeed, NATURAL, readMotion, type Motion } from '../identity/motion.ts';
import type { Kisi } from '../sozlesme/kisi.ts';
import type { Identity, Recipe } from '../identity/recipe.ts';
import { isCue, type Cue } from './behavior.ts';
import { Player } from './player.ts';

export const TAKE = 'hapa-nobody/take@1';
export const FPS = 24;
export interface Take {
  schema: typeof TAKE;
  age: number;
  motion: Motion;
  seconds: 4 | 8 | 12;
  first: Cue | null;
  second: Cue | null;
}
export function takeFor(r: Recipe): Take {
  return { schema: TAKE, age: r.view.age, seconds: 8, first: null, second: null,
    motion: { ...(r.motion ?? NATURAL), seed: motionSeed(r.motion, r.seed) } };
}

export function parseTake(text: string): Take {
  if (text.length > 4096 || new TextEncoder().encode(text).length > 4096) throw Error('Take exceeds 4 KiB.');
  const t = JSON.parse(text);
  if (!t || t.schema !== TAKE || Object.keys(t).length !== 6 || !Number.isInteger(t.age) || t.age < 8 || t.age > 90 ||
      ![4,8,12].includes(t.seconds) || !(t.first === null || isCue(t.first)) || !(t.second === null || isCue(t.second)))
    throw Error('Choose a valid Hapa Nobody take.');
  const motion = readMotion(t.motion);
  if (motion.seed < 0) throw Error('A take requires a fixed performance seed.');
  return { schema: TAKE, age: t.age, motion, seconds: t.seconds, first: t.first, second: t.second };
}

// Cue points are fixed on the source clock, independent of display refresh,
// encoding speed and file order. Rewind by reconstructing the seeded actor.
export class TakePlayer {
  private actor: Player;
  private identity: Identity | Kisi;
  private take: Take;
  private index = -1;
  constructor(face: Identity | Kisi, take: Take) {
    this.take = take;
    this.identity = { ...face, motion: take.motion };
    this.actor = new Player(this.identity, take.age);
  }
  sample(index: number) {
    if (!Number.isInteger(index) || index < 0 || index >= this.take.seconds * FPS) throw Error('Invalid frame index.');
    if (index < this.index) {
      this.actor = new Player(this.identity, this.take.age);
      this.index = -1;
    }
    while (this.index < index) {
      this.index++;
      if (this.index === FPS && this.take.first) this.actor.cue(this.take.first);
      if (this.index === this.take.seconds * FPS / 2 + FPS / 2 && this.take.second) this.actor.cue(this.take.second);
      this.actor.advance(1 / FPS);
    }
    return this.actor.frame;
  }
}
