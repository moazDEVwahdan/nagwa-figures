import { useEffect, useRef, useState } from 'react';
import { clipLibraryText, clipNameExists, parseClipLibrary, useClipStore, type ClipLibraryItem } from '../core/clips';
import { clipApiUrl, DEFAULT_CLIP_THRESHOLD, loadClipSource, prepareClip, type ClipRasterResult } from '../core/clipImage';
import { download } from '../core/exportImage';
import { useStore } from '../core/store';
import type { Lang, UploadedClip } from '../core/types';

export function ClipPreview({ clip, size = 42 }: { clip: UploadedClip; size?: number }) {
  const raster = clip.variants.en ?? clip.variants.ar;
  if (!raster) return null;
  return <img src={raster.dataUrl} alt="" width={size} height={size} style={{ objectFit: 'contain', background: 'transparent' }} />;
}

/** Insertion only. Management belongs to Picture stamps studio. */
export function ClipsPanel() {
  const clips = useClipStore(s => s.clips);
  const error = useClipStore(s => s.error);
  return <div className="clips-panel">
    <p className="muted small">PNG stamps with the white background removed. Create them in Picture stamps studio.</p>
    {!clips.length && <p className="muted small">No stamps saved yet.</p>}
    <div className="clip-insert-list">{clips.map(item => (
      <button key={item.libraryId} className="symbol-insert" title={`Insert ${item.name}`} onClick={() => useStore.getState().addClip(item)}>
        <ClipPreview clip={item} />
      </button>
    ))}</div>
    {error && <div className="warn" role="alert">{error}</div>}
  </div>;
}

