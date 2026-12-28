/**
 * Bake local responses of Nobody's own soft-tissue model into the small viewer.
 * Re-run only for changes to measurements, solver or proxy topology. The input
 * is the MIT-licensed fitted head in this tree. No browser or portraits needed.
 */
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { kafaKur } from '../src/kafes/kafa.ts';
import { ADAM } from '../src/sozlesme/kisi.ts';
import { agKur } from '../src/fizik/ag.ts';
import { altKur } from '../src/fizik/alt.ts';
import { kasKur, KASLAR, cekKur, agizCek } from '../src/fizik/kas.ts';
import { Denetim, hazirla, yuzVeriKur, KARE, CENE_ALAN, ceneMat } from '../src/fizik/denetim.ts';
import { Basvuru } from '../src/fizik/basvuru.ts';
import { yuzeyGeom } from '../src/fizik/cikis.ts';
import { fizige } from '../src/huy/canli.ts';
import { KAS } from '../src/huy/kanal.ts';
import { kapakKayma, halBul, kurguAl, kurguEs } from '../src/goz/kapak_oynat.ts';
import { hal58 } from '../src/goz/kapak_hedef.ts';
import { ANAHTAR } from '../src/yas/yas.ts';

const head = kafaKur(ADAM), ag = agKur(head);
kasKur(ag, head);
const alt = altKur(head), tissue = yuzVeriKur(ag, head);
const mapping = head.vekil.kose, count = mapping.length;

// Establish equilibrium with the same contact constraints for each excitation.
// Subtract the unexcited solve so the rest face is applied exactly once.
function solve(channel = -1, extra = {}) {
  const solver = new Basvuru(ag), control = new Denetim(ag, tissue);
  const kas = new Float32Array(2 * KAS.length);
  if (channel >= 0) kas[2 * channel] = kas[2 * channel + 1] = 1;
  fizige(control, { kas, huy: { cene: 0, ceneYan: 0, basinc: 0, yutkunma: 0, ...extra },
    goz: { L: { ust: 0 }, R: { ust: 0 } } });
  const frame = control.adim(1 / 480), goal = frame.slice();
  const pull = channel >= 0 ? cekKur(ag, KASLAR[channel]) :
    extra.cene ? agizCek(ag, ceneMat(extra.cene), extra.cene) :
    extra.yutkunma ? cekKur(ag, KASLAR[21]) :
    extra.basinc ? cekKur(ag, KASLAR[22]) : null;
  // Follow Fizik.alanKur's gradual loading and extra attachment springs. A
  // shorter static solve is adequate at this resolution. Keep it off the UI.
  let step = 0;
  const duration = extra.cene ? 240 : 96, ramp = extra.cene ? 148 : 36;
  solver.dur(duration, () => {
    step += 4;
    const t = Math.min(1, step / ramp);
    for (let i = KARE.kas; i < KARE.alan; i += 2) frame[i] = t * goal[i];
    if (extra.cene) frame.set(ceneMat(t * extra.cene), KARE.cene);
    hazirla(solver, ag, tissue, control, frame);
    if (!pull) return;
    solver.tutH.set(pull);
    for (let i = 3; i < pull.length; i += 4) {
      solver.tutH[i] *= t * (extra.basinc ? .32 : 1);
      if (extra.cene && t < 1) for (let j = 1; j <= 3; j++) solver.tutH[i - j] *= t;
    }
  }, { ro: extra.cene ? .94 : .978, isin: ramp });
  if (solver.kacak || solver.kurtar || control.bozuk) throw Error('Unstable pose ' + JSON.stringify({channel, extra, escape:solver.kacak, correction:solver.kurtar}));
  const positions = yuzeyGeom(head, ag, alt, solver.u, frame).konum;
  return Float32Array.from({ length: count * 3 }, (_, i) => positions[3 * mapping[Math.floor(i / 3)] + i % 3]);
}

const names = [], chunks = [];
function push(name, field) {
  let max = 0;
  for (const v of field) max = Math.max(max, Math.abs(v));
  if (!(max > 0 && max < .080)) throw Error('Invalid response ' + name + ': ' + max);
  const unit = Math.max(.000029, max / 127);
  const buf = Buffer.alloc(4 + field.length);
  buf.writeFloatLE(unit);
  // Separate axis runs compress well. Suppress sub-30-micron solver noise.
  for (let i = 0; i < field.length; i++) {
    const v = field[i];
    buf.writeInt8(Math.abs(v) < .00003 ? 0 : Math.round(v / unit), 4 + (i % 3) * count + Math.floor(i / 3));
  }
  chunks.push(buf);
  names.push(name);
}

const rest = solve();
function muscle(name, channel, extra) {
  const displacements = solve(channel, extra).map((x, i) => x - rest[i]);
  push(name, displacements);
}
// The GPU splits each bilateral result with a smooth transition across the
// centerline. Defer the same split to decode to keep the shipped data small.
for (const [i, name] of KAS.entries()) {
  if (name !== KASLAR[i].ad) throw Error('Changed muscle order');
  muscle(name, i);
}
for (const degrees of CENE_ALAN) muscle('jaw' + degrees, -1, { cene: degrees });
for (const [key, amount] of Object.entries({ ceneYan: 4, basinc: .8, yutkunma: 1 }))
  muscle(key, -1, { [key]: amount });

// Lids slide over the globe. Sample multiple positions on that path, including
// the age-specific open and fully closed surfaces. At runtime each side has its
// own phase, gaze compensation and lower-lid squeeze.
const base = kurguAl(head);
const inverse = new Int32Array(head.konum.length / 3).fill(-1);
mapping.forEach((v, i) => inverse[v] = i);
for (const age of ANAHTAR) {
  const h = age === 58 ? head : kafaKur({ ...ADAM, yas: age });
  const rig = age === 58 ? base : kurguEs(h, base, age);
  function lids(openness, upper = 0, lower = 0) {
    function params(side) {
      const p = halBul(openness, [0, 0], 0, side);
      p.ust += upper;
      p.alt += lower;
      return age === 58 ? hal58(p) : p;
    }
    const { kose, d } = kapakKayma(h, { L: params('L'), R: params('R') }, rig);
    const result = new Float32Array(3 * count);
    kose.forEach((k, i) => {
      if (inverse[k] >= 0) result.set(d.subarray(3 * i, 3 * i + 3), 3 * inverse[k]);
    });
    return result;
  }
  const open = lids(1);
  push(age + '/rest', open);
  for (const [name, args] of Object.entries({ mid: [.5], shut: [0], wide: [1,-2.6], narrow: [1,3], cheek: [1,0,3] }))
    push(age + '/' + name, lids(...args).map((x, i) => x - open[i]));
}
const packed = gzipSync(Buffer.concat(chunks), { level: 9 }).toString('base64');
const source = [
  '// Generated from Ediz Ege Mercan’s Nobody (MIT) by tools/bake-motion.mjs.',
  'export const vertices = ' + count + ';',
  'export const channels = ' + JSON.stringify(names) + ';',
  'export const payload = ' + JSON.stringify(packed) + ';', '',
].join('\n');
writeFileSync(new URL('../src/studio/motion.generated.ts', import.meta.url), source);
console.log(names.length + ' muscle, jaw, pressure, throat and eyelid shapes. ' + source.length + ' bytes.');
