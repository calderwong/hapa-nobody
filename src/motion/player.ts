import { Huylu, type Hal, type HalGirdi } from '../sayfa/hal.ts';
import { personFrom } from '../identity/person.ts';
import { icYas } from '../yas/yas.ts';
import type { Kisi } from '../sozlesme/kisi.ts';
import type { Identity } from '../identity/recipe.ts';
import type { Motion } from '../identity/motion.ts';
import type { Cue } from './behavior.ts';
import type { V3 } from '../sozlesme/kafa.ts';
import type { DokunOlay } from '../huy/huy.ts';

export type Touch = { x: number; y: number; z: number; dx: number; dy: number; dz: number };

/** Advance in integral 120 Hz steps. A slow display drops pictures, never a
 * physics step. Time spent paused or in a hidden tab is excluded by the UI. */
export class Player {
  readonly actor: Huylu;
  frame: Hal;
  ticks = 0;
  private input: HalGirdi = { kamera: [0, .016, .77], isaret: null, dokun: [], olay: null };
  private touch?: Touch;
  private release = false;
  private fraction = 0;

  constructor(identity: Identity | Kisi, age: number) {
    this.actor = new Huylu('tohum' in identity ? identity : personFrom(identity));
    this.actor.yasla(icYas(age));
    this.actor.karsila(false);
    this.frame = this.actor.adim(0, this.input);
  }
  get seconds() { return this.ticks / 120; }
  cue(name: Cue) { this.actor.cue(name); }
  age(value: number) { this.actor.yasla(icYas(value)); this.actor.karsila(true); }
  tune(settings?: Motion) { this.actor.adjust(settings); }
  gaze(target: V3 | null, camera?: V3) {
    this.input.isaret = target;
    if (camera) this.input.kamera = camera;
  }
  hold(t?: Touch) {
    this.release = !!this.touch && !t;
    this.touch = t;
  }
  private contact(): DokunOlay[] {
    if (this.release) {
      this.release = false;
      return [{ tur: 'birak', no: 0 }];
    }
    const p = this.touch;
    if (!p) return [];
    const ax = Math.abs(p.x);
    const bolge = p.y > .03 ? 'alin' : p.y < -.07 ? 'cene' :
      ax < .019 ? p.y < -.038 ? 'dudak' : 'burunucu' : p.y > .005 ? 'gozalti' : 'yanak';
    return [{ tur: 'tut', bolge, yan: p.x > 0 ? 'L' : 'R', no: 0,
      cek: [p.dx * 1000, p.dy * 1000, p.dz * 1000], kuvvet: Math.min(1, .23 + 48 * Math.hypot(p.dx,p.dy,p.dz)) }];
  }
  advance(dt: number) {
    if (!Number.isFinite(dt) || dt < 0 || dt > 1) throw Error('Advance by at most one second per step.');
    this.fraction += dt * 120;
    const n = Math.floor(this.fraction + 1e-7);
    if (n) {
      this.input.dokun = this.contact();
      this.frame = this.actor.adim(n / 120, this.input);
      this.ticks += n;
      this.fraction -= n;
    }
    return this.frame;
  }
}
