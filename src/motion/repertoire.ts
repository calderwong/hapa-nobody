// A score is data, not executable input. Each beat ramps up, holds and releases
// in seconds. Positive yaw turns to the actor's left. Pairs are [left, right].
// Amounts are targets in the source rig, before its age and velocity limits.
type Pair = number | [number,number];
type Both = 'innerBrow'|'outerBrow'|'knit'|'lowerBrow'|'cheek'|'tightLid'|
  'wrinkle'|'upperLip'|'smile'|'dimple'|'frown'|'lowerLip'|'chin'|'pucker'|
  'press'|'stretch'|'nostril'|'upperLid'|'lowerLid'|'shoulders';
type Single = 'jaw'|'jawSide'|'pressure'|'pitch'|'yaw'|'tilt'|'forward'|
  'rise'|'chest'|'swallow'|'lookX'|'lookY'|'light'|'contact'|'wind'|'wet';
type Targets = Partial<Record<Both,Pair> & Record<Single,number>>;
const beat = (at:number, attack:number, hold:number, release:number, drive:Targets,
    blink?:'blink'|'startle') => ({at,attack,hold,release,drive,...(blink ? {blink} : {})});
export type Beat = ReturnType<typeof beat>;
export const GROUPS = ['Emotion','Response','Environment'] as const;
type Group = typeof GROUPS[number];
const score = (group:Group, title:string, feel:string, ...beats:Beat[]) => ({group,title,feel,beats});
const feeling = (name:string,...beats:Beat[]) => score('Emotion',name,name.toLowerCase(),...beats);
const answer = (title:string,feel:string,...beats:Beat[]) => score('Response',title,feel,...beats);
const weather = (title:string,feel:string,...beats:Beat[]) => score('Environment',title,feel,...beats);

