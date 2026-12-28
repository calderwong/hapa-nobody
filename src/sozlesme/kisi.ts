import type { Traits, Groom } from '../identity/traits.ts';
import type { Motion } from '../identity/motion.ts';
import type { Hair } from '../identity/recipe.ts';
import type { Shape } from '../identity/shape.ts';
import type { Iris } from '../goz/kisilik.ts';

/** KİŞİ: bir insanı yapan sayılar. Bütün modüller buradan okur; aynı şablon, başka sayı = başka insan, başka yaş. */
export interface Kisi {
  /** Optional rest-shape and material controls. Legacy inputs keep the original tables. */
  shape?: Shape;
  traits?: Traits;
  groom?: Groom;
  hair?: Hair;
  motion?: Motion;
  tint?: [number, number];
  goz?: { iris: Iris };
  ad: string; /** Her rastgelelik bundan türer. */ tohum: number; /** yıl, 25–75 */ yas: number; /** 1 erkek, 0 kadın */ erkek: number;
  /** Epidermiste melanin ve dermiste kan payı (yanakta, dinlenmede; deri rengi formülünün etkin değerleri), oksijen doygunluğu. */ melanin: number; kan: number; oksijen: number;
}
export const ADAM: Kisi = { ad: 'adam', tohum: 58_1967, yas: 58, erkek: 1, melanin: 0.020, kan: 0.023, oksijen: 0.75 };
