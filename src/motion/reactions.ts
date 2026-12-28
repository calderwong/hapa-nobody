import { C, KANAL_N, gecis, kasKanal, type KasAd } from '../huy/kanal.ts';
import type { HuyGirdi } from '../huy/huy.ts';
import type { Motion } from '../identity/motion.ts';
import { SCORES, type Beat, type Layer } from './repertoire.ts';

const muscles: Record<string,KasAd> = {
  innerBrow:'alin_ic', outerBrow:'alin_dis', knit:'kas_catan', lowerBrow:'inen',
  cheek:'goz_dis', tightLid:'goz_kapak', wrinkle:'kanat_kaldiran', upperLip:'dudak_kaldiran',
  smile:'elmacik_buyuk', dimple:'gamze', frown:'kose_indiren', lowerLip:'altdudak_indiren',
  chin:'cene_ucu', pucker:'agiz_dis', press:'agiz_ic', stretch:'gulme', nostril:'kanat_acan',
};
const pairs: Record<string,number> = { upperLid:C.ust,lowerLid:C.alt,shoulders:C.omuz };
const singles: Record<string,number> = { jaw:C.cene,jawSide:C.ceneYan,pressure:C.basinc,pitch:C.egi,
  yaw:C.sap,tilt:C.yat,forward:C.z,rise:C.y,chest:C.gogus,swallow:C.girtlak,lookX:C.bakX,lookY:C.bakY };

function compile(beat:Beat) {
  const terms: [number,number][] = [];
  for (const [key,amount] of Object.entries(beat.drive)) {
    if (key==='light' || key==='contact' || key==='wind' || key==='wet') continue;
    if (Object.hasOwn(singles,key)) terms.push([singles[key],amount as number]);
    else {
      const i = Object.hasOwn(pairs,key) ? pairs[key] : kasKanal(muscles[key],0);
      const [a,b] = typeof amount === 'number' ? [amount,amount] : amount;
      terms.push([i,a],[i+1,b]);
    }
  }
  return {...beat,terms,end:beat.at+beat.attack+beat.hold+beat.release};
}
const prepare = (layer:Layer) => ({...layer,beats:SCORES[layer.name].beats.map(compile)});

// Called exactly once per native 120 Hz step. The two layers add BEFORE the
// original age, tissue, gaze and speed constraints. No secondary pose filter,
// baked pixels, replacement blink loop or changes to the random stream.
export class ReactionPlayer {
  private layers: ReturnType<typeof prepare>[];
  private targets = new Float64Array(KANAL_N);
  private tick = -1;
  private flash = false;
  readonly weather = { wind:0,wet:0 };
  private last: number;
  constructor(layers:Layer[]) {
    this.layers = layers.filter(l=>l.strength>0).map(prepare);
    this.last = Math.max(-1,...this.layers.flatMap(l=>l.beats.map(b=>l.frame*5+b.end*12000/l.speed)));
  }
  direct(g:HuyGirdi,settings:Motion) {
    const tick = ++this.tick;
    this.weather.wind=this.weather.wet=0;
    if (tick>this.last && !this.flash) return;
    let blink: 'kirp'|'irkil'|undefined, contact = 0, light = 0, active = false;
    const targets = this.targets;
    targets.fill(0);
    for (const l of this.layers) {
      const step = l.speed/12000;
      const time = (tick-5*l.frame)*step;
      for (const b of l.beats) {
        const delta = time-b.at;
        if (delta < -1e-8 || time>b.end) continue;
        if (delta < step-1e-8 && b.blink && l.strength>=30 && blink!=='irkil')
          blink = b.blink==='startle' && l.strength>=65 ? 'irkil' : 'kirp';
        const x = .01*l.strength*gecis(delta/b.attack)*gecis((b.end-time)/b.release);
        if (x<=0) continue;
        active = true;
        for (const [k,v] of b.terms) targets[k] += v*x;
        this.weather.wind = Math.max(-1,Math.min(1,this.weather.wind+x*(b.drive.wind ?? 0)));
        this.weather.wet = Math.min(1,this.weather.wet+x*(b.drive.wet ?? 0));
        light += (b.drive.light ?? 0)*x;
        contact += (b.drive.contact ?? 0)*x;
      }
    }
    if (light>0) this.flash = true;
    // Once lit, let the native pupil adapt back to room light.
    if (this.flash && tick<this.last+240) g.F = (g.F ?? 60000)+light*950000;
    else if (tick>=this.last+240) this.flash = false;
    if (contact>.12 && !g.isaret) g.isaret = g.kamera;
    if (active) {
      for (let k=0;k<targets.length;k++) {
        if (k<C.sap) targets[k]*=settings.expression/100;
        else if (k<C.girtlak) targets[k]*=settings.movement/100;
      }
      g.reaction = targets;
    }
    return blink;
  }
}
