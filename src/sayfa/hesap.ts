/** AÇILIŞIN AĞIR HESABI: saf işlemci işleri. İşçinin kendisi hesap_isci.ts, dağıtan havuz.ts (sahne işçisi bu dosyayı içeri almasın: bütün hesap kodu ve tabloları sayfaya ikinci kez girer). */
import { type Agiz, agizKur } from '../agiz/kur.ts';
import { type AgizKafa, type AgizOn, agizOnden } from '../agiz/sirt.ts';
import { agacKur, type Agac } from '../cizici/agac.ts';
import { type MetinIs, metinYap } from '../cizici/metin.ts';
import { yamaUv } from '../cizici/yamauv.ts';
import type { DeriDilim } from '../doku/deri.ts';
import { deriIsi, type DeriIs } from '../doku/hazir.ts';
import { haritaIsi, type GozHarita, type HaritaIs } from '../goz/harita.ts';
import { type Yama, yamaKur } from '../goz/yama.ts';
import { type Kurulum, fizikHazirla } from '../fizik/kur.ts';
import { dik, type Dikilmis, type DikKafa } from '../giysi/dik.ts';
import { kalipKur, TISORT } from '../giysi/kalip.ts'; import { uzamaKay } from '../giysi/yuzey.ts';
import { kafaKur } from '../kafes/kafa.ts';
import type { KilYari } from '../kil/hazir.ts';
import { normaller, type Teller } from '../kil/kok.ts';
import type { Kafa } from '../sozlesme/kafa.ts';
import type { Kisi } from '../sozlesme/kisi.ts';
import { dikisHaritalari } from './dikis.ts';
import { tersiSustur } from './hesap_kucuk.ts';
import { gencIs, type GencIs, kilIs, type KilIs } from './kil_is.ts';
import { tenKur, type TenSonuc } from './yumusat.ts';
import { yasHazirla, type YasHazir } from '../yas/hazir.ts';
import { type Kurgu, kurguTek, type Yan } from '../goz/kapak_oynat.ts';

export interface Isler {
  /** Sayfanın ilk işi: karanlıkta duran adamın kaba başı (2. düzey, 82 bin üçgen; tam başın yarı süresinde). */ siluet: [Kisi, { konum: Float32Array<ArrayBuffer>; normal: Float32Array<ArrayBuffer>; sac: Float32Array<ArrayBuffer>; ucgen: Uint32Array<ArrayBuffer> }];
  kafa: [Kisi, { kafa: Kafa; /** köşe normalleri: silüet için */ normal: Float32Array<ArrayBuffer> }];
  goz: [HaritaIs, GozHarita | Float32Array<ArrayBuffer>];
  kil: [KilIs, KilYari];
  /** Yalnız gençken olan teller, yüz göründükten sonra (yarı başına ~1–2 sn). */ genc: [GencIs, Teller];
  /** Derinin bölge haritaları, dilim dilim. */ deri: [DeriIs, DeriDilim];
  dikis: [{ kafa: Pick<Kafa, 'uv' | 'ucgen' | 'asil'>; boylar: number[] }, Float32Array<ArrayBuffer>[]];
  ten: [{ kafa: Pick<Kafa, 'konum' | 'ucgen' | 'asil' | 'bolge' | 'maske'>; kisi: Kisi; kumasKose: number; gozKose: number }, TenSonuc];
  /** Tişört: beden, kalıp, oturtma. */ dik: [DikKafa, Dikilmis];
  /** Dişler, diş eti, damak; dudağın ve sırtın tabloları. */ agiz: [{ kisi: Kisi; kafa: AgizKafa }, { agiz: Omit<Agiz, 'yay'>; on: AgizOn }];
  /** Yumuşak dokunun ağı (~5 sn): yüz onu beklemez. */ fizik: [Kafa, Kurulum];
  /** Göz kapağının 58'deki kayıtları, göz başına bir iş (~2 sn; eskiden sahne işçisini her açılışta durduruyordu). */ kapak: [{ kafa: Pick<Kafa, 'konum' | 'ucgen' | 'asil' | 'egri' | 'goz'>; yan: Yan }, Kurgu];
  /** Yaş kaydırıcısının farkları (~16 işlemci-sn, yüzden sonra). */ yas: [Kisi, YasHazir];
  /** Göz kapağının sık örgüsü (~1,3 sn, yüzden sonra; yalnız çok yakında çizilir). */ yama: [Pick<Kafa, 'konum' | 'ucgen' | 'asil' | 'maske' | 'egri' | 'goz' | 'nokta' | 'bolge' | 'uv'>, Yama];
  /** Arkadan gelen bir hattın metni (~0,1 sn; çizen işçide yüzü o kadar donduruyordu). */ metin: [MetinIs, string];
  /** M: baş duruşu (satırlar). */
  agac: [{ konum: Float32Array; ucgen: Uint32Array; M: number[][] }, Agac];
}
export type IsAdi = keyof Isler;
export interface IsIleti { no: number; ad: IsAdi; v: unknown }
export interface IsSonuc { no: number; v?: unknown; hata?: string; ms: number; /** depodan okundu */ okundu?: boolean }

