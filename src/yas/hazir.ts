/** YAŞIN HAZIRLIĞI (işçide, yüz göründükten sonra, ~1 sn): ekran kartının fark alanı, göz kapaklarının anahtar yaştaki kayıtları, göz küresi yerleri ve başı 58 uzayına çeviren düzlemsel eşleme. */
import { kapakTablo, kurguAl, kurguEs, type KapakTablo } from '../goz/kapak_oynat.ts';
import { yasYuzeyleri } from '../hucre/yuzey824.ts';
import { kafaKur, yasAlan, yasGozler } from '../kafes/kafa.ts';
import type { Kafa, V3 } from '../sozlesme/kafa.ts';
import { ADAM, type Kisi } from '../sozlesme/kisi.ts';
import { dudakIc } from './dudak90.ts';
import { ANAHTAR, SIRA } from './yas.ts';

export interface YasHazir { /** 3 × köşe × xyz, m: 8, 24, 90'nın 58'den farkı */ fark: Float32Array<ArrayBuffer>; /** 8, 24, 90: göz merkezlerinin 58'den farkı, m */ goz: [V3, V3][]; /** kapak kayıtlarının 58'den farkı */ kapak: KapakTablo[]; /** 58 → yaş, yüzün ortalaması: x' = x + A·x + b (satır satır 12 sayı; fark) */ esleme: number[][]; /** aynısı, ağzın içi için (dişler, dil) */ agiz: number[][]; /** 8 ve 24'ün yüzey farkı, derinin ince deseni için (hucre/yuzey824.ts) */ yuzey: Uint32Array<ArrayBuffer> }
export function yasHazirla(kisi: Kisi = ADAM): YasHazir {
  const K = kafaKur(kisi), n = K.konum.length / 3, fark = yasAlan(kisi), G0 = yasGozler(58), ana = kurguAl(K), T0 = kapakTablo(ana), goz: [V3, V3][] = [], kapak: KapakTablo[] = [], esleme: number[][] = [], agiz: number[][] = []; dudakIc(K, fark.subarray(3 * n * SIRA.findIndex((s) => ANAHTAR[s] === 90)));
  SIRA.forEach((s, j) => {
    const F = fark.subarray(3 * n * j, 3 * n * (j + 1)), G = yasGozler(ANAHTAR[s]), konum = Float32Array.from(K.konum, (v, i) => v + F[i]), Ky: Kafa = { ...K, konum, goz: { L: { ...K.goz.L, merkez: G[0] }, R: { ...K.goz.R, merkez: G[1] } } }; goz.push(G.map((m, g) => m.map((v, a) => v - G0[g][a])) as [V3, V3]);
    const T = kapakTablo(kurguEs(Ky, ana, ANAHTAR[s])); for (const a of ['kay', 'kenar'] as const) { const x = T[a], o = T0[a]; for (let i = 0; i < x.length; i++) x[i] -= o[i]; } T.no.fill(0); kapak.push(T); esleme.push(uydur(K, F, (p) => p[1] > -0.1 && p[1] < 0.1, 7)); agiz.push(uydur(K, F, (p) => p[1] > -0.08 && p[1] < -0.032 && Math.abs(p[0]) < 0.034 && p[2] > 0.05, 1));
  }); return { fark, goz, kapak, esleme, agiz, yuzey: yasYuzeyleri(K.uv, K.ucgen, K.konum, fark) };
}
/** Seçilen köşelerde farkın en küçük karelerle düzlemsel eşlemesi. */
function uydur(K: Kafa, F: Float32Array, sec: (p: number[]) => boolean, adim: number): number[] {
  const A = new Float64Array(16), B = new Float64Array(12); for (let i = 0; i < K.konum.length / 3; i += adim) { const p = [K.konum[3 * i], K.konum[3 * i + 1], K.konum[3 * i + 2], 0.1]; if (!sec(p)) continue; for (let r = 0; r < 4; r++) { for (let c = 0; c < 4; c++) A[4 * r + c] += p[r] * p[c]; for (let a = 0; a < 3; a++) B[3 * r + a] += p[r] * F[3 * i + a]; } }
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) if (r !== c) { const f = A[4 * r + c] / A[4 * c + c]; for (let k = 0; k < 4; k++) A[4 * r + k] -= f * A[4 * c + k]; for (let a = 0; a < 3; a++) B[3 * r + a] -= f * B[3 * c + a]; }
  return [0, 1, 2].flatMap((a) => [0, 1, 2, 3].map((c) => (B[3 * c + a] / A[4 * c + c]) * (c === 3 ? 0.1 : 1)));
}
