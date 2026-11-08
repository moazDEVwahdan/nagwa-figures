import { validateAxes } from './axes';
import { figureMeasures, type FigureMeasures } from './measures';
import { useStore } from './store';
import { geometryOf } from './scene';
import { SHAPE_DEFS } from './shapes2d';
import type { ProjectSettings, SceneData } from './types';
import { buildWorld, ownerOfDef, spatialDef, spatialRef } from './world';
import { migrateMathDelimiters } from './qmsMath';

export const AUTOSAVE_KEY = 'nagwa-figure-studio.project.v1';
export interface ProjectDocument {
  format: 'nagwa-figure-studio'; version: 1; scene: SceneData;
  settings: ProjectSettings;
  /** Recomputed from the geometry. Lengths are on-page centimetres; angles are y-up. */
  measures?: FigureMeasures;
}
/** Migrate old unit-based settings to the new lengthRange system. */
function migrateUnit(unit?: 'cm' | 'm' | 'km'): ProjectSettings['lengthRange'] {
  if (!unit || unit === 'cm') return '1-100';
  return '101-1000';
}
export function projectSettingsOf(s: { fileName: string; theme: 'light' | 'dark'; lockAll: boolean; separateLabels: boolean; lengthRange?: ProjectSettings['lengthRange']; unit?: 'cm' | 'm' | 'km' }): ProjectSettings {
  return { fileName: s.fileName, theme: s.theme, lockAll: s.lockAll, separateLabels: s.separateLabels, lengthRange: s.lengthRange ?? migrateUnit(s.unit) };
}
export function documentFor(scene: SceneData, settings: ProjectSettings): ProjectDocument {
  return { format: 'nagwa-figure-studio', version: 1, scene, settings, measures: figureMeasures(scene, settings.lengthRange) };
}
export function currentProject(): ProjectDocument {
  const s = useStore.getState();
  const scene: SceneData = { canvas: s.canvas, shapes: s.shapes, points: s.points, lines: s.lines, marks: s.marks, style: s.style, viewScale: s.viewScale };
  return documentFor(scene, projectSettingsOf(s));
}
/** Main workspace stays authoritative while the custom editor owns the canvas. */
export function drawingProject():ProjectDocument {
  const s=useStore.getState();
    if((s.workspaceMode==='custom')&&s.drawingBackup)return documentFor(s.drawingBackup.scene, projectSettingsOf(s.drawingBackup.settings));
  return currentProject();
}
export function projectText() { return JSON.stringify(currentProject(), null, 2); }
export function parseProjectText(text: string): ProjectDocument {
  if (text.length > 5_000_000) throw new Error('Project exceeds 5 MB.');
  const p = JSON.parse(text);
  const fail = () => { throw new Error('Invalid or unsupported Figure Studio project.'); };
  const finite = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e7;
  const vec = (v: any) => v && finite(v.x) && finite(v.y);
  const nudges = (v: any, shape = false) => v === undefined || (v && Object.entries(v).every(([k, n]) => (k === 'ar' || k === 'en') && (shape ? n && Object.values(n).every(vec) : vec(n))));
  if (p?.format !== 'nagwa-figure-studio' || p.version !== 1) fail();
  const d = p.scene, o = p.settings;
  if (!d || !o || typeof o.fileName !== 'string' || !['light', 'dark'].includes(o.theme) || typeof o.lockAll !== 'boolean' || typeof o.separateLabels !== 'boolean') fail();
  if (o.unit !== undefined && o.unit !== 'cm' && o.unit !== 'm' && o.unit !== 'km') fail();
  if (o.lengthRange !== undefined && o.lengthRange !== '1-100' && o.lengthRange !== '101-1000') fail();
  o.lengthRange = o.lengthRange ?? migrateUnit(o.unit);
  if (!d.canvas || !finite(d.canvas.w) || !finite(d.canvas.h) || d.canvas.w < 1 || d.canvas.h < 1 || d.canvas.w > 4000 || d.canvas.h > 4000 || !finite(d.viewScale) || d.viewScale <= 0) fail();
  if (![d.shapes, d.points, d.lines, d.marks].every(a => Array.isArray(a) && a.length <= 1000)) fail();
  const ids = new Set<string>();
  for (const a of [d.shapes, d.points, d.lines, d.marks]) for (const item of a) {
    if (!item || typeof item.id !== 'string' || ids.has(item.id)) fail();
    ids.add(item.id);
  }
  const ref = (r: any) => r && ((typeof r.s === 'string' && Number.isInteger(r.i) && r.i >= 0) || typeof r.c === 'string' || typeof r.p === 'string');
  for (const s of d.shapes) {
    const def = SHAPE_DEFS.find(x => x.id === s.defId);
    if (!def || !s.params || !def.params.every(p => finite(s.params[p.key]) && s.params[p.key] >= p.min && s.params[p.key] <= p.max && (!p.options || p.options.some(o => o.value === s.params[p.key])))) fail();
    if (!SHAPE_DEFS.find(x => x.id === s.defId) || !s.params || !Object.values(s.params).every(finite) || !vec(s.offset) || !finite(s.rotation) || !finite(s.scale) || s.scale <= 0 || (s.scaleX !== undefined && (!finite(s.scaleX) || s.scaleX <= 0)) || (s.scaleY !== undefined && (!finite(s.scaleY) || s.scaleY <= 0)) || !Array.isArray(s.names) || !s.names.every((n: unknown) => typeof n === 'string') || !['upper','lower'].includes(s.caseMode) || !s.center || typeof s.center.name !== 'string' || typeof s.center.show !== 'boolean' || !s.nudge || !Object.values(s.nudge).every(vec) || !nudges(s.nudgeByLang, true)) fail();
    if(s.hideSplitRightMarks!==undefined&&typeof s.hideSplitRightMarks!=='boolean')fail();
    if(def?.kind==='axes')validateAxes(s);
    else if(s.axes!==undefined)fail();
    if(def?.kind==='symbol'){
      const symbol=s.symbol;
      const validVector=(v:any)=>v&&finite(v.width)&&v.width>0&&v.width<=2048&&finite(v.height)&&v.height>0&&v.height<=2048&&Array.isArray(v.paths)&&v.paths.length>0&&v.paths.length<=2000&&v.paths.every((path:unknown)=>typeof path==='string'&&path.length>0&&path.length<=500_000&&/^[MmLlHhVvCcSsQqTtAaZz0-9eE+.,\-\s]+$/.test(path));
      const required=symbol?.language==='both'?['ar','en']:[symbol?.language];
      if(!symbol||typeof symbol.libraryId!=='string'||!symbol.libraryId||typeof symbol.name!=='string'||!symbol.name||!['ar','en','both'].includes(symbol.language)||!symbol.variants||!required.every((lang:string)=>validVector(symbol.variants[lang]))||Object.entries(symbol.variants).some(([lang,v])=>!['ar','en'].includes(lang)||!validVector(v)))fail();
    } else if(s.symbol!==undefined)fail();
    if(def?.kind==='clip'){
      const clip=s.clip;
      const validRaster=(v:any)=>v&&finite(v.width)&&v.width>0&&v.width<=2048&&finite(v.height)&&v.height>0&&v.height<=2048&&typeof v.dataUrl==='string'&&/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(v.dataUrl)&&v.dataUrl.length<=2_000_000;
      const required=clip?.language==='both'?['ar','en']:[clip?.language];
      if(!clip||typeof clip.libraryId!=='string'||!clip.libraryId||typeof clip.name!=='string'||!clip.name||!['ar','en','both'].includes(clip.language)||!finite(clip.threshold)||clip.threshold<0||clip.threshold>255||!clip.variants||!required.every((lang:string)=>validRaster(clip.variants[lang]))||Object.entries(clip.variants).some(([lang,v])=>!['ar','en'].includes(lang)||!validRaster(v)))fail();
    } else if(s.clip!==undefined)fail();
    if(def?.kind==='caption'){
      const c=s.caption;
      if(!c||typeof c.ar!=='string'||typeof c.en!=='string'||c.ar.length>4000||c.en.length>4000)fail();
      c.ar = migrateMathDelimiters(c.ar);
      c.en = migrateMathDelimiters(c.en);
    } else if(s.caption!==undefined)fail();
    if (s.sit !== undefined && (!vec(s.sit.at) || !vec(s.sit.along))) fail();
    if (s.path !== undefined) {
      if (!Array.isArray(s.path) || s.path.length < 2 || s.path.length > 20 || !s.path.every(vec)) fail();
      if (s.pathClosed !== undefined && typeof s.pathClosed !== 'boolean') fail();
      if (s.pathCurved !== undefined && typeof s.pathCurved !== 'boolean') fail();
      if (s.pathDashed !== undefined && typeof s.pathDashed !== 'boolean') fail();
    } else if (s.pathClosed !== undefined || s.pathCurved !== undefined || s.pathDashed !== undefined) fail();
    if (def?.id === 'free-poly' && (!s.path || s.path.length < 2)) fail();
    if (def?.kind === 'solid') {
      const solid = s.solid;
      if (!solid || !['cabinet', 'orthographic'].includes(solid.projection) || !finite(solid.angle) || solid.angle < 5 || solid.angle > 80 || !finite(solid.depth) || solid.depth < 0.1 || solid.depth > 1 || !finite(solid.yaw) || Math.abs(solid.yaw) > 360) fail();
      for (const k of ['showHidden', 'showHeight', 'showRadius', 'showDiagonal']) if (typeof solid[k] !== 'boolean') fail();
      for (const k of ['height', 'radius', 'diagonal']) if (!solid.labels?.[k] || typeof solid.labels[k].text !== 'string' || typeof solid.labels[k].unit !== 'boolean') fail();
      const geometry = geometryOf(s);
      if (s.names.length !== geometry.points.length || s.sides.length !== geometry.solid?.edges.length || !geometry.solid?.bounds.every(vec)) fail();
    } else if (s.solid !== undefined) fail();
    for (const k of ['flipX','flipY','showVertexLabels','showVertexDots','showRightMarks','locked']) if (typeof s[k] !== 'boolean') fail();
    if (!Array.isArray(s.sides) || !s.sides.every((x: any) => typeof x.text === 'string' && typeof x.unit === 'boolean') || !Array.isArray(s.angles) || !s.angles.every((x: any) => typeof x.text === 'string' && typeof x.show === 'boolean' && typeof x.arc === 'boolean')) fail();
  }
  const defs: Record<string, string[]> = { local: ['shape','x','y'], world: ['x','y'], ratio: ['a','b','k'], offset: ['from','angle','dist'], rayHit: ['from','angle','shape'], bisectHit: ['v','a','b','shape'], dirHit: ['from','a','b','mode','sign','shape'], foot: ['from','a','b'], perpAt: ['at','toward','dist'], cross: ['a','b','c','d'], lineCircle: ['a','b','shape','which'], circs: ['shape','other','which'], circ: ['shape','angle'] };
  for (const pt of d.points) {
    const f = pt.def;
    if (f?.plane !== undefined && !['xy','xz','yz'].includes(f.plane)) fail();
    if (f?.z !== undefined && (f.t !== 'local' || !finite(f.z))) fail();
    if (typeof pt.name !== 'string' || (pt.nameAr !== undefined && (typeof pt.nameAr !== 'string' || pt.nameAr.length > 32)) || typeof pt.showLabel !== 'boolean' || typeof pt.dot !== 'boolean' || !f || !defs[f.t] || !nudges(pt.nudgeByLang) || (pt.nudge !== undefined && !vec(pt.nudge))) fail();
    if(pt.anchor!==undefined&&!['top-left','top','top-right','left','center','right','bottom-left','bottom','bottom-right'].includes(pt.anchor))fail();
    for (const k of defs[f.t]) {
      if (['a','b','c','d','from','v','at','toward'].includes(k) ? !ref(f[k]) : k === 'shape' || k === 'other' ? typeof f[k] !== 'string' : k === 'mode' ? !['par','perp'].includes(f[k]) : k === 'sign' ? ![1,-1].includes(f[k]) : k === 'which' ? ![0,1].includes(f[k]) : !finite(f[k])) fail();
    }
  }
  for (const l of d.lines) {
    if (!ref(l.a) || !ref(l.b) || typeof l.dashed !== 'boolean' || !l.label || typeof l.label.text !== 'string' || typeof l.label.unit !== 'boolean' || !nudges(l.nudgeByLang) || (l.nudge !== undefined && !vec(l.nudge))) fail();
    if(l.curve!==undefined&&l.curve!=='arc'&&l.curve!=='spline')fail();
    if(l.curve==='arc'&&(![.25,.5,.75].includes(l.arcFraction)||![1,-1].includes(l.arcSide)))fail();
    if(l.via!==undefined&&(!Array.isArray(l.via)||l.via.length>80||!l.via.every(ref)))fail();
    if(l.arrow!==undefined&&!['none','start','end','both','middle'].includes(l.arrow))fail();
    if(l.weight!==undefined&&(!finite(l.weight)||l.weight<.5||l.weight>4))fail();
    if(l.kind!==undefined&&l.kind!=='force')fail();
  }
  for (const m of d.marks) {
    if (!['right','tick','arrow','attachment'].includes(m.kind)) fail();
    const onCircle = (m.kind === 'tick' || m.kind === 'arrow') && 'circle' in m;
    if (onCircle) {
      if (typeof m.circle !== 'string' || !d.shapes.some((s: { id: string }) => s.id === m.circle) || !finite(m.angle) || !Number.isInteger(m.n) || m.n < 1 || m.n > 10) fail();
      continue;
    }
    if (!ref(m.a) || !ref(m.b)) fail();
    if(m.kind==='right'&&!ref(m.at))fail();
    if((m.kind==='tick'||m.kind==='arrow')&&(!Number.isInteger(m.n)||m.n<1||m.n>10))fail();
    if(m.kind==='attachment'&&(!ref(m.at)||!['wall','hinge','particle','block'].includes(m.item)||![1,-1].includes(m.side)||(m.size!==undefined&&(!finite(m.size)||m.size<0.4||m.size>20))))fail();
  }
  if (!d.style) fail();
  for (const k of ['stroke','fontSize','markSize','arcRadius','dotRadius','fill']) if (!finite(d.style[k]) || d.style[k] <= 0) fail();
  for (const k of ['dAsHamza','italicLetters']) if (typeof d.style[k] !== 'boolean') fail();
  if (d.style.arabicTatweel !== undefined && typeof d.style.arabicTatweel !== 'boolean') fail();
  if (d.style.alefForm !== undefined && d.style.alefForm !== 'hamza' && d.style.alefForm !== 'loop') fail();
  if (d.style.arabicTatweel === undefined) d.style.arabicTatweel = false;
  if (d.style.alefForm === undefined) d.style.alefForm = 'hamza';
  // Resolve every reference before touching the current project (also rejects cycles).
  try {
    const w = buildWorld(d);
    for (const pt of d.points) {
      if (!w.ref({ p: pt.id })) fail();
      const owner = d.shapes.find((s: { id: string }) => s.id === ownerOfDef(d, pt.def));
      if (owner?.solid && !spatialDef(d, pt.def)) fail();
      if (pt.def.t === 'ratio' && (spatialRef(d, pt.def.a) || spatialRef(d, pt.def.b)) && !spatialDef(d, pt.def)) fail();
    }
    for (const line of d.lines) {
      const a = spatialRef(d, line.a), b = spatialRef(d, line.b);
      if ((a || b) && (!a || !b || a.owner !== b.owner)) fail();
    }
    for (const mark of d.marks) {
      if ((mark.kind === 'tick' || mark.kind === 'arrow') && 'circle' in mark) continue;
      const refs = mark.kind === 'right'||mark.kind==='attachment' ? [mark.at, mark.a, mark.b] : [mark.a, mark.b];
      const spatial = refs.map(r => spatialRef(d, r));
      if (spatial.some(Boolean) && (spatial.some(p => !p) || new Set(spatial.map(p => p?.owner)).size !== 1)) fail();
    }
    for (const line of d.lines) if (!w.ref(line.a) || !w.ref(line.b)) fail();
    for (const mark of d.marks) {
      if ((mark.kind === 'tick' || mark.kind === 'arrow') && 'circle' in mark) continue;
      if (!w.ref(mark.a) || !w.ref(mark.b) || ((mark.kind === 'right' || mark.kind === 'attachment') && !w.ref(mark.at))) fail();
    }
  } catch { fail(); }
  return { format: 'nagwa-figure-studio', version: 1, scene: d, settings: o };
}

export function loadProjectText(text: string) { const p = parseProjectText(text); useStore.getState().loadProject(p.scene, p.settings); }
