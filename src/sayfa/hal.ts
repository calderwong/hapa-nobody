/**
 * CANLILIK BAĞLANTISI. Sayfa her karede `Davranis.adim`ı çağırır, dönen `Hal`i yüze uygular. Yüzün içindeki adam `src/huy` (`Canli`).
 */
import { motionSeed, type Motion } from '../identity/motion.ts';
import { ReactionPlayer } from '../motion/reactions.ts';
import { tune, isCue, type Cue } from '../motion/behavior.ts';
import type { AracGirdi, IsiHal } from '../alet/tur.ts';
import type { BakisCikti } from '../goz/bakis.ts';
import { Canli, type CanliCikti } from '../huy/canli.ts';
import type { DokunOlay, HuyGirdi } from '../huy/huy.ts';
import type { SesAd } from '../huy/isler.ts';
import type { V3 } from '../sozlesme/kafa.ts';
import type { Kisi } from '../sozlesme/kisi.ts';

/** Boynun dönme merkezi, m (`huy.ts` PIVOT ile aynı). */
export const PIVOT: V3 = [0, -0.11, -0.02];
/** Bir karede yüzün içi. Açılar derece, uzunluk mm. Alanlar `HuyCikti`den bire bir dolar. */
export interface Hal {
  weather?:{ wind:number; wet:number };
  /** `Bakis` çıktısı: gözler, kapaklar, göz bebeği, kaş. */ goz: BakisCikti;
  /** Baş, dinlenme duruşuna göre, `PIVOT` çevresinde: x adamın soluna (sapma), y yukarı (eğim), z yatma. */ bas: V3; /** Başın yer değiştirmesi, mm. */ basYer: V3;
  /** v: ciğer doluluğu (olağan 0–1), akis: 1/sn (+ alırken), omuz [sol, sağ] ve göğüs yükselmesi, mm. */ nefes: { v: number; akis: number; omuz: [number, number]; gogus: number };
  /** Huyun ham çıkışı: kaslar, çene, basınç, kızarma (`fizige`). */ c: CanliCikti; /** Bu karede başlayan sesler (çalan yok, kanca). */ ses: { ad: SesAd; guc: number }[];
}
export interface HalGirdi { /** İşaretçinin havadaki yeri, baş uzayında (dinlenme duruşu), m; yoksa null. */ isaret: V3 | null; /** Kamera, aynı uzayda. */ kamera: V3; /** Büyütmenin karşılığı olan uzaklık, m (mercek yaklaştırınca kamera yerinde kalır). */ gorunen?: number; /** Ellerin bu karedeki işi (`El.adim`). */ dokun: DokunOlay[]; olay: 'irkil' | 'kirp' | null; /** Alet kipi (`?alet=1`): parçaların söylediği, ortam sıcaklığı, gözün gördüğü akı. Anahtarsız hiç verilmez. */ arac?: AracGirdi | null; isi?: IsiHal; F?: number }
export interface Davranis { adim(dt: number, g: HalGirdi): Hal; /** Göz bebeği yaşla küçülür. */ yasla?(yas: number): void; /** İlk izlenim: bakana bakar, bir kez kırpar, tanır. */ karsila?(yas?: boolean): void }

/** Huy + bakış (`src/huy/canli.ts`). Her göz kendi kapağıyla gider (`L.ust`…: göz kırpma, çekilen yanağın gözü kısılır); ortak sayılar (ust, kirpma) durum yazısı ve ortalama okuyanlar için. */
export class Huylu implements Davranis {
  readonly c: Canli; private olay: HalGirdi['olay'] = null;
  readonly motionSeed: number;
  private settings?: Motion;
  private reactions?: ReactionPlayer;
  private skipping = false;
  replayReactions(): void {
    this.reactions = this.settings?.reactions ? new ReactionPlayer(this.settings.reactions) : undefined;
  }
  constructor(kisi: Kisi) {
    this.settings = kisi.motion;
    this.motionSeed = motionSeed(kisi.motion, kisi.tohum);
    this.c = new Canli(kisi, this.motionSeed);
    tune(this.c, this.settings); const { huy } = this.c, asil = huy.adim.bind(huy);
    this.replayReactions();
    huy.adim = (dt, q) => {
      const beat = this.skipping ? undefined : this.reactions?.direct(q,this.settings!);
      const h = asil(dt, q);
      h.goz.olay ??= this.olay ?? beat ?? null;
      this.olay = null;
      return h;
    };
  }
  yasla(yas: number): void { this.c.yasla(yas); tune(this.c, this.settings); }
  adjust(settings?: Motion): void {
    const changed = JSON.stringify(this.settings?.reactions) !== JSON.stringify(settings?.reactions);
    this.settings = settings;
    if (changed) this.replayReactions();
    this.yasla(this.c.huy.Y.yas);
  }
  cue(action: Cue): void {
    if (!isCue(action)) throw Error('Unknown facial action.');
    if (action === 'blink' || action === 'startle') this.olay = action === 'blink' ? 'kirp' : 'irkil';
    else this.c.huy.oyna(action);
  }
  private entered = false;
  karsila(yas?: boolean): void {
    this.c.karsila(yas);
    // A take may open partway into a natural idle. Advance the real actor
    // once at the native rate. No skipped sounds or cues reach the page.
    const seconds = this.settings?.offset ?? 0;
    if (!yas && !this.entered && seconds > 0) {
      this.entered = true;
      this.skipping = true;
      try { this.adim(seconds, { kamera:[0,.016,.77], isaret:null, dokun:[], olay:null }); }
      finally { this.skipping = false; }
    }
  }
  adim(dt: number, g: HalGirdi): Hal {
    this.olay ??= g.olay; const n = Math.max(1, Math.ceil(dt * 120 - 1e-6)), ses: Hal['ses'] = []; let c!: CanliCikti; for (let i = 0; i < n; i++) { const q: HuyGirdi & { arac?: AracGirdi; isi?: IsiHal } = { isaret: g.isaret, kamera: g.kamera, gorunen: g.gorunen, olay: i ? [] : g.dokun }; if (g.isi) { q.isi = g.isi; q.F = g.F; if (g.arac) q.arac = i ? { ...g.arac, atis: undefined, carpti: undefined } : g.arac; /* atış ve çarpma bir kez */ } c = this.c.adim(dt / n, q); ses.push(...c.huy.ses); }
    const { L, R } = c.goz, { nefes: f } = c.huy, orta = (a: 'ust' | 'alt' | 'altYan' | 'kapali'): number => (L[a] + R[a]) / 2;
    return { ...(this.reactions?{weather:this.reactions.weather}:{}), goz: { ...c.bakis, L, R, ust: orta('ust'), alt: orta('alt'), altYan: orta('altYan'), kirpma: orta('kapali'), rp: c.rp }, bas: [c.bas.sapma, c.bas.egim, -c.bas.yatma] /* huyda yatmanın yönü `donus`un tersi */, basYer: c.bas.yer, nefes: { v: f.v, akis: f.akis, omuz: f.omuz, gogus: f.gogus }, c, ses };
  }
}
export const davranisKur = (kisi: Kisi): Davranis => new Huylu(kisi);
