import { useRef, useState } from 'react';
import { download } from '../core/exportImage';
import { parseSymbolLibrary, symbolLibraryText, useSymbolStore } from '../core/symbols';
import { useStore } from '../core/store';
import type { UploadedSymbol } from '../core/types';

export function SymbolPreview({symbol}:{symbol:UploadedSymbol}){
  const vector=symbol.variants.en??symbol.variants.ar;
  if(!vector)return null;
  return <svg viewBox={`0 0 ${vector.width} ${vector.height}`} aria-hidden>{vector.paths.map((d,i)=><path d={d} key={i}/>)}</svg>;
}

export function SymbolsPanel(){
  const library=useSymbolStore(),importInput=useRef<HTMLInputElement>(null);
  const [error,setError]=useState('');
  return <div className="symbols-panel">
    {(error||library.error)&&<div className="warn" role="alert">{error||library.error}</div>}
    {!library.symbols.length&&<p className="muted small">No saved symbols. Import a symbols.json library, or add photos as Picture stamps instead.</p>}
    <div className="symbol-list">{library.symbols.map(item=><article className="symbol-card" key={item.libraryId}>
      <button className="symbol-insert" onClick={()=>useStore.getState().addSymbol(item)} title={`Insert ${item.name}`}><SymbolPreview symbol={item}/></button>
      <div><b>{item.name}</b><small>{item.language==='both'?'Arabic + English':item.language==='ar'?'Arabic only':'English only'}</small></div>
      <button className="icon-btn danger" aria-label={`Delete symbol ${item.name}`} onClick={()=>library.remove(item.libraryId)}>✕</button>
    </article>)}</div>
    <div className="symbol-transfer"><button className="btn sm" disabled={!library.symbols.length} onClick={()=>download(new Blob([symbolLibraryText(library.symbols)],{type:'application/json'}),'symbols.json')}>Export</button><button className="btn sm" onClick={()=>importInput.current?.click()}>Import</button></div>
    <input ref={importInput} hidden type="file" accept=".json,application/json" onChange={async e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;try{const incoming=parseSymbolLibrary(await file.text());const ids=new Set(library.symbols.map(x=>x.libraryId));const names=new Set(library.symbols.map(x=>x.name.toLowerCase()));library.set([...library.symbols,...incoming.filter(x=>!ids.has(x.libraryId)&&!names.has(x.name.toLowerCase()))]);setError('');}catch(e){setError(e instanceof Error?e.message:'Could not import symbols.');}}}/>
  </div>;
}

export function SymbolInspector({symbolId}:{symbolId:string}){
  const symbols=useSymbolStore(s=>s.symbols),shape=useStore(s=>s.shapes.find(q=>q.id===symbolId));
  if(!shape?.symbol)return null;
  return <div className="symbol-inspector"><p className="muted small">Language: {shape.symbol.language==='both'?'Arabic + English':shape.symbol.language==='ar'?'Arabic only':'English only'}</p>
    <label className="field"><span>Replace this placed symbol</span><select value="" onChange={e=>{const item=symbols.find(x=>x.libraryId===e.target.value);if(item)useStore.getState().patchShape(symbolId,{symbol:structuredClone(item)},{fit:true});}}><option value="">Choose from library…</option>{symbols.map(item=><option key={item.libraryId} value={item.libraryId}>{item.name}</option>)}</select></label>
  </div>;
}
