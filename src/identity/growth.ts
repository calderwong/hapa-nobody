import type { Groom } from './traits.ts';

export const ZONES = ['scalp','beard','brows','lashes'] as const;
export type Zone = typeof ZONES[number];
export const FIELDS = {
  length:['Cut length %',0,220], rate:['Growth rate %',0,180],
  line:['Hairline',-100,100], density:['Density %',0,155], gray:['Extra gray %',0,100],
  wet:['Wetness %',0,100], wind:['Crosswind',-100,100],
} as const;
export type Field = keyof typeof FIELDS;
export const fields = Object.keys(FIELDS) as Field[];
export const STYLES = ['natural','fade','side','part','brush','fringe','goatee','moustache','jaw'] as const;
export type Style = typeof STYLES[number];
type Setting = Record<Field,number> & { style:Style };
export type Cut = { at:number; zone:Zone } & Partial<Setting>;
export type Care = {week:number; cuts:Cut[]};
export type Growth = Setting & { extra:number; cap:number; last:number };
export const WEEKS = 12;
export const MAX_CUTS = 12;

// Artistic growth rates (mm/week) for the short-hair rig. Keep each strand
// inside the source rig's short segment budget.
const growth = { scalp:1.95, beard:1.18, brows:.26, lashes:.18 };
const caps = { scalp:36, beard:18, brows:10, lashes:9 };
const looks = {
  scalp:{
    'Clipper cut':{length:8,style:'natural',wet:0,wind:0},
    'Short fade':{length:104,style:'fade',wet:0,wind:0},
    'Side sweep':{length:186,style:'side',wet:14,wind:0},
    'Center part':{length:210,style:'part',wet:9,wind:0},
    'Brush up':{length:154,style:'brush',wet:0,wind:0},
    'Fringe':{length:215,style:'fringe',wet:5,wind:0},
    'Rain swept':{length:168,style:'side',wet:92,wind:-57},
    'Shave':{length:0,style:'natural'},
  },
  beard:{
    'Clean shave':{length:0,style:'natural'},'Stubble':{length:74,style:'natural'},
    'Full beard':{length:220,density:137,style:'natural'},'Goatee':{length:204,style:'goatee'},
    'Moustache':{length:218,style:'moustache'},'Jawline':{length:174,style:'jaw'},
  },
  brows:{'Trim':{length:60,line:24,density:79},'Feather':{length:147,line:-28,density:114},'Full':{length:116,line:-16,density:152}},
  lashes:{'Fine':{length:75,line:24,density:74},'Long':{length:159,line:-20,density:128},'Full':{length:125,line:-10,density:152}},
} as const;
export const cutsFor = (zone:Zone):Record<string,Partial<Setting>> => looks[zone];
function validStyle(zone:Zone, style:unknown) {
  return typeof style==='string' && (style==='natural' || Object.values(cutsFor(zone)).some(x=>x.style===style));
}
export function readCare(value:unknown):Care {
  const v = value as Care;
  const week = (x:number)=>Number.isInteger(x) && x>=0 && x<=WEEKS;
  if (!v || typeof v!=='object' || Array.isArray(v) || Object.keys(v).length!==2 ||
      !week(v.week) || !Array.isArray(v.cuts) || v.cuts.length>MAX_CUTS)
    throw Error('Choose a 0–12 week groom with up to 12 changes.');
  const seen = new Set<string>();
  const cuts = v.cuts.map(c=>{
    if (!c || typeof c!=='object' || Array.isArray(c) || !week(c.at) || !ZONES.includes(c.zone) ||
        Object.keys(c).length<3) throw Error('Invalid grooming change.');
    const id = c.zone+c.at;
    if (seen.has(id)) throw Error('Keep one change per area per week.');
    seen.add(id);
    const cut:Cut = {at:c.at,zone:c.zone};
    for (const key of Object.keys(c)) {
      if (key==='at'||key==='zone') continue;
      if (key==='style' && validStyle(c.zone,c.style)) { cut.style = c.style; continue; }
      if (!Object.hasOwn(FIELDS,key)) throw Error('Unknown grooming field or style.');
      const k = key as Field, n = c[k]!;
      if (!Number.isInteger(n) || n<FIELDS[k][1] || n>FIELDS[k][2]) throw Error('Grooming control out of range.');
      cut[k] = n;
    }
    return cut;
  });
  return {week:v.week,cuts:cuts.sort((a,b)=>a.at-b.at || ZONES.indexOf(a.zone)-ZONES.indexOf(b.zone))};
}

// A color or weather change never cuts a strand. Only changing the cut
// length resets accumulated growth.
export function atWeek(groom:Groom,zone:Zone):Growth {
  const state:Growth = { style:'natural',length:zone==='scalp'?groom.scalp:zone==='beard'?groom.stubble:100,
    rate:100,line:0,density:100,gray:0,wet:0,wind:0,extra:0,cap:caps[zone],last:0 };
  const plan = groom.care;
  if (!plan) return state;
  let from = 0;
  function grow(to:number) { state.extra += (to-from)*growth[zone]*state.rate/100; from = to; }
  for (const cut of plan.cuts) {
    if (cut.zone!==zone || cut.at>plan.week) continue;
    grow(cut.at);
    if (cut.length!==undefined) { state.extra=0; state.last=cut.at; }
    if (cut.style) state.style=cut.style;
    for (const k of fields) if (cut[k]!==undefined) state[k]=cut[k];
  }
  grow(plan.week);
  state.extra = Math.min(state.cap,state.extra);
  return state;
}
export const profile = (groom:Groom) => ZONES.map(zone=>atWeek(groom,zone));
export function record(plan:Care,zone:Zone,patch:Partial<Setting>):Care {
  const prev = plan.cuts.find(c=>c.at===plan.week && c.zone===zone);
  return readCare({week:plan.week,cuts:[...plan.cuts.filter(c=>c!==prev),{at:plan.week,zone,...prev,...patch}]});
}

const unit = (x:number)=>Math.max(0,Math.min(1,x));
const smooth = (x:number)=>{ const u=unit(x); return u*u*(3-2*u); };
// Stable head coordinates in mm, never screen space. Positive line removes
// hair along the current boundary. Negative line fills existing edge roots.
export function coverage(c:Growth,kind:number,X:number,y:number,z:number) {
  const x = Math.abs(X), line=c.line*.01;
  let edge=1;
  if (kind===0 && z>0) {
    const temples = unit((x-21)/44);
    const distance = y-(68-32*temples*temples);
    edge = line>0 ? 1-smooth(z/25)*smooth((line*35-distance)/9)*unit(line*4) : 1-line*.46*unit(1-distance/25);
  } else if (kind===1) {
    const lip = unit((y+44)/5)*unit((34-x)/6);
    const chin = unit((35-x)/8);
    if (c.style==='goatee') edge = chin;
    if (c.style==='moustache') edge = lip;
    if (c.style==='jaw') edge = smooth((-y-38+(x-30)*.45)/17)*(1-lip);
    edge *= line>0 ? 1-smooth((y+23+line*32)/9)*unit(line*4)*(1-lip) : 1-line*.39;
  } else if (kind>=2) edge = line>0 ? 1-smooth((x-49+line*21)/6)*unit(line*4) : 1-line*.44;
  return edge*c.density*.01;
}
export function strandLength(c:Growth,kind:number,base:number,y:number) {
  const fade = kind===0 && c.style==='fade' ? .15+.85*smooth((y-30)/66) : 1;
  return Math.min(c.cap,base*c.length*.01+c.extra)*fade;
}
