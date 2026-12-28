import type { Point } from '../identity/reference.ts';
import type { Hair } from '../identity/recipe.ts';

type Frame={width:number;height:number;data:ArrayLike<number>};
type RGB=[number,number,number];
export type Appearance={pigment:number;flush:number;hair?:Hair};

// Sample small regions relative to the eye line, before any marks are drawn.
// These are art controls for the current lighting, never stored pixel values.
export function colors(frame:Frame,left?:Point,right?:Point):Appearance|undefined {
  if (!left||!right) return;
  const dx=right[0]-left[0],dy=right[1]-left[1],d=Math.hypot(dx,dy);
  if (!(d>=26)||Math.abs(dy)>.38*Math.abs(dx)) return;
  const sample=(u:number,v:number)=>{
    const x=Math.round(left[0]+dx*u-dy*v),y=Math.round(left[1]+dy*u+dx*v);
    const radius=Math.min(12,Math.max(1,Math.round(.045*d)));
    if (x<radius||x+radius>=frame.width||y<radius||y+radius>=frame.height) return;
    const pixels:RGB[]=[];
    for(let j=y-radius;j<=y+radius;j++)for(let i=x-radius;i<=x+radius;i++) {
      const k=(j*frame.width+i)*4;
      if(frame.data[k+3]>240) pixels.push([frame.data[k],frame.data[k+1],frame.data[k+2]]);
    }
    if (pixels.length>=radius*radius*3) return median(pixels);
    return;
  };
  const valid=(p:RGB|undefined):p is RGB=>!!p;
  // Require multiple agreeing patches. Skip very dark, monochrome and
  // strongly tinted lighting rather than fitting it to the pigment control.
  const patches=[sample(.26,-.74),sample(.74,-.74),sample(.5,-.5),sample(-.06,.39),sample(1.06,.39)]
    .filter(valid).filter(([r,g,b])=>r>65&&r>b+10&&g>b*.84&&g>r*.4&&r>=g);
  if(patches.length<3) return;
  const [r,g]=median(patches);
  if (patches.filter(p=>Math.abs(p[0]-r)<42).length<3) return;
  const pigment=Math.round(Math.max(-70,Math.min(90,(236-r)/(r>=236 ? .48 : 1.13))));
  const flush=Math.round(Math.max(-42,Math.min(42,(.77-.0011*pigment-g/r)*660)));
  const out:Appearance={pigment,flush};
  const crown=[sample(.16,-1.41),sample(.5,-1.48),sample(.84,-1.41)].filter(valid);
  if (crown.length===3) {
    const [a,b,c]=median(crown);
    const tone=(a+b+c)/3;
    if (a>=b*.95&&b>=c*.9&&a<r*.85&&crown.every(p=>Math.abs(p[0]-a)<48)) {
      out.hair=tone<48?'ebony':a-c<25&&tone>103?'silver':tone>121?'blond':
        a-c>54&&a-b>32?'copper':'chestnut';
    }
  }
  return out;
}
function median(samples:RGB[]):RGB {
  return [0,1,2].map(i=>samples.map(p=>p[i]).sort((a,b)=>a-b)[Math.floor(samples.length/2)]) as RGB;
}
