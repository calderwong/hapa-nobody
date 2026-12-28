import { measure } from '../../src/identity/reference.ts';

function center(points) {
  if (!Array.isArray(points)||!points.length) throw Error('Missing eye points.');
  const sum=points.reduce(([a,b],[x,y])=>[a+x,b+y],[0,0]);
  return sum.map(v=>v/points.length);
}
function edges(contour,level) {
  const xs=[];
  for (let i=1;i<contour.length;i++) {
    const [x0,y0]=contour[i-1], [x1,y1]=contour[i];
    if (level<Math.min(y0,y1)||level>Math.max(y0,y1)||y0===y1) continue;
    xs.push(x0+(x1-x0)*(level-y0)/(y1-y0));
  }
  if (xs.length<2) throw Error('Incomplete jaw outline.');
  return [[Math.min(...xs),level],[Math.max(...xs),level]];
}
function extremes(points) {
  const sorted=points.slice().sort((a,b)=>a[0]-b[0]);
  if (sorted.length<2) throw Error('Incomplete nose or lip outline.');
  return [sorted[0],sorted.at(-1)];
}
// Use the same five proportions as the hand editor. Vision's contour goes
// through the face interior and its nose curve falls inside the wings.
// Approximate offsets from the synthetic cast, in units of pupil distance.
// These corrections are estimates, never anatomical ground truth.
export function estimate({count,face:f},calibrate=true) {
  if (!count) throw Error('No face detected.');
  if (count!==1) throw Error('Multiple faces. Choose a solo portrait.');
  if (!f||f.width<92||f.confidence<.64) throw Error('Face too small or uncertain.');
  if (Math.abs(f.yaw??0)>.29||Math.abs(f.roll??0)>.32) throw Error('Use an upright front portrait.');
  const left=center(f.leftPupil?.length?f.leftPupil:f.leftEye);
  const right=center(f.rightPupil?.length?f.rightPupil:f.rightEye);
  const [[x,y],[u,v]]=[left,right].sort((a,b)=>a[0]-b[0]);
  const dx=u-x,dy=v-y,d=dx*dx+dy*dy;
  if (d<26*26||Math.abs(dy)>.34*dx) throw Error('Eyes too small or tilted.');
  const align=pts=>pts.map(([a,b])=>[((a-x)*dx+(b-y)*dy)/d,((b-y)*dx-(a-x)*dy)/d]);
  if (f.edge.length<9||f.lips.length<5||f.nose.length<4) throw Error('Incomplete landmarks.');
  const contour=align(f.edge), nose=extremes(align(f.nose)), lips=extremes(align(f.lips));
  const chin=contour.reduce((a,b)=>a[1]>b[1]?a:b);
  if (Math.abs(chin[0]-.5)>.22||Math.abs((nose[0][0]+nose[1][0])/2-.5)>.15)
    throw Error('Face appears turned. Choose a straighter view.');
  const cheek=extremes(contour), jaw=edges(contour,chin[1]*.64);
  // Artificial 100-unit baseline only sets the scale for measure's pixel guard.
  const marks=[[0,0],[1,0],...cheek,...jaw,...nose,...lips,chin];
  const raw=measure(marks.map(([a,b])=>[a*100,b*100]));
  if (!calibrate) return raw;
  const stretch=([a,b],k)=>{
    const extra=(b[0]-a[0])*(k-1)/2;
    return [[a[0]-extra,a[1]],[b[0]+extra,b[1]]];
  };
  const adjusted=[[0,0],[1,0],...stretch(cheek,1.026),...jaw,...stretch(nose,1.23),
    ...stretch(lips,1.065),[chin[0],chin[1]*.96]];
  return measure(adjusted.map(([a,b])=>[a*100,b*100]));
}
