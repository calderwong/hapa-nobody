import type { Mesh } from './model.ts';
import type { Identity, View } from '../identity/recipe.ts';
import type { Picture } from './render.ts';
import { shades } from '../identity/hair.ts';
import { coverage as densityAt, profile, strandLength } from '../identity/growth.ts';
import { UNCUT } from '../identity/traits.ts';

const unit = (v: number) => Math.max(0, Math.min(1, v));
const STEP = 12;
// Build the inexpensive groom only for portraits. Roots stay on the original
// triangles. Tangent coordinates deform with the skin and survive head turns,
// changes in camera, occlusion, jaw rotation and unilateral expressions.
export function follicles(mesh: Mesh, person: Identity, age: number) {
  const { rest: r, faces: f, mask: m } = mesh;
  const groom = person.groom ?? UNCUT;
  const weekly = groom.care ? profile(groom) : undefined;
  const grey = unit((age - 38) / 46);
  const palette = !person.hair || person.hair === 'natural' ? [59,43,35] : shades[person.hair].preview;
  const isAdult = unit((age - 15) / 9);
  const intro = unit((48 - age) / 24);
  const roots: number[] = [];
  let state = person.seed ^ 199871;
  function random() {
    state = Math.imul(1664525, state) + 1013904223 | 0;
    return (state >>> 0) / 4294967296;
  }
  for (let i = 0; i < f.length; i += 3) {
    const a = f[i], b = f[i+1], c = f[i+2];
    const coverage = (m[a*4+3] + m[b*4+3] + m[c*4+3]) / 765;
    const brow = (m[a*4+1] + m[b*4+1] + m[c*4+1]) / 765;
    if (coverage + brow < .04) continue;
    const j = 3*a, k = 3*b, l = 3*c;
    const x = r[k]-r[j], y = r[k+1]-r[j+1], z = r[k+2]-r[j+2];
    const u = r[l]-r[j], v = r[l+1]-r[j+1], w = r[l+2]-r[j+2];
    const nx = y*w-z*v, ny = z*u-x*w, nz = x*v-y*u;
    const det = nx*nx + ny*ny + nz*nz;
    if (det < 1e-17) continue;
    const area = Math.sqrt(det) * 5e5;
    const forehead = (r[j+1] > -.014 && (r[j+1] > .016 || Math.abs(r[j]) > .052)) || r[j+2] < -.027;
    const kind = brow > coverage ? 2 : forehead ? 0 : 1;
    const count = Math.min(120, Math.floor(random() + area * (kind === 2 ? brow * 1.35 : coverage * (kind ? .32 : .27))));
    if (!count) continue;
    const xx = x*x + y*y + z*z, yy = u*u + v*v + w*w, xy = x*u + y*v + z*w;
    const side = Math.sign(r[j]);
    const top = unit((r[j+1] - .037) * 17);
    const care = weekly?.[kind];
    const base = kind===0 ? 3.9+3.6*top+3.2*intro : kind===1 ? 1.54 : 3.4;
    const length = care ? .001*strandLength(care,kind,base,r[j+1]*1000) : kind === 0 ? (.0039 + .0036 * top + .0032 * intro) * groom.scalp/100 :
      kind === 1 ? .00154 * groom.stubble/100 : .0034;
    const density = care ? (kind===0 ? .73*unit(length/.0029) : kind===1 ? .38*isAdult*unit(length/.00095) : .44*groom.brows*.01*unit(length/.0015)) :
      kind === 2 ? .44 * groom.brows/100 :
      kind === 1 ? .33 * isAdult * unit(groom.stubble / 60) : .71 * (.82 + .18 * intro) * unit(groom.scalp / 38);
    for (let n = 0; n < count; n++) {
      let s = random(), t = random();
      if (s+t > 1) { s = 1-s; t = 1-t; }
      const jitter = random() - .5;
      // Comb the temples down and the top back. Brows follow the sloping
      // orbital ridge, stubble follows the jaw instead of facing the camera.
      let dx = kind === 2 ? side : kind === 0 ? -.32*top + .86*jitter : side*.26 + .9*jitter;
      let dy = kind === 2 ? .42 - unit(Math.abs(r[j]) * 25 - .44) * .81 + .52*jitter :
        kind === 1 ? -.94 : -1 + 1.32 * top + jitter*.38;
      let dz = kind === 2 ? -.2 : kind === 1 ? .45*jitter : -.35 - .68*top;
      const X = (r[j]+x*s+u*t)*1000, Y = (r[j+1]+y*s+v*t)*1000, Z = (r[j+2]+z*s+w*t)*1000;
      const wet = (care?.wet ?? 0)*.01;
      if (care && kind===0) {
        const amount = unit(top*1.6);
        if (care.style==='side') { dx-=1.95*amount; dz+=.64*amount; }
        if (care.style==='part') { dx+=amount*(.32+side*1.9); dz+=.75*amount; }
        if (care.style==='fringe' && Z>0) { dz+=2.8*amount; dy-=1.28*amount; }
        if (care.style==='brush') { dy+=1.3*amount; dx*=.54; }
      }
      dy-=wet*(kind===2?.24:.48);
      const alpha = dx*x + dy*y + dz*z, beta = dx*u + dy*v + dz*w;
      const a1 = (alpha*yy - beta*xy) / det, a2 = (beta*xx - alpha*xy) / det;
      const len = Math.min(care ? .001*care.cap : Infinity,length * (.52 + .84 * random()));
      const g = len / Math.sqrt(Math.max(.013, alpha*a1 + beta*a2));
      const lift = len * (kind === 2 ? .20 : kind === 1 ? .68 : .31 + .25 * random()) *
        (1-.64*wet)*(care?.style==='brush'?1.78:1);
      const glint = .69 + random()*.56;
      const fade = grey * (kind === 2 ? .32 : .62);
      const white = random() < fade+(1-fade)*(care?.gray??0)*.01 ? 1 : 0;
      const opacity = care ? density*densityAt(care,kind,X,Y,Z) : density;
      roots.push(j,k,l,s,t,g*a1,g*a2,lift,glint*(1-.33*wet)*(care && white ? .83 : 1),white,opacity,kind);
    }
  }
  // Lashes start on the upper and lower eyelid rims taken directly from
  // kafa.egri. Use the animated edge even when the eye is completely shut.
  if (weekly) {
    const c = weekly[3];
    mesh.rims.forEach((edge,q)=>{
      const low = q%2, side=q<2?1:-1;
      for (let j=3;j<edge.length-2;j++) for(let k=0;k<(low?2:4);k++) {
        const a=3*edge[j], b=3*edge[j+1], u=(k+random())/(low?2:4), f=(j+u)/36;
        const span = Math.sin(f*Math.PI);
        const len = .001*strandLength(c,3,(low?2.9:4.6)*(.6+.4*span)*(.7+.39*random()),0);
        const strength=densityAt(c,3,r[a]*1000,0,0)*span*(low?.41:.65)*unit(len/.001);
        const x=side*(.95*f-.25+.18*random()), y=(low?-.51:.31)+.12*random()-.002*c.wet;
        roots.push(a,b,b,u,0,x*len,y*len,len,.64-.0019*c.wet,random()<c.gray*.01?1:0,strength,3+q);
      }
    });
  }
  return { roots: Float32Array.from(roots), palette, grey, weekly };
}
export type Fibers = ReturnType<typeof follicles>;