const TABLO: { [A in IsAdi]: (v: Isler[A][0]) => Isler[A][1] } = {
  siluet(kisi) { const { konum, ucgen, asil, maske } = kafaKur(kisi, { duzey: 2 }); return { konum: konum.slice(), normal: normaller(konum, ucgen, asil).slice(), sac: maske.sac.slice(), ucgen: ucgen.slice() } as Isler['siluet'][1]; },
  kafa(kisi) { const { konum, uv, ucgen, asil, bolge, maske, kalinlik, cene, vekil, fizik, nokta, egri, goz } = kafaKur(kisi); /* kopya: `kafaKur` sonucunu saklar; saklı dizilerin tamponu iletiyle giderse aynı işçide sonra gelen `yas` işi boş dizi bulur ("yaş açılmadı … detached", 9 açılışın 2'sinde) */ return structuredClone({ kafa: { konum, uv, ucgen, asil, bolge, maske, kalinlik, cene, vekil, fizik, nokta, egri, goz }, normal: normaller(konum, ucgen, asil) }) as Isler['kafa'][1]; },
  goz: (v) => haritaIsi(v),
  kil: (v) => kilIs(v),
  deri: (v) => deriIsi(v),
  dikis: ({ kafa, boylar }) => dikisHaritalari(kafa, boylar),
  ten: ({ kafa, kisi, kumasKose, gozKose }) => tenKur(kafa, kisi, kumasKose, gozKose),
  dik: (kafa) => { const d = dik(TISORT, kafa); return { ...d, uzama: uzamaKay(kalipKur(TISORT), d.P) }; },
  agiz({ kisi, kafa }) { const { yay: _, ...a } = agizKur(kisi); return { agiz: a, on: agizOnden(kafa) }; }, // `yay` işlev taşır, iletiyle geçmez; çizime gerekmiyor
  genc: (v) => gencIs(v),
  kapak: ({ kafa, yan }) => kurguTek(kafa as Kafa, yan),
  yas: (kisi) => yasHazirla(kisi),
  yama(kafa) { const Y = yamaKur(kafa as Kafa); return { ...Y, uv: yamaUv(Y, kafa) }; },
  metin: (v) => metinYap(v),
  fizik: (kafa) => tersiSustur(fizikHazirla(kafa)),
  agac({ konum: V, ucgen, M }) { const W = new Float32Array(V.length); for (let i = 0; i < V.length; i += 3) for (let k = 0; k < 3; k++) W[i + k] = M[k][0] * V[i] + M[k][1] * V[i + 1] + M[k][2] * V[i + 2]; return agacKur(W, ucgen); },
};
export const isiYap = (ad: IsAdi, v: unknown): unknown => (TABLO[ad] as (v: unknown) => unknown)(v);
/** İçindeki bütün dizilerin tamponları (kopyalanmadan geçsin), yinelenmeden. */
export function tamponlar(x: unknown, k = new Set<ArrayBuffer>()): ArrayBuffer[] { if (ArrayBuffer.isView(x)) k.add(x.buffer as ArrayBuffer); else if (x && typeof x === 'object') for (const v of Object.values(x)) tamponlar(v, k); return [...k]; }