// "feel" is a short semantic hint for consumers such as Hapa Embody. Preserve
// the beats and sampled curves when the timing or side of the face matters.
export const SCORES = {
  smile: feeling('Smile',
    beat(0,.37,.78,.85,{smile:[.86,.71],cheek:.47,dimple:.34,frown:-.6,press:-.3}),
    beat(.16,.45,.24,.66,{lowerLid:.22,pitch:2.1,outerBrow:.13,tilt:-1.9})),
  laugh: feeling('Laugh',
    beat(0,.29,1.04,.82,{smile:.98,cheek:.64,lowerLid:.44,tightLid:.38,upperLip:.37,jaw:9,chin:-.25}),
    beat(.11,.34,.14,.69,{pitch:6.8,forward:-6,shoulders:4}),
    ...[.31,.62,.88,1.12].map((at,i)=>beat(at,.09,.015,.15,
      {jaw:8-i*1.5,chest:4-i*.55,nostril:.45,upperLid:.16}))),
  wonder: feeling('Wonder',
    beat(0,.23,1.34,.57,{lookX:-6,lookY:10,innerBrow:.74,outerBrow:.59,upperLid:-.19}),
    beat(.21,.43,.77,.74,{jaw:5,pucker:.35,pitch:5,tilt:3.6,forward:4})),
  surprise: feeling('Surprise',
    beat(0,.13,.31,.61,{innerBrow:1.09,outerBrow:.97,upperLid:-.38,shoulders:6,forward:-11,pitch:3.8}),
    beat(.09,.18,.49,.53,{jaw:14,lowerLip:.45,pucker:.36,nostril:.56,smile:-.55}),
    beat(1.1,.23,.02,.37,{press:.31,pitch:-2.8},'blink')),
  shy: feeling('Shy',
    beat(0,.27,.6,.63,{smile:[.72,.39],cheek:.28,dimple:.47,press:.27}),
    beat(.23,.18,.79,.38,{lookX:11,lookY:-13,upperLid:.09},'blink'),
    beat(.34,.44,.47,.81,{pitch:-6.7,tilt:6,yaw:4,shoulders:[2,5]})),
  sad: feeling('Sad',
    beat(0,.52,1.19,.79,{innerBrow:1.1,outerBrow:-.27,knit:.53,frown:.92,chin:.62,smile:-1,press:.26}),
    beat(.27,.47,.83,.76,{lookY:-11,upperLid:.15,shoulders:-3,pitch:-7,tilt:-2.5})),
  concern: feeling('Concern',
    beat(0,.34,1.24,.65,{innerBrow:.84,knit:.51,cheek:.22,frown:.42,smile:-.72,chin:.35}),
    beat(.16,.38,.69,.71,{forward:10,tilt:4,jaw:3.6,contact:1}),
    beat(1.58,.17,.08,.32,{press:.32,swallow:.53})),
  angry: feeling('Angry',
    beat(0,.31,1.19,.59,{knit:1,lowerBrow:.67,innerBrow:-.5,nostril:.67,tightLid:.59,smile:-1,press:.66,chin:.38}),
    beat(.16,.29,.87,.69,{pitch:-4.8,forward:11,contact:1,shoulders:3,upperLid:-.1})),
  disgust: feeling('Disgust',
    beat(0,.24,.73,.49,{wrinkle:.97,upperLip:[.94,.68],tightLid:.5,cheek:.41,lowerLip:.35,knit:.61,smile:-.86}),
    beat(.14,.34,.36,.67,{pitch:4,yaw:-6,jaw:4.5,forward:-8,tilt:-4})),
  doubt: feeling('Doubt',
    beat(0,.25,.94,.52,{outerBrow:[1.2,-.34],innerBrow:[.68,-.16],lowerBrow:[0,.42],
      upperLid:[-.16,.19],lowerLid:[.12,.39],dimple:[.1,.63]}),
    beat(.14,.47,.62,.59,{jawSide:-2.5,yaw:5,tilt:-7,lookX:-8,press:.31})),
  focus: feeling('Focus',
    beat(0,.36,1.34,.67,{knit:.7,press:.51,lowerLid:.31,cheek:.29,smile:-.6,contact:1}),
    beat(.17,.46,.69,.81,{pitch:-3.2,forward:12,upperLid:.07,lowerBrow:.28})),
  relaxed: feeling('Relaxed',
    beat(0,.54,.82,.81,{upperLid:.22,smile:.26,innerBrow:-.23,knit:-.51,tightLid:-.31}),
    beat(.19,.72,.43,.89,{jaw:3.7,shoulders:-4,tilt:3,pitch:2,forward:-6,chest:-1.7})),
  lookedAt: answer('Someone looks over','smile',
    beat(0,.093,1.8,.18,{contact:1}),
    beat(.19,.21,.19,.32,{outerBrow:.54,innerBrow:.45,pitch:2.1}),
    beat(.53,.34,.49,.53,{smile:[.59,.43],cheek:.27,tilt:2.3,pitch:-2.5})),
  spokenTo: answer('Someone speaks','wonder',
    beat(0,.14,1.88,.23,{lookX:-8,lookY:2.3,outerBrow:.35,innerBrow:.22}),
    beat(.12,.29,1.09,.64,{yaw:-7,tilt:-4,forward:6,jaw:3.2}),
    beat(.61,.16,.05,.23,{pitch:-6,jaw:-3.6},'blink'),
    beat(1.06,.15,.05,.27,{pitch:-3.4,smile:.39})),
  touched: answer('Touch on left cheek','surprise',
    beat(0,.15,.23,.46,{upperLid:[.74,.1],lowerLid:[.71,.1],cheek:[.87,.1],
      wrinkle:[.48,0],shoulders:[6,1],yaw:-6,tilt:-5,forward:-4}),
    beat(.34,.18,.6,.47,{lookX:15,outerBrow:[.61,.31],jawSide:1.8}),
    beat(.82,.33,.38,.65,{smile:[.67,.43],dimple:.27,yaw:5.5})),
  startled: answer('Sudden movement','surprise',
    beat(0,.09,.05,.38,{shoulders:11,pitch:-6,forward:-15,press:.6},'startle'),
    beat(.21,.18,.37,.61,{upperLid:-.34,outerBrow:.99,innerBrow:.97,nostril:.43,jaw:10,pitch:4}),
    beat(1.13,.23,.09,.3,{swallow:.89,chin:.31,press:.4})),
  light: weather('Bright light','focus',
    beat(0,.07,1.27,.29,{light:1},'blink'),
    beat(.08,.27,1.11,.61,{upperLid:.43,lowerLid:.53,cheek:.73,tightLid:.72,lowerBrow:.37,
      pitch:-5,yaw:7,lookY:-7,forward:-8})),
  cold: weather('Cold air','concern',
    beat(0,.33,1.61,.63,{shoulders:9,pitch:-5,forward:-5,knit:.47,cheek:.31,tightLid:.24,press:.54}),
    ...[.43,.66,.84,1.32,1.51,1.71].map((at,i)=>beat(at,.053,0,.106,
      {jaw:2.6,chest:1.6,jawSide:i%2 ? -.74 : .74,chin:.46}))),
  wind: weather('Crosswind','focus',
    beat(0,.19,.89,.61,{wind:-1,yaw:-10,lookX:7,tilt:-5,forward:-7,upperLid:[.38,.17],
      lowerLid:[.41,.28],cheek:[.71,.49],press:.46,shoulders:[6,2]}),
    beat(.79,.18,.41,.54,{upperLid:.19,wrinkle:.33,pitch:-4,lookY:-6},'blink')),
  rain: weather('Rain on the face','surprise',
    beat(.08,.65,1.14,1.18,{wet:1}),
    beat(0,.15,.34,.45,{pitch:5,lookY:11,innerBrow:.55,outerBrow:.52,jaw:4}),
    beat(.55,.17,.36,.32,{cheek:.69,tightLid:.8,upperLid:.76,pitch:-6,shoulders:5},'blink'),
    beat(1.08,.21,.17,.52,{yaw:7,wrinkle:.61,pucker:.39,upperLid:.18,tilt:5},'blink')),
  heat: weather('Heat','relaxed',
    beat(0,.51,1.2,.66,{upperLid:.27,shoulders:-4,outerBrow:.17,nostril:.49,pitch:4,tilt:-4}),
    beat(.34,.44,.74,.61,{jaw:8,pucker:.57,pressure:.2,chest:-1.9}),
    beat(1.82,.25,.03,.36,{swallow:.7,press:.29})),
  smoke: weather('Smoke','disgust',
    beat(0,.18,.76,.57,{wrinkle:.8,upperLip:.51,upperLid:.38,tightLid:.69,lowerLid:.55,
      yaw:10,forward:-9,knit:.56},'blink'),
    ...[.56,1.09].map(at=>beat(at,.12,.05,.24,{pitch:-7.5,jaw:9,chest:-4.3,shoulders:5,nostril:.66},'blink'))),
  noise: weather('Noise to the right','surprise',
    beat(0,.09,.12,.29,{shoulders:[4,9],forward:-8,pitch:-4},'startle'),
    beat(.12,.11,1.02,.46,{lookX:-25,lookY:4,outerBrow:.67,upperLid:-.17}),
    beat(.27,.27,.74,.64,{yaw:-14,tilt:-5,press:.36,innerBrow:[.7,.38]})),
} as const;
export type Reaction = keyof typeof SCORES;
export type Layer = { name:Reaction; strength:number; frame:number; speed:number };
export const reactions = Object.keys(SCORES) as Reaction[];
export const layer = (name:Reaction, strength=88, frame=6, speed=100):Layer => ({name,strength,frame,speed});

