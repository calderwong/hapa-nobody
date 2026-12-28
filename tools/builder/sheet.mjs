import { resolve } from '../../src/identity/recipe.ts';
import { portrait } from '../../src/studio/print.ts';
import { png } from '../png.mjs';

const width=200,height=250;
export function fitted(mesh,r) {
  const view={...r.view,yaw:0,pitch:0,zoom:94,finish:'portrait',background:'slate'};
  return png(portrait(mesh,{person:resolve(r),view},width));
}
export function thumbnail(frame) {
  const data=new Uint8ClampedArray(width*height*4);
  const w=frame.width,h=frame.height,k=Math.min(width/w,height/h,1);
  const tw=Math.max(1,Math.round(k*w)),th=Math.max(1,Math.round(k*h));
  const ox=(width-tw)>>1,oy=(height-th)>>1;
  for (let y=0;y<th;y++) for (let x=0;x<tw;x++) {
    const u=Math.floor(x*w/tw),v=Math.floor(y*h/th);
    const endX=Math.ceil((x+1)*w/tw),endY=Math.ceil((y+1)*h/th);
    const offset=((oy+y)*width+ox+x)*4;
    for (let c=0;c<3;c++) {
      let sum=0;
      for (let j=v;j<endY;j++) for (let i=u;i<endX;i++) sum+=frame.data[4*(j*w+i)+c];
      data[offset+c]=sum/((endX-u)*(endY-v));
    }
    data[offset+3]=255;
  }
  return png({width,height,data});
}
const number=n=>Number.isFinite(n)?String(n):'unknown';
const escape=v=>String(v).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
export function sheet(report) {
  const {results,counts,lineups}=report;
  const style=`
  *{box-sizing:border-box}body{margin:auto;background:#0c131f;color:#f4f1eb;font:15px/1.48 system-ui;max-width:1480px;padding:clamp(16px,4vw,48px)}
  h1,h2{font-family:Georgia,serif;font-weight:normal;margin:0}h1{font-size:clamp(29px,5vw,54px);line-height:1.1;margin-bottom:12px}
  p{margin:9px 0;color:#ced9e7}h2{font-size:25px}a,summary{color:#f6c96d}small{color:#aab9cf}b{font-weight:600}
  header{max-width:850px;margin-bottom:24px}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(362px,100%),1fr));gap:16px}
  article{border:1px solid #35425a;background:#121b28;padding:18px;border-radius:12px;overflow-wrap:anywhere;break-inside:avoid}
  .pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;margin:16px 0}figure{margin:0}img{display:block;width:100%;aspect-ratio:4/5;background:#0b1019;border-radius:6px}
  .eyebrow,figcaption{color:#f6c96d;font-size:11px;text-transform:uppercase;letter-spacing:.16em;margin-bottom:7px}
  .warn{color:#ffc2a2}summary{cursor:pointer;margin-top:10px}details{font-size:13px}footer{margin-top:22px;border-top:1px solid #35425a;padding-top:14px}
  @media print{body,article{background:white;color:#16202c}p,small,a,.warn,.eyebrow,figcaption{color:#1a273a}main{grid-template-columns:1fr 1fr}}
  `;
  const cards=results.map(r=>{
    const fitting=r.status==='fit';
    const pair=fitting?`<div class="pair"><figure><figcaption>Front reference</figcaption><img width="200" loading="lazy" alt="Builder front" src="${escape(r.original)}"></figure><figure><figcaption>Moving rig · rest</figcaption><img width="200" loading="lazy" alt="Neutral Studio preview" src="${escape(r.preview)}"></figure></div>
      <p>${escape(r.mode)} · Age ${number(r.age)}<br>${escape(r.palette)}</p>
      <p>${Number.isFinite(r.residual)?'Ratio error · '+(r.residual>0&&r.residual<.0005?'&lt;0.05%':(100*r.residual).toFixed(1)+'%'):'Measurements muted'}</p>
      ${r.limited.length?'<p class="warn">At trim limits · '+escape(r.limited.join(', '))+'</p>':''}
      ${r.profile==='none'?'':'<p>Side view · '+escape(r.profile)+'</p>'}
      <a href="${escape(r.file)}" download>Save editable recipe</a>`:
      '<p class="warn">'+escape(r.reason)+'</p>';
    return `<article><div class="eyebrow">Study ${r.number} · ${fitting?'Fitted':'Needs review'}</div>
      <h2>${escape(r.name)}</h2><small>${number(r.eligible)} candidate ${r.eligible===1?'picture':'pictures'} · ${number(r.unsupported)} unsupported</small>
      ${pair}
      <details><summary>Sources and decisions</summary><p>Avatar · ${escape(r.avatarId)}</p>
      ${r.observations.map(p=>'<p>'+escape(p.assetId)+' · '+(p.used?'selected':escape(p.reason))+'<br><small>'+escape(p.sha256??'')+'</small></p>').join('')}
      ${(r.pictures??[]).filter(p=>p.role!=='front').map(p=>'<p>'+escape(p.role)+' · '+escape(p.assetId)+'<br><small>'+escape(p.sha256)+'</small></p>').join('')}
      <p>${number(r.attempted)} ${r.attempted===1?'candidate':'candidates'} checked · ${number(r.untried)} others</p></details></article>`;
  }).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' file:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
  <title>Builder studies · Hapa Nobody</title><style>${style}</style></head>
  <body><header><div class="eyebrow">Hapa / Nobody · Reference Studio</div><h1>Builder studies</h1>
  <p><b>${counts.fitted} fitted · ${counts.review} need review · ${counts.requested} requested</b></p>
  <p>Open a recipe in Studio to try motion and adjust the face. Automatic estimates use five front proportions on a shared head. Check the jaw, age and lighting before using the fit. Hair and colors remain editable. Ratio error compares the fitted proportions with the measurements, relative to the distance between pupils or the profile baseline. It does not measure likeness.</p>
  ${lineups.map((file,i)=>'<a href="'+escape(file)+'" download>Save comparison '+(i+1)+'</a>').join(' &nbsp; ')}
  <details><summary>Library counts and handling</summary>
  <p>${counts.avatars} valid Avatar IDs · ${counts.invalidAvatars} invalid IDs · ${counts.outsideSelection} outside selection · ${counts.unknownIDs} requested IDs missing.</p>
  <p>${counts.assets} assets · ${counts.images} image candidates · ${counts.excluded} unsupported or unassigned. Candidate files may be unavailable. The report, previews and recipes contain local source information.</p></details>
  </header><main>${cards}</main>
  <footer>Based on <a href="https://github.com/EddizEge/nobody">Nobody</a> by <a href="https://github.com/EddizEge">Ediz Ege Mercan</a> · <a href="https://lab.edizegemercan.com/posts/nobody/#film">Original film</a> · <a href="credits.md">Credits and references</a></footer></body></html>`;
}
