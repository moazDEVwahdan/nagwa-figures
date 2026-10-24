import { useEffect, useRef, useState } from 'react';
import { download } from '../core/exportImage';
import { traceSymbolFile, type SymbolTraceResult } from '../core/symbolTrace';
import { parseSymbolLibrary, symbolLibraryText, symbolNameExists, useSymbolStore, type SymbolLibraryItem } from '../core/symbols';
import { useStore } from '../core/store';
import type { Lang, UploadedSymbol } from '../core/types';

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
    {!library.symbols.length&&<p className="muted small">No saved symbols yet. Use Upload symbol in the top bar.</p>}
    <div className="symbol-list">{library.symbols.map(item=><article className="symbol-card" key={item.libraryId}>
      <button className="symbol-insert" onClick={()=>useStore.getState().addSymbol(item)} title={`Insert ${item.name}`}><SymbolPreview symbol={item}/></button>
      <div><b>{item.name}</b><small>{item.language==='both'?'Arabic + English':item.language==='ar'?'Arabic only':'English only'}</small></div>
      <button className="icon-btn danger" aria-label={`Delete symbol ${item.name}`} onClick={()=>library.remove(item.libraryId)}>✕</button>
    </article>)}</div>
    {!!library.symbols.length&&<div className="symbol-transfer"><button className="btn sm" onClick={()=>download(new Blob([symbolLibraryText(library.symbols)],{type:'application/json'}),'symbols.json')}>Export</button><button className="btn sm" onClick={()=>importInput.current?.click()}>Import</button></div>}
    <input ref={importInput} hidden type="file" accept=".json,application/json" onChange={async e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;try{const incoming=parseSymbolLibrary(await file.text());const ids=new Set(library.symbols.map(x=>x.libraryId));const names=new Set(library.symbols.map(x=>x.name.toLowerCase()));library.set([...library.symbols,...incoming.filter(x=>!ids.has(x.libraryId)&&!names.has(x.name.toLowerCase()))]);setError('');}catch(e){setError(e instanceof Error?e.message:'Could not import symbols.');}}}/>
  </div>;
}

export function SymbolUploadButton(){
  const library=useSymbolStore(),fileInput=useRef<HTMLInputElement>(null);
  const [trace,setTrace]=useState<SymbolTraceResult|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const [name,setName]=useState(''),[language,setLanguage]=useState<Lang|'both'>('both');
  useEffect(()=>()=>{if(trace?.previewUrl)URL.revokeObjectURL(trace.previewUrl);},[trace]);
  const close=()=>{if(trace?.previewUrl)URL.revokeObjectURL(trace.previewUrl);setTrace(null);setError('');};
  const load=async(file:File)=>{
    setBusy(true);setError('');
    try{
      const result=await traceSymbolFile(file);
      if(trace?.previewUrl)URL.revokeObjectURL(trace.previewUrl);
      setTrace(result);setName(file.name.replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').trim().slice(0,80));
    }catch(e){setError(e instanceof Error?e.message:'Could not analyse this image.');}
    finally{setBusy(false);}
  };
  const save=()=>{
    try{
      if(!trace?.vector||trace.assessment.quality==='poor')throw new Error('Upload a clearer image before saving.');
      const clean=name.trim().normalize('NFKC');if(!clean||clean.length>80)throw new Error('Enter a symbol name of 1–80 characters.');
      if(symbolNameExists(clean))throw new Error('A symbol with this name already exists.');
      const variants=language==='both'?{ar:trace.vector,en:trace.vector}:{[language]:trace.vector};
      const item:SymbolLibraryItem={libraryId:`sym_${crypto.randomUUID?.()??Date.now().toString(36)}`,name:clean,language,variants,createdAt:Date.now()};
      library.set([...library.symbols,item]);useStore.getState().notify('info',`${clean}: added to Symbols.`);close();
    }catch(e){setError(e instanceof Error?e.message:'Could not save symbol.');}
  };
  return <>
    <button className="btn studio-button" disabled={busy} onClick={()=>fileInput.current?.click()}>{busy?'Analysing…':'Upload symbol'}</button>
    <input ref={fileInput} hidden type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void load(file);}}/>
    {trace&&<div className="modal-backdrop" role="presentation"><section className="symbol-modal" role="dialog" aria-modal="true" aria-labelledby="symbol-review-title">
      <div className="heading-row"><h2 id="symbol-review-title">Review uploaded symbol</h2><button className="icon-btn" onClick={close}>✕</button></div>
      <div className="symbol-review"><div className="symbol-source-preview"><img src={trace.previewUrl} alt="Uploaded source"/></div><div className="symbol-vector-preview">{trace.vector?<svg viewBox={`0 0 ${trace.vector.width} ${trace.vector.height}`}>{trace.vector.paths.map((d,i)=><path d={d} key={i}/>)}</svg>:<span>No usable vector</span>}</div></div>
      <div className={`quality quality-${trace.assessment.quality}`}><b>{trace.assessment.quality==='good'?'Good quality':trace.assessment.quality==='warning'?'Usable with warning':'Needs a better image'} · {trace.assessment.score}/100</b>{trace.assessment.messages.map(message=><span key={message}>{message}</span>)}</div>
      <label className="field"><span>Symbol name</span><input aria-label="Symbol name" value={name} maxLength={80} onChange={e=>setName(e.target.value)}/></label>
      <fieldset className="symbol-language"><legend>Show this symbol in</legend>{([['both','Arabic + English'],['ar','Arabic only'],['en','English only']] as const).map(([value,label])=><label key={value}><input type="radio" name="symbol-language" checked={language===value} onChange={()=>setLanguage(value)}/>{label}</label>)}</fieldset>
      {error&&<div className="warn" role="alert">{error}</div>}
      <div className="modal-actions"><button className="btn" onClick={close}>Cancel</button><button className="btn primary" disabled={!trace.vector||trace.assessment.quality==='poor'} onClick={save}>Add to symbols</button></div>
    </section></div>}
  </>;
}

export function SymbolInspector({symbolId}:{symbolId:string}){
  const symbols=useSymbolStore(s=>s.symbols),shape=useStore(s=>s.shapes.find(q=>q.id===symbolId));
  if(!shape?.symbol)return null;
  return <div className="symbol-inspector"><p className="muted small">Language: {shape.symbol.language==='both'?'Arabic + English':shape.symbol.language==='ar'?'Arabic only':'English only'}</p>
    <label className="field"><span>Replace this placed symbol</span><select value="" onChange={e=>{const item=symbols.find(x=>x.libraryId===e.target.value);if(item)useStore.getState().patchShape(symbolId,{symbol:structuredClone(item)},{fit:true});}}><option value="">Choose from library…</option>{symbols.map(item=><option key={item.libraryId} value={item.libraryId}>{item.name}</option>)}</select></label>
  </div>;
}
