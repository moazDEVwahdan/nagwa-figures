import { FONT_AR, FONT_EN } from '../core/fonts';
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