export function hairPass(frame: Picture, p: Float32Array, normals: Float32Array, z: Float32Array,
  fibers: Fibers, view: View, scale: number, collar: Float32Array, draft: boolean,
  axes:Float32Array, blink:number[], seconds:number, weather:{wind:number;wet:number}) {
  const { roots: q, palette, grey, weekly } = fibers;
  const gust = .75 + .15*Math.sin(3.2*seconds) + .10*Math.sin(7.5*seconds+.67);
  const { data, width, height } = frame;
  const zoom = height * view.zoom / 31.9, rise = zoom * scale;
  const lx = Math.sin(view.light * Math.PI / 180), ly = Math.sin(view.elevation * Math.PI / 180);
  const lz = Math.cos(view.light * Math.PI / 180) * Math.cos(view.elevation * Math.PI / 180);
  const stride = width < 190 ? 3 : draft && width < 360 ? 2 : 1;
  // Sample subpixel strands against the triangle depth buffer, using the same
  // stable root set every frame. Blend the four neighbours to avoid crawling.
  function ink(x:number,y:number,depth:number,a:number,r:number,g:number,b:number) {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const j = y*width+x;
    if (z[j] > depth + .00065) return;
    const k = 4*j, base = data[k+3] / 255;
    const combined = a + base * (1-a);
    if (combined < .002) return;
    const amount = a / combined;
    data[k] += (r - data[k])*amount;
    data[k+1] += (g - data[k+1])*amount;
    data[k+2] += (b - data[k+2])*amount;
    data[k+3] = 255*combined;
  }
  for (let i=0; i<q.length; i+=STEP*stride) {
    const a=q[i], b=q[i+1], c=q[i+2], u=q[i+3], v=q[i+4], om=1-u-v;
    if (om*collar[a/3]+u*collar[b/3]+v*collar[c/3] > -.003) continue;
    const nz = om*normals[a+2]+u*normals[b+2]+v*normals[c+2];
    const kind = q[i+11], lash=kind>=3, style = weekly?.[Math.min(kind,3)];
    if ((!lash && nz < -.19) || !q[i+10]) continue;
    const nx = om*normals[a]+u*normals[b]+v*normals[c];
    const ny = om*normals[a+1]+u*normals[b+1]+v*normals[c+1];
    const x = om*p[a]+u*p[b]+v*p[c], y = om*p[a+1]+u*p[b+1]+v*p[c+1];
    const d = om*p[a+2]+u*p[b+2]+v*p[c+2];
    const m=q[i+5], n=q[i+6], h=q[i+7];
    let dx=m*(p[b]-p[a])+n*(p[c]-p[a])+nx*rise*h;
    let dy=m*(p[b+1]-p[a+1])+n*(p[c+1]-p[a+1])-ny*rise*h;
    let dz=m*(p[b+2]-p[a+2])+n*(p[c+2]-p[a+2])+nz*scale*h;
    if (lash) {
      const up=n-((kind-3)%2 ? 0 : .66*blink[kind<5?0:1]*h);
      dx=rise*(axes[0]*m+axes[3]*up+axes[6]*h);
      dy=-rise*(axes[1]*m+axes[4]*up+axes[7]*h);
      dz=scale*(axes[2]*m+axes[5]*up+axes[8]*h);
    }
    const wind = Math.max(-1,Math.min(1,(style?.wind??0)*.01+weather.wind))*gust*
      (kind===0?.94:kind===1?.48:.25)*(1-.5*Math.max(weather.wet,(style?.wet??0)*.01));
    const bend = wind ? wind*Math.hypot(dx/rise,dy/rise,dz/scale) : 0;
    // Long strands sag with gravity and taper toward a swept tip. Keep
    // roots fixed. The same coordinates are reused for every live frame.
    const fall = style && kind<2 ? unit((h-.002)/.009)*h*(.37+.002*style.wet) : 0;
    const steps = Math.min(78, Math.max(1, Math.ceil(Math.sqrt(dx*dx+dy*dy)+(Math.abs(bend)+fall)*rise)));
    const strength = Math.min(.83, q[i+10] * stride * Math.min(1, 1.45 * width / 550));
    const illum = q[i+8] * (1-.29*weather.wet) * (.68 + .43 * Math.sqrt(view.fill*.01) + .59 * unit(nx*lx+ny*ly+nz*lz));
    const silver = q[i+9] * .82 + grey*.09;
    const r = (palette[0]*(1-silver) + 174*silver) * illum;
    const g = (palette[1]*(1-silver) + 165*silver) * illum;
    const blue = (palette[2]*(1-silver) + 154*silver) * illum;
    for (let j=0; j<steps; j++) {
      const t=(j+.5)/steps, arc = (lash?.12:.48) * t * (1-t) * h, tip=bend*t*t;
      const xx=x+t*dx+arc*nx*rise+tip*axes[0]*rise, yy=y+t*dy-arc*ny*rise-tip*axes[1]*rise+fall*t*t*rise;
      const dd=d+dz*t+arc*nz*scale+tip*axes[2]*scale;
      const px = Math.floor(xx), py = Math.floor(yy), f=xx-px, g1=yy-py;
      const coverage = strength * (1-(style?.90:.64)*t*t);
      ink(px,py,dd,coverage*(1-f)*(1-g1),r,g,blue);
      ink(px+1,py,dd,coverage*f*(1-g1),r,g,blue);
      ink(px,py+1,dd,coverage*(1-f)*g1,r,g,blue);
      ink(px+1,py+1,dd,coverage*f*g1,r,g,blue);
    }
  }
}
