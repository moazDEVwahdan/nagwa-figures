import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SceneSvg } from '../src/components/SceneSvg';
import { applyLuminanceThreshold, cropTransparent, countOpaque, isPngDataUrl } from '../src/core/clipImage';
import { clipLibraryText, parseClipLibrary, validateClip } from '../src/core/clips';
import { DEFAULT_CANVAS, DEFAULT_STYLE, newClipShape } from '../src/core/scene';
import { parseProjectText } from '../src/core/project';
import { useStore } from '../src/core/store';
import { fitScene } from '../src/core/world';
import type { SceneData } from '../src/core/types';

const whiteBlack = new Uint8ClampedArray([
  255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255,
  255, 255, 255, 255, 0, 0, 0, 255, 10, 10, 10, 255, 255, 255, 255, 255,
  255, 255, 255, 255, 8, 8, 8, 255, 12, 12, 12, 255, 255, 255, 255, 255,
  255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255,
]);
const stripped = applyLuminanceThreshold({ width: 4, height: 4, data: whiteBlack }, 245);
assert.equal(stripped.data[3], 0);
assert.equal(stripped.data[7], 0);
assert.equal(stripped.data[23], 255);
const cropped = cropTransparent(stripped);
assert.ok(cropped.width <= 4 && cropped.height <= 4);
assert.equal(countOpaque(cropped).kept, 4);
assert.throws(() => cropTransparent(applyLuminanceThreshold({ width: 2, height: 1, data: new Uint8ClampedArray([255, 255, 255, 255, 250, 250, 250, 255]) }, 200)));

const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
assert.ok(isPngDataUrl(png));
assert.equal(isPngDataUrl('data:image/svg+xml,foo'), false);
const raster = { width: 1, height: 1, dataUrl: png };
const item = validateClip({ libraryId: 'clip_test', name: 'Charges', language: 'both', threshold: 245, variants: { ar: raster, en: raster }, createdAt: 1 });
assert.equal(parseClipLibrary(clipLibraryText([item]))[0].name, 'Charges');
const shape = newClipShape(item);
const scene: SceneData = fitScene({ canvas: DEFAULT_CANVAS, style: DEFAULT_STYLE, viewScale: 40, shapes: [shape], points: [], lines: [], marks: [] });
const en = renderToStaticMarkup(createElement(SceneSvg, { data: scene, lang: 'en', interactive: true }));
assert.ok(en.includes('data-clip="clip_test"'));
assert.ok(en.includes(png));
const project = { format: 'nagwa-figure-studio', version: 1, scene, settings: { fileName: 'clip', theme: 'light', lockAll: true, separateLabels: false } };
assert.equal(parseProjectText(JSON.stringify(project)).scene.shapes[0].clip!.name, 'Charges');
useStore.getState().clearAll();
useStore.getState().addClip(item);
assert.equal(useStore.getState().shapes[0].clip!.name, 'Charges');
useStore.getState().replaceClipInstances(item.libraryId, { ...item, name: 'Charges 2' });
assert.equal(useStore.getState().shapes[0].clip!.name, 'Charges 2');
useStore.getState().undo();
assert.equal(useStore.getState().shapes[0].clip!.name, 'Charges');
console.log('PASS: luminance threshold, clip library, rendering and persistence.');
