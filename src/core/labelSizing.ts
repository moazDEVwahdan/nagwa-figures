import { geometryOf, scaleXOf, scaleYOf } from './scene';
import type { Lang, SceneData, ShapeInstance } from './types';

/** Default: letters occupy 38/600 of each shape's displayed span. The slider
 * multiplies this ratio; fitting and dragging therefore resize labels together. */
export function labelSize(data:SceneData,shape:ShapeInstance|undefined,lang:Lang):number{
  if(!shape)return data.style.fontSize*(lang==='ar'?1.18:1);
  const g=geometryOf(shape),ps=g.solid?.bounds??g.points;
  const extent=g.circle?2*g.circle.r:Math.max(Math.max(...ps.map(p=>p.x))-Math.min(...ps.map(p=>p.x)),Math.max(...ps.map(p=>p.y))-Math.min(...ps.map(p=>p.y)));
  return extent*Math.max(scaleXOf(shape),scaleYOf(shape))*data.viewScale/600*data.style.fontSize*(lang==='ar'?1.18:1);
}
