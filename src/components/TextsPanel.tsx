import { useEffect, useState } from 'react';
import { useStore } from '../core/store';
import { Tooltip } from './Tooltip';

function preview(ar: string, en: string) {
  const t = (en.trim() || ar.trim()).replace(/\s+/g, ' ');
  return t.length > 28 ? t.slice(0, 27) + '…' : t || 'Text';
}

export function TextsPanel() {
  const shapes = useStore((s) => s.shapes);
  const selectedId = useStore((s) => s.selectedId);
  const captions = shapes.filter((q) => q.caption);
  const { setTextComposer, select, removeShape } = useStore.getState();
  return (
    <div className="texts-panel">
      <Tooltip tip="Opens a bar at the top. Write Arabic and English separately. Math goes in backticks like `\\frac{\\text{Area}}{5}`. Use \\text{...} for connected words and \\alef for the looped alif.">
        <button type="button" className="btn primary wide" onClick={() => setTextComposer('new')}>New text</button>
      </Tooltip>
      {captions.length > 0 && (
        <ul className="texts-list">
          {captions.map((s) => (
            <li key={s.id}>
              <button type="button" className={`texts-item ${s.id === selectedId ? 'on' : ''}`} onClick={() => { select(s.id); setTextComposer(s.id); }}>
                {preview(s.caption!.ar, s.caption!.en)}
              </button>
              <button type="button" className="icon-btn danger" aria-label="Delete text" onClick={() => removeShape(s.id)}>✕</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function TextComposer() {
  const composer = useStore((s) => s.textComposer);
  const shapes = useStore((s) => s.shapes);
  const editing = typeof composer === 'string' ? shapes.find((s) => s.id === composer && s.caption) : undefined;
  const [ar, setAr] = useState('');
  const [en, setEn] = useState('');
  useEffect(() => {
    if (composer === 'new') { setAr(''); setEn(''); }
    else if (editing) { setAr(editing.caption!.ar); setEn(editing.caption!.en); }
  }, [composer, editing?.id, editing?.caption?.ar, editing?.caption?.en]);
  if (!composer) return null;
  const { addCaption, patchShape, setTextComposer } = useStore.getState();
  const save = () => {
    if (composer === 'new') addCaption({ ar, en });
    else if (editing) {
      if (!ar.trim() && !en.trim()) useStore.getState().notify('error', 'Write Arabic or English text first.');
      else patchShape(editing.id, { caption: { ar: ar.slice(0, 4000), en: en.slice(0, 4000) } }, { fit: true });
    }
  };
  return (
    <div className="text-composer" role="region" aria-label="Figure text">
      <div className="text-composer-fields">
        <label>
          <span>Arabic</span>
          <textarea dir="rtl" lang="ar" rows={2} maxLength={4000} value={ar} onChange={(e) => setAr(e.target.value)} placeholder={'المعادلة بين ` ` مثل `\\frac{\\text{المساحة}}{5}`'} />
        </label>
        <label>
          <span>English</span>
          <textarea dir="ltr" lang="en" rows={2} maxLength={4000} value={en} onChange={(e) => setEn(e.target.value)} placeholder={'Math in `backticks`, e.g. `\\frac{\\text{Area}}{5}`'} />
        </label>
      </div>
      <div className="text-composer-actions">
        <span className="muted small">{'Same as QMS: math in backticks. Connected words: \\text{Area}. Looped alif: \\alef.'}</span>
        <button type="button" className="btn primary" onClick={save}>{composer === 'new' ? 'Add to drawing' : 'Update'}</button>
        <button type="button" className="btn" onClick={() => setTextComposer(null)}>Close</button>
      </div>
    </div>
  );
}
