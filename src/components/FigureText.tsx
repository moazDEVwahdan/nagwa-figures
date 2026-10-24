import { FONT_AR, FONT_EN } from '../core/fonts';
import { ALEF_LOOP } from '../core/labels';
import type { Lang, Vec } from '../core/types';
interface TxtProps {
  pos: Vec;
  text: string;
  lang: Lang;
  size: number;
  italic?: boolean;
  interactive: boolean;
  locked: boolean;
  owner?: string;
  shapeId?: string;
  labelKey?: string;
  con?: string;
  direction?:'ltr'|'rtl';
  sub?: string;
  flip?: boolean;
}

function AlefLoop({ size }: { size: number }) {
  const h = size * 1.28, w = size * 0.58;
  return (
    <path
      d={`M ${w * 0.3} ${h} L ${w * 0.3} ${h * 0.26} C ${w * 0.3} ${h * 0.02} ${w * 0.98} ${h * 0.03} ${w * 0.96} ${h * 0.22} C ${w * 0.94} ${h * 0.38} ${w * 0.48} ${h * 0.44} ${w * 0.3} ${h * 0.33}`}
      fill="none"
      stroke="#000"
      strokeWidth={Math.max(1.7, size * 0.1)}
      strokeLinecap="round"
      strokeLinejoin="round"
      transform={`translate(${-w / 2} ${-h / 2})`}
    />
  );
}

export function Txt({ pos, text, lang, size, italic, interactive, locked, owner, shapeId, labelKey, con, direction, sub, flip }: TxtProps) {
  const attrs: Record<string, unknown> = {};
  if (interactive) {
    if (shapeId) attrs['data-shape-id'] = shapeId;
    if (labelKey) attrs['data-label-key'] = labelKey;
    if (con) attrs['data-con'] = con;
    attrs['data-owner'] = owner ?? '';
    attrs['data-locked'] = locked ? '1' : '0';
    attrs.style = { cursor: locked ? 'default' : 'grab' };
    attrs.pointerEvents = 'all';
  }
  if (text.includes(ALEF_LOOP)) {
    const parts = text.split(ALEF_LOOP);
    return (
      <g transform={`translate(${pos.x} ${pos.y})`} {...attrs}>
        {parts.length === 2 && !parts[0] && !parts[1] ? <AlefLoop size={size} /> : (
          <g>
            {parts.map((chunk, i) => (
              <g key={i} transform={`translate(${(i - (parts.length - 1) / 2) * size * 0.7} 0)`}>
                {i > 0 && <AlefLoop size={size} />}
                {chunk ? <text x={0} y={0} dy="0.35em" textAnchor="middle" fontSize={size} fontFamily={FONT_AR} fill="#000">{chunk}</text> : null}
              </g>
            ))}
          </g>
        )}
        {sub ? <text x={size * 0.28} y={size * 0.42} fontSize={size * 0.62} fontFamily={FONT_AR} fill="#000">{sub}</text> : null}
      </g>
    );
  }
  return (
    <text
      x={0}
      y={0}
      dy="0.35em"
      textAnchor="middle"
      fontSize={size}
      fontFamily={lang === 'ar' ? FONT_AR : FONT_EN}
      fontStyle={italic && lang === 'en' ? 'italic' : 'normal'}
      unicodeBidi={flip || direction==='ltr' ? 'bidi-override' : undefined}
      direction={flip ? 'rtl' : (direction??(lang === 'ar' ? 'rtl' : 'ltr'))}
      fill="#000"
      transform={`translate(${pos.x} ${pos.y})`}
      {...attrs}
    >
      {text}{sub ? <tspan fontSize={size * 0.62} dy={size * 0.28} fontStyle="normal">{sub}</tspan> : null}
    </text>
  );
}
