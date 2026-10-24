import type { Lang } from './types';

/** Same delimiter as QMS preview-renderer: inline math in single backticks. */
export function splitQmsMath(src: string): Array<{ kind: 'text' | 'math'; value: string }> {
  const out: Array<{ kind: 'text' | 'math'; value: string }> = [];
  const re = /`([^`]+)`/g;
  let last = 0, m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    if (m.index > last) out.push({ kind: 'text', value: src.slice(last, m.index) });
    out.push({ kind: 'math', value: m[1] });
    last = m.index + m[0].length;
  }
  if (last < src.length) out.push({ kind: 'text', value: src.slice(last) });
  return out.filter((s) => s.value.length);
}

export function mathLocale(tex: string): Lang {
  return /[\u0600-\u06FF\u0660-\u0669]/.test(tex) ? 'ar' : 'en';
}
