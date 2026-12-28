import type { Canli } from '../huy/canli.ts';
import type { Motion } from '../identity/motion.ts';
import { dialKeys, NATURAL } from '../identity/motion.ts';

// Reapply to the freshly interpolated age, never to a previous dial setting.
// At 58, m can alias the shared table. Give each person their own copy.
export function tune(c: Canli, settings?: Motion) {
  if (!settings || dialKeys.every(k => settings[k] === NATURAL[k])) return;
  const { huy } = c, y = huy.Y, m = y.m;
  const warmth = settings.warmth * .01 - 1;
  const move = settings.movement * .01;
  const expression = settings.expression * .01;
  y.ara *= 100 / settings.activity;
  y.hareket *= move;
  y.kirpAra *= 100 / settings.blinks;
  y.gozIlgi *= settings.attention / 100;
  y.kacamak *= 100 / settings.attention;
  const rest = { ...m.durus };
  const shift = (key: keyof typeof rest, amount: number) => {
    rest[key] = Math.max(0, (rest[key] || 0) + warmth * amount);
  };
  if (warmth) {
    shift('elmacik_buyuk', .18);
    shift('goz_dis', .085);
    shift('kose_indiren', -.095);
    shift('kas_catan', -.05);
  }
  huy.m = y.m = {
    ...m, durus: rest, hareket: move * m.hareket, mimik: m.mimik * expression,
    guler: Math.max(0, Math.min(1, m.guler + .48 * warmth)),
    nefes: [m.nefes[0] * 100 / settings.breath, m.nefes[1] * 100 / settings.breath, m.nefes[2] * 100 / settings.breath],
  };
  c.bakis.yasla(y.yas, y);
}

// Whitelist only named native actions. A file or a URL never supplies a script.
export const ACTIONS = {
  hatirlaGul: 'Remember & smile', tekKas: 'Raise one brow', etrafaBak: 'Look around',
  icCek: 'Sigh', sasir: 'Surprise', kikir: 'Laugh', gozKis: 'Squint', basEgip: 'Tilt head',
  dudakBuz: 'Purse lips', kasKaldir: 'Raise brows', yanakSisirUfle: 'Puff cheeks',
  esnemeYut: 'Stifle a yawn', burunKiristir: 'Wrinkle nose', ceneKaydir: 'Shift jaw',
  yutkun: 'Swallow', omuzDuzelt: 'Shift shoulders', mirildan: 'Murmur', boyunGer: 'Stretch neck',
  yanakIsir: 'Bite cheek', burunCek: 'Sniff', gozDevir: 'Roll eyes', kasinti: 'Itch',
  agizYogur: 'Work lips', ofla: 'Exhale', uyukla: 'Doze', merakEt: 'Wonder', selam: 'Greet',
} as const;
export type Action = keyof typeof ACTIONS;
export type Cue = Action | 'blink' | 'startle';
export function isCue(name: unknown): name is Cue {
  return typeof name === 'string' && (name === 'blink' || name === 'startle' || Object.hasOwn(ACTIONS, name));
}
