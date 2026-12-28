import { SCORES } from './repertoire.ts';
import { KAS, type KasAd } from '../huy/kanal.ts';
import type { Identity } from '../identity/recipe.ts';
import { FPS, parseTake, TakePlayer, type Take } from './take.ts';

export const CURVES_FILE = 'motion-curves.json';
export const CURVES_SCHEMA = 'hapa-nobody/motion-curves@1';

// Source abbreviations and action numbers are those of src/fizik/kas.ts.
// The two brow depressors share AU4. They remain independent tracks.
const parts: Record<KasAd,[string,number]> = {
  alin_ic:['innerBrowRaise',1], alin_dis:['outerBrowRaise',2],
  kas_catan:['browKnit',4], inen:['browLower',4],
  goz_dis:['cheekRaise',6], goz_kapak:['lidTighten',7],
  kanat_kaldiran:['noseWrinkle',9], dudak_kaldiran:['upperLipRaise',10],
  elmacik_buyuk:['lipCornerPull',12], gamze:['dimple',14],
  kose_indiren:['lipCornerDepress',15], altdudak_indiren:['lowerLipDepress',16],
  cene_ucu:['chinRaise',17], agiz_dis:['lipPucker',18], agiz_ic:['lipTighten',23],
  gulme:['lipStretch',20], kanat_acan:['nostrilDilate',38],
};

type Curve = {
  unit: 'degree'|'mm'|'fraction'|'relative'|'perSecond';
  values: number[];
  source?: KasAd;
  actionUnit?: number;
};

/** Copy the controller output before the next step mutates it. One sample
 * per output frame. No name, measurements, shape data or solver buffers. */
export function motionCurves(face: Identity, request: Take) {
  const take = parseTake(JSON.stringify(request));
  const player = new TakePlayer(face,take);
  const frameCount = take.seconds*FPS;
  const tracks: Record<string,Curve> = {};
  const add = (key:string, unit:Curve['unit'], value:number, muscle?:KasAd) => {
    if (!Number.isFinite(value)) throw Error('Invalid motion value for '+key);
    const curve = tracks[key] ??= {
      unit, values:[], ...(muscle ? {source:muscle,actionUnit:parts[muscle][1]} : {}),
    };
    curve.values.push(Math.round(value*1e6)/1e6);
  };
  for (let i=0; i<frameCount; i++) {
    const h = player.sample(i), body = h.c.huy;
    add('head.yaw','degree',h.bas[0]);
    add('head.pitch','degree',h.bas[1]);
    add('head.roll','degree',h.bas[2]);
    add('head.x','mm',h.basYer[0]);
    add('head.y','mm',h.basYer[1]);
    add('head.z','mm',h.basYer[2]);
    add('jaw.open','degree',body.cene);
    add('jaw.left','mm',body.ceneYan);
    add('mouth.pressure','fraction',body.basinc);
    add('tongue.retract','fraction',-body.dil[0]);
    add('throat.swallow','fraction',body.yutkunma);
    add('pupil.radius','mm',h.c.rp);
    add('breath.fill','relative',h.nefes.v);
    add('breath.flow','perSecond',h.nefes.akis);
    add('chest.lift','mm',h.nefes.gogus);
    for (let side=0; side<2; side++) {
      const suffix = side===0 ? '.left' : '.right';
      const eye = side===0 ? h.c.goz.L : h.c.goz.R;
      add('shoulder.lift'+suffix,'mm',h.nefes.omuz[side]);
      add('eye.yaw'+suffix,'degree',eye.x);
      add('eye.pitch'+suffix,'degree',eye.y);
      add('eye.closure'+suffix,'fraction',eye.kapali);
      add('eye.upperLidDrop'+suffix,'mm',eye.ust);
      add('eye.lowerLidLift'+suffix,'mm',eye.alt);
      add('eye.lowerLidShift'+suffix,'mm',eye.altYan);
      for (const [index,muscle] of KAS.entries())
        add('muscle.'+parts[muscle][0]+suffix,'fraction',h.c.kas[2*index+side],muscle);
    }
  }
  return {
    schema:CURVES_SCHEMA, fps:FPS, frameCount, take,
    source:{
      title:'Nobody', author:'Ediz Ege Mercan', github:'https://github.com/EddizEge',
      repository:'https://github.com/EddizEge/nobody', credits:'https://github.com/EddizEge/nobody#credits',
      work:'https://lab.edizegemercan.com/play/nobody/', film:'https://lab.edizegemercan.com/posts/nobody/#film',
    },
    space:{
      sides:'Anatomical left and right. +X toward the subject’s left, +Y up, +Z forward.',
      head:'Relative to the resting head. Positive yaw turns left, positive pitch looks up. Roll is the native Hal.bas[2] angle.',
      eyes:'Head-local yaw and pitch. Closure 0 is open and 1 is shut.',
      muscles:'Native drive before tissue solving. Action units identify the source muscle groups. Calibrate amplitudes on the target rig.',
      breath:'Ordinary fill is about 0 to 1. A sigh can exceed 1. Positive flow means inhalation.',
    },
    cues:[
      ...(take.first ? [{frame:FPS,action:take.first}] : []),
      ...(take.second ? [{frame:FPS*(take.seconds/2+.5),action:take.second}] : []),
    ],
    ...(take.motion.reactions ? { reactions:take.motion.reactions.map(l=>({
      ...l,feel:SCORES[l.name].feel,group:SCORES[l.name].group,
    })) } : {}),
    tracks,
  };
}
