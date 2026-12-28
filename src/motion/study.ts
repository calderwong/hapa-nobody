import { lineup } from '../identity/lineup.ts';
import { NATURAL, STYLES } from '../identity/motion.ts';
import { upgrade } from '../identity/recipe.ts';
import { preset } from '../identity/shots.ts';
import { takeFor, type Take } from './take.ts';

// Editable presets for a camera-matched study, built from dials rather than
// saved files. Start a fresh identity each time someone edits the examples.
export function studyCast() {
  const source = upgrade(preset('Original'));
  const ari = upgrade(preset('Rowan'));
  ari.name = 'Ari';
  Object.assign(ari.shape, { width:15, jaw:54, chinDepth:63, nose:35 });
  ari.traits = { temple:-50, arch:56, tip:90, malar:68, angle:100, chinWidth:64, ears:81 };
  ari.groom = { scalp:125, stubble:160, brows:125 };
  ari.hair = 'ebony';
  const mika = upgrade(preset('Vale'));
  mika.name = 'Mika';
  Object.assign(mika.shape, { width:-62, chin:35 });
  mika.traits = { temple:63, arch:97, tip:-85, malar:42, angle:-65, chinWidth:-65, ears:-100 };
  mika.groom = { scalp:75, stubble:0, brows:55 };
  mika.hair = 'copper';
  const jules = upgrade(preset('Sen'));
  jules.name = 'Jules';
  Object.assign(jules.shape, { width:77, jaw:89, chin:-56, bridge:-57 });
  jules.traits = { temple:55, arch:-95, tip:42, malar:-44, angle:45, chinWidth:77, ears:53 };
  jules.groom = { scalp:10, stubble:140, brows:95 };
  jules.hair = 'chestnut';
  const people = [source,ari,mika,jules];
  const idles = [STYLES.Natural,STYLES.Curious,STYLES.Listening,STYLES.Reserved];
  people.forEach((r,i) => {
    r.motion = { ...NATURAL,...idles[i] };
    Object.assign(r.view,{ age:38, yaw:0, zoom:92, light:-34, elevation:20, fill:29 });
    r.sheet.angles = [-44,0,44];
  });
  return lineup(people,false,true);
}

export function studyTake(acting: boolean): Take {
  const t = takeFor(preset('Original'));
  t.age = 38;
  t.seconds = acting ? 4 : 12;
  t.motion.seed = acting ? 48372 : 8620;
  if (acting) { t.first = 'kikir'; t.second = 'tekKas'; }
  return t;
}
