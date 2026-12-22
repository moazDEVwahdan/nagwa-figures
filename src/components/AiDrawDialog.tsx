import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { bridgeHealth, drawWithAi, type BridgeHealth } from '../core/aiDraw';

const at = (f: string) => new URL('ai-bridge/' + f, location.href).href;
const MAC = `curl -fsSL ${at('install.sh')} | bash`;
const WIN = `irm ${at('install.ps1')} | iex`;

/** Draw a figure from an alt text with the user's own Claude (through a local bridge). */
export function AiDrawDialog({ onClose }: { onClose: () => void }) {
  const [health, setHealth] = useState<BridgeHealth | null | undefined>(undefined);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const [err, setErr] = useState('');
  const alive = useRef(true);
  const refresh = useCallback(async () => { const h = await bridgeHealth(); if (alive.current) setHealth(h); }, []);
  useEffect(() => {
    alive.current = true; refresh();
    const iv = setInterval(() => { if (!busy) refresh(); }, 4000);
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', k);
    return () => { alive.current = false; clearInterval(iv); window.removeEventListener('keydown', k); };
  }, [onClose, refresh, busy]);
  const old = !!health?.ok && (health.bridge ?? '0') < '0.2.0';
  const ready = !!health?.ok && !old && !!health.claude?.found && health.claude.loggedIn;
  const go = async () => {
    setErr(''); setLog([]);
    if (!ready && !(window as any).nagwa.parseAlt(text)) { setErr('The tool cannot read this description by itself, so it needs Claude. Run the setup line above (it stays running), then press Draw again.'); return; }
    setBusy(true);
    try { const r = await drawWithAi(text, (l) => setLog((x) => [...x, l])); setLog((x) => [...x, `Done (${r.source}).`]); }
    catch (e: any) { setErr(e.message || String(e)); if (e.code === 'not-logged-in') refresh(); }
    finally { setBusy(false); }
  };
  const copy = (s: string) => { try { navigator.clipboard.writeText(s); } catch { /* ignore */ } };
  const status = health === undefined ? 'Checking…' : !health ? 'Not running' : old ? 'Bridge is out of date, run the setup line again' : !health.claude?.found ? 'Running, Claude CLI missing' : !health.claude.loggedIn ? 'Running, Claude not logged in' : `Ready${health.claude.email ? ' · ' + health.claude.email : ''}`;
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="symbol-modal" role="dialog" aria-label="Draw with AI" style={{ width: 'min(640px,94vw)' }}>
        <h2>Draw with AI <small style={{ fontWeight: 400, opacity: .7 }}>(experiment)</small></h2>
        <p className="hint">Uses your own Claude account, through the Claude CLI on your computer. Status: <b>{status}</b></p>
        {!ready && (<>
          <div className="hint" style={{ lineHeight: 1.7 }}>
            <b>One-time setup:</b> open Terminal (Mac) or PowerShell (Windows), paste the line below and press Enter. It installs what is missing, asks you to log in to Claude, then starts the bridge. Keep that window open while you use this.
            <div style={{ margin: '6px 0' }}><b>Mac:</b> <button className="btn sm" style={{ width: 'auto', display: 'inline-block' }} onClick={() => copy(MAC)}>Copy</button><code style={{ display: 'block', overflowX: 'auto', whiteSpace: 'nowrap', padding: 6, marginTop: 4, background: 'rgba(127,127,127,.15)', borderRadius: 6 }}>{MAC}</code></div>
            <div style={{ margin: '6px 0' }}><b>Windows:</b> <button className="btn sm" style={{ width: 'auto', display: 'inline-block' }} onClick={() => copy(WIN)}>Copy</button><code style={{ display: 'block', overflowX: 'auto', whiteSpace: 'nowrap', padding: 6, marginTop: 4, background: 'rgba(127,127,127,.15)', borderRadius: 6 }}>{WIN}</code></div>
            <p>If Chrome asks to allow this site to connect to devices on your local network, choose Allow.</p>
          </div>
        </>)}
        <label className="field"><span>Describe the figure (alt text)</span>
          <textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Right triangle ABC with the right angle at B, AB = 6 cm and BC = 8 cm." style={{ width: '100%' }} /></label>
        {log.length > 0 && <pre className="hint" style={{ whiteSpace: 'pre-wrap', margin: '6px 0' }}>{log.join('\n')}</pre>}
        {err && <p className="hint" style={{ color: '#c0392b' }}>{err}</p>}
        <div className="modal-actions">
          <button className="btn ghost" onClick={onClose} disabled={busy}>Close</button>
          <button className="btn primary" onClick={go} disabled={busy || !text.trim()}>{busy ? 'Drawing…' : 'Draw'}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
