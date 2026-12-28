import { readFileSync } from 'node:fs';
import { portableCredits } from '../../src/credit-text.ts';
import { parseRecipe } from '../../src/identity/recipe.ts';
import { lineup } from '../../src/identity/lineup.ts';
import { findPicture, match } from '../../src/builder/picks.ts';
import { buildMesh } from '../model.mjs';
import { json, sha } from './io.mjs';
import { localVision } from './vision.mjs';
import { validatePlan, choose } from './select.mjs';
import { sheet, fitted, thumbnail } from './sheet.mjs';

const read=name=>readFileSync(new URL('../../'+name,import.meta.url),'utf8');
const serial=i=>String(i+1).padStart(3,'0');
const assetName=hash=>'ref-'+hash+'.png';

export function batch(source,out,prepared,{vision=localVision,build=buildMesh,progress=()=>{}}={}) {
  const {get,put}=out;
  const plan=validatePlan(prepared??JSON.parse(get('run.json')?.toString()??'null'),source.index);
  const digest=sha(json(plan));
  put('run.json',json(plan));
  put('credits.md',portableCredits(read('NOTICE.md'),read('LICENSE'),read('THIRD_PARTY_NOTICES.md')));
  const results=[], recipes=[],lineups=[];
  let helper, mesh;
  function observe(bytes,front) {helper??=vision();return helper.observe(bytes,front);}
  function processOne(job,i) {
    const card=source.index.avatars.find(c=>c.id===job.avatarId);
    const number=serial(i),file='study-'+number+'.nobody.json',preview='study-'+number+'.png';
    const record='record-'+number+'.json', saved=get(record);
    const base={number,avatarId:job.avatarId,name:card?.name??'Missing Avatar',
      eligible:card?.images.length??null,unsupported:card?.ignored??null};
    if (saved) {
      const result=JSON.parse(saved.toString());
      const {seal,...body}=result;
      if (seal!==sha(json(body))||result.run!==digest||result.number!==number||result.avatarId!==job.avatarId||
          !['fit','needs-review'].includes(result.status))
        throw Error('Invalid checkpoint '+number+'. Use a new folder.');
      if (result.status==='fit') {
        const payload=get(file),r=payload&&parseRecipe(payload.toString());
        if (!r?.builder||r.id!==job.id||r.builder.avatarId!==job.avatarId||sha(payload)!==result.recipeSha||
            result.file!==file||result.preview!==preview||result.original!==assetName(r.builder.pictures.find(p=>p.role==='front').sha256)||
            sha(get(preview)??'')!==result.previewSha||sha(get(result.original)??'')!==result.referenceSha)
          throw Error('Output for study '+number+' changed. Use a new folder.');
        for (const p of r.builder.pictures) {
          const pic=findPicture(card,r.builder,p);
          match(p,source.picture(pic).digest);
        }
        recipes.push(r);
      }
      results.push(result);progress(number,'verified',result.status);return;
    }
    const {detection,recipe,...info}=choose(card,job,plan,source.picture,observe);
    const attempted=info.observations.length;
    const result={...base,run:digest,...info,attempted,untried:card?card.images.length-attempted:null};
    if (recipe) {
      mesh??=build();
      const original=assetName(recipe.builder.pictures.find(p=>p.role==='front').sha256);
      const rendered=fitted(mesh,recipe), payload=json(recipe);
      const prior=results.find(row=>row.original===original);
      const ref=prior?get(original):thumbnail(detection);
      put(original,ref);put(preview,rendered);put(file,payload);
      Object.assign(result,{file,preview,original,pictures:recipe.builder.pictures,age:recipe.view.age,
        recipeSha:sha(payload),previewSha:sha(rendered),referenceSha:sha(ref)});
      recipes.push(recipe);
    }
    result.seal=sha(json(result));
    put(record,json(result));
    results.push(result);progress(number,'completed',result.status);
  }
  try {
    plan.jobs.forEach(processOne);
  } finally {helper?.close();}
  // Groups of 2–5, with no singleton stranded after a full group.
  for (let i=0;i<recipes.length-1;) {
    const n=recipes.length-i===6?4:Math.min(5,recipes.length-i);
    const name='comparison-'+serial(lineups.length)+'.nobody.json';
    put(name,json(lineup(recipes.slice(i,i+n),false,true)));
    lineups.push(name);i+=n;
  }
  const counts={...plan.counts,fitted:recipes.length,review:results.length-recipes.length};
  const report={schema:'hapa-nobody/builder-report@1',run:digest,counts,results,lineups};
  put('report.json',json(report));put('index.html',sheet(report));
  return report;
}
