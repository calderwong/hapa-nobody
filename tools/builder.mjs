import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { MAX_DOCUMENT,parseDocument } from '../src/identity/lineup.ts';
import { library, destination, read } from './builder/io.mjs';
import { prepare } from './builder/select.mjs';
import { batch } from './builder/run.mjs';

const help=`Hapa Nobody · Avatar Builder studies

  npm run builder -- --example --out ../sample-studies
  npm run builder -- --list
  npm run builder -- --ids ID1,ID2 --age 38 --out ../my-studies
  npm run builder -- --input saved.nobody.json --out ../from-studio
  npm run builder -- --all --attempts 3 --out ../library-study
  npm run builder -- --resume ../my-studies

--example generates three local test portraits without opening Builder.
Use --example again with --resume for a sample run.
Use --data DIR for a different Builder root or data directory, including on resume.
The default is ~/Desktop/hapa-avatar-builder/data. --list prints IDs and names locally.
Choose 1–128 Avatars. --id ID may be repeated instead of a comma-separated list.
--input accepts a Studio Builder study or comparison lineup. Saved measurements
and links take precedence. Otherwise fit a single front view locally using Apple
Vision. --age 8–90 defaults to 38. --attempts 1–6 defaults to 3. --raw disables
the small contour offsets estimated on synthetic portraits. --geometry-only
leaves color controls at their defaults. Add --check for a
metadata-only plan. --out requires a new directory under an existing parent,
outside the source libraries and this checkout. Its 72 MiB budget includes small
reference thumbnails, editable recipes, status and side-by-side index.html.
One picture at a time. No uploads. Use only portraits you have permission to use.
Works with Node 24.2+, macOS and Apple command line tools. See docs/reference-studio.md.`;

export async function main(args) {
  const string={type:'string'}, flag={type:'boolean'};
  const {values:v}=parseArgs({args,options:{data:string,example:flag,ids:string,id:{type:'string',multiple:true},age:string,attempts:string,
    'geometry-only':flag,input:string,out:string,resume:string,list:flag,check:flag,all:flag,help:flag,raw:flag}});
  if (!args.length||v.help) {console.log(help);return;}
  if (v.example) {
    if (v.data||v.list||v.input||v.id||v.ids||v.age||v.all) throw Error('Use --example alone with --out, --check or --resume.');
    if (!v.resume) v.all=true;
  }
  if ([v.ids,v.id,v.input,v.all,v.resume,v.list].filter(Boolean).length!==1) throw Error('Choose one source. See --help.');
  if ((v.list||v.resume)&&Object.keys(v).some(k=>!['data','example','list','resume'].includes(k)))
    throw Error('Use --list or --resume with only the optional --data path.');
  if (v.input&&(v.age||v.attempts||v['geometry-only']||v.raw)) throw Error('A Studio recipe already fixes the source pictures and age.');
  if (!v.list&&!v.resume&&!!v.out===!!v.check) throw Error('Choose --check or --out DIR.');
  const source=v.example?await (await import('./builder/example.mjs')).example():await library(v.data),index=source.index;
  console.log(JSON.stringify({validAvatars:index.avatars.length,invalidAvatars:index.invalidAvatars,
    assets:index.assets,images:index.images,excluded:index.excluded}));
  if (v.list) {
    console.log(JSON.stringify(index.avatars.map(a=>({id:a.id,name:a.name,candidates:a.images.length,unsupported:a.ignored})),null,2));
    return;
  }
  let plan;
  if (!v.resume) {
    plan=prepare(index,{ids:v.id??v.ids?.split(','),all:v.all,age:Number(v.age??38),attempts:Number(v.attempts??3),
      input:v.input?parseDocument(read(v.input,MAX_DOCUMENT).toString()):undefined,raw:v.raw??false,palette:!v['geometry-only']});
    if (v.check) {console.log(JSON.stringify(plan.counts));return;}
  }
  const out=destination(v.out??v.resume,source.data,!!v.resume);
  const report=batch(source,out,plan,{build:source.build,progress:(id,step,status)=>console.log(id,step,status)});
  console.log(JSON.stringify({...report.counts,bytes:out.bytes()}));
  console.log('Local comparison',pathToFileURL(out.directory+'/index.html').href);
}
if (process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch(e=>{console.error('Builder studies · '+e.message);process.exitCode=1;});
}