export function readLayers(input:unknown):Layer[] {
  if (!Array.isArray(input) || input.length<1 || input.length>2) throw Error('Choose one or two reactions.');
  return input.map(l => {
    if (!l || typeof l!=='object' || Array.isArray(l) || typeof l.name!=='string' ||
        !Object.hasOwn(SCORES,l.name) || Object.keys(l).length!==4 ||
        !Number.isInteger(l.strength) || l.strength<0 || l.strength>150 ||
        !Number.isInteger(l.frame) || l.frame<0 || l.frame>72 ||
        !Number.isInteger(l.speed) || l.speed<65 || l.speed>160)
      throw Error('A reaction needs a known name, strength 0–150, start frame 0–72 and speed 65–160.');
    return layer(l.name,l.strength,l.frame,l.speed);
  });
}
export const reactionLabel = (layers?:Layer[]) => layers?.map(l=>SCORES[l.name].title+' '+l.strength+'%').join(' + ') ?? '';
export function repertoire() {
  return {schema:'hapa-nobody/reactions@1', fps:24,
    clock:'Beats in seconds from frame/24. Multiply time by speed/100 and drive by strength/100.',
    units:{paired:'Anatomical left and right. A single value drives both sides.',
      angles:'Degrees. Yaw and lookX turn left, pitch and lookY up, tilt toward left shoulder.',
      mm:['forward','rise','shoulders','jawSide','chest'], jaw:'Degrees open',
      channels:'Relative muscle and lid targets before age, limits and damping. Negative values relax opposing actions.',
      contact:'Attend to the camera. Light drives the pupil. Wind bends hair and wet darkens the strands.'},
    presets:SCORES };
}