export function ClipStudio() {
  const library = useClipStore();
  const fileInput = useRef<HTMLInputElement>(null);
  const importInput = useRef<HTMLInputElement>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [sourceUrl, setSourceUrl] = useState('');
  const [threshold, setThreshold] = useState(DEFAULT_CLIP_THRESHOLD);
  const [result, setResult] = useState<ClipRasterResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [language, setLanguage] = useState<Lang | 'both'>('both');
  const [editing, setEditing] = useState<ClipLibraryItem | null>(null);
  const [updateCopies, setUpdateCopies] = useState(true);
  const api = clipApiUrl();

  useEffect(() => {
    if (!blob) { setResult(null); return; }
    let cancel = false;
    setBusy(true); setError('');
    void prepareClip(blob, threshold).then(next => { if (!cancel) setResult(next); }).catch(e => { if (!cancel) { setResult(null); setError(e instanceof Error ? e.message : 'Could not prepare this image.'); } }).finally(() => { if (!cancel) setBusy(false); });
    return () => { cancel = true; };
  }, [blob, threshold]);

  const take = async (source: Parameters<typeof loadClipSource>[0], fallbackName: string) => {
    setBusy(true); setError('');
    try {
      const file = await loadClipSource(source);
      setBlob(file);
      if (!editing) setName(fallbackName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 80));
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load this image.'); }
    finally { setBusy(false); }
  };

  const save = () => {
    try {
      if (!result) throw new Error('Prepare an image before saving.');
      const clean = name.trim().normalize('NFKC');
      if (!clean || clean.length > 80) throw new Error('Enter a name of 1–80 characters.');
      if (clipNameExists(clean, editing?.libraryId)) throw new Error('A picture stamp with this name already exists.');
      const raster = { width: result.width, height: result.height, dataUrl: result.dataUrl };
      const variants = language === 'both' ? { ar: raster, en: raster } : { [language]: raster };
      const item: ClipLibraryItem = {
        libraryId: editing?.libraryId ?? `clip_${crypto.randomUUID?.() ?? Date.now().toString(36)}`,
        name: clean, language, threshold, variants, createdAt: editing?.createdAt ?? Date.now(),
      };
      const next = editing ? library.clips.map(old => old.libraryId === editing.libraryId ? item : old) : [...library.clips, item];
      library.set(next);
      if (editing && updateCopies) useStore.getState().replaceClipInstances(editing.libraryId, item);
      useStore.getState().notify('info', editing ? `${clean}: stamp replaced.` : `${clean}: added to Picture stamps.`);
      setEditing(item); setError('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save stamp.'); }
  };

  return <section className="clip-studio">
    <div className="clip-studio-main">
      <div className="clip-studio-tools">
        <h1>Picture stamps studio</h1>
        <b>Source</b>
        <p className="muted small">The site always removes white with a luminance threshold. A future picture API should return a normal image; this page will still strip the background.</p>
        <button className="btn primary wide" onClick={() => fileInput.current?.click()}>Upload from this computer</button>
        <input ref={fileInput} hidden type="file" accept="image/png,image/jpeg,image/webp" onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void take({ kind: 'file', file }, file.name); }} />
        <div className="clip-api-row">
          <input aria-label="Picture service URL" placeholder="Picture service URL" value={api || sourceUrl} onChange={e => setSourceUrl(e.target.value)} disabled={!!api} />
          <button className="btn" onClick={() => void take({ kind: 'api', url: api || sourceUrl }, 'api-image')}>From picture service</button>
        </div>
        <label className="slider"><span>White threshold <b>{threshold}</b></span>
          <input type="range" min={160} max={254} value={threshold} onChange={e => setThreshold(Number(e.target.value))} />
        </label>
        <p className="muted small">Pixels brighter than this become transparent. Lower the value if a halo remains; raise it if ink disappears.</p>
        <label className="field"><span>Stamp name</span><input aria-label="Stamp name" value={name} maxLength={80} onChange={e => setName(e.target.value)} /></label>
        <fieldset className="symbol-language"><legend>Show this stamp in</legend>
          {([['both', 'Arabic + English'], ['ar', 'Arabic only'], ['en', 'English only']] as const).map(([value, label]) => (
            <label key={value}><input type="radio" name="clip-language" checked={language === value} onChange={() => setLanguage(value)} />{label}</label>
          ))}
        </fieldset>
        {editing && <label className="check"><input type="checkbox" checked={updateCopies} onChange={e => setUpdateCopies(e.target.checked)} />Replace copies already placed in the current drawing</label>}
        <button className="btn primary wide" disabled={!result || busy} onClick={save}>{editing ? 'Save changes' : 'Add to picture stamps'}</button>
        <button className="btn wide" onClick={() => { setBlob(null); setResult(null); setEditing(null); setName(''); setThreshold(DEFAULT_CLIP_THRESHOLD); }}>New stamp</button>
        {(error || library.error) && <div className="warn" role="alert">{error || library.error}</div>}
        {busy && <div className="symbol-analyzing" role="status">Removing white background…</div>}
      </div>
      <div className="clip-studio-preview">
        <div className="clip-checker">{result ? <img src={result.dataUrl} alt="Stamp with white removed" /> : <span>Upload an image to preview the transparent PNG</span>}</div>
        {result && <p className="muted small">{result.width} × {result.height} px · {result.kept} ink pixels kept</p>}
      </div>
    </div>
    <div className="clip-studio-library">
      <div className="heading-row"><b>Saved picture stamps</b><span className="count">{library.clips.length}</span></div>
      <div className="batch-actions">
        <button className="btn sm" onClick={() => download(new Blob([clipLibraryText(library.clips)], { type: 'application/json' }), 'picture-stamps.json')}>Export library</button>
        <button className="btn sm" onClick={() => importInput.current?.click()}>Import library</button>
      </div>
      <input ref={importInput} hidden type="file" accept=".json,application/json" onChange={async e => {
        const file = e.target.files?.[0]; e.target.value = ''; if (!file) return;
        try {
          const incoming = parseClipLibrary(await file.text());
          const ids = new Set(library.clips.map(x => x.libraryId));
          const names = new Set(library.clips.map(x => x.name.toLowerCase()));
          library.set([...library.clips, ...incoming.filter(x => !ids.has(x.libraryId) && !names.has(x.name.toLowerCase()))]);
          setError('');
        } catch (e) { setError(e instanceof Error ? e.message : 'Could not import stamps.'); }
      }} />
      <div className="custom-manager-list">{library.clips.map(item => (
        <article className={`custom-card ${editing?.libraryId === item.libraryId ? 'editing' : ''}`} key={item.libraryId}>
          <div className="clip-checker clip-thumb"><ClipPreview clip={item} size={72} /></div>
          <b>{item.name}</b>
          <div className="small muted">{item.language === 'both' ? 'Arabic + English' : item.language === 'ar' ? 'Arabic only' : 'English only'} · threshold {item.threshold}</div>
          <div className="batch-actions">
            <button className="btn sm" onClick={() => { setEditing(item); setName(item.name); setLanguage(item.language); setThreshold(item.threshold); setResult(item.variants.en ?? item.variants.ar ? { ...(item.variants.en ?? item.variants.ar)!, kept: 1, removed: 0 } : null); }}>Edit</button>
            <button className="btn sm" onClick={() => useStore.getState().addClip(item)}>Insert in drawing</button>
            <button className="btn sm" onClick={() => { library.remove(item.libraryId); if (editing?.libraryId === item.libraryId) setEditing(null); }}>Delete</button>
          </div>
        </article>
      ))}</div>
    </div>
  </section>;
}

export function ClipInspector({ clipId }: { clipId: string }) {
  const clips = useClipStore(s => s.clips);
  const shape = useStore(s => s.shapes.find(q => q.id === clipId));
  if (!shape?.clip) return null;
  return <div className="symbol-inspector">
    <p className="muted small">Picture stamp · threshold {shape.clip.threshold}. White was removed in this browser.</p>
    <label className="field"><span>Replace this placed stamp</span>
      <select value="" onChange={e => { const item = clips.find(x => x.libraryId === e.target.value); if (item) useStore.getState().patchShape(clipId, { clip: structuredClone(item) }, { fit: true }); }}>
        <option value="">Choose from library…</option>
        {clips.map(item => <option key={item.libraryId} value={item.libraryId}>{item.name}</option>)}
      </select>
    </label>
  </div>;
}
