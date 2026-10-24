export const DEFAULT_CLIP_THRESHOLD = 245;
const MAX_FILE = 5_000_000;
const MAX_SIDE = 1024;
const UNIFORM_STD = 12;
const UNIFORM_MIN_MEAN = 180;

export type ClipMethod = 'threshold' | 'rembg' | 'threshold-fallback';

export interface ClipRasterResult {
  width: number;
  height: number;
  dataUrl: string;
  kept: number;
  removed: number;
  method: ClipMethod;
  grabCut: boolean;
}

export interface PixelBox {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export interface ClipPrepareOpts {
  grabCut?: boolean;
}

function luminance(r: number, g: number, b: number): number {
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
}

/** Luminance above `threshold` (0–255) becomes fully transparent. */
export function applyLuminanceThreshold(box: PixelBox, threshold: number): PixelBox {
  const t = Math.max(0, Math.min(255, Math.round(threshold)));
  const data = new Uint8ClampedArray(box.data);
  for (let i = 0; i < data.length; i += 4) {
    const y = luminance(data[i], data[i + 1], data[i + 2]);
    if (y > t) data[i + 3] = 0;
  }
  return { width: box.width, height: box.height, data };
}

export function borderStats(box: PixelBox): { stdMax: number; meanY: number } {
  const { width, height, data } = box;
  const rows: number[] = [];
  const push = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    rows.push(data[i], data[i + 1], data[i + 2]);
  };
  for (let x = 0; x < width; x++) { push(x, 0); push(x, height - 1); }
  for (let y = 1; y < height - 1; y++) { push(0, y); push(width - 1, y); }
  const n = rows.length / 3;
  if (!n) return { stdMax: 0, meanY: 0 };
  const mean = [0, 0, 0];
  for (let i = 0; i < rows.length; i += 3) {
    mean[0] += rows[i]; mean[1] += rows[i + 1]; mean[2] += rows[i + 2];
  }
  mean[0] /= n; mean[1] /= n; mean[2] /= n;
  const varCh = [0, 0, 0];
  for (let i = 0; i < rows.length; i += 3) {
    varCh[0] += (rows[i] - mean[0]) ** 2;
    varCh[1] += (rows[i + 1] - mean[1]) ** 2;
    varCh[2] += (rows[i + 2] - mean[2]) ** 2;
  }
  const stdMax = Math.sqrt(Math.max(varCh[0], varCh[1], varCh[2]) / n);
  return { stdMax, meanY: luminance(mean[0], mean[1], mean[2]) };
}

/** Uniform *light* border — safe for Otsu INV. Dark-uniform pages skip this path. */
export function bgIsUniformLight(box: PixelBox, thresh = UNIFORM_STD, minMean = UNIFORM_MIN_MEAN): boolean {
  const { stdMax, meanY } = borderStats(box);
  return stdMax < thresh && meanY >= minMean;
}

export function otsu(values: Uint8Array): number {
  const histogram = new Uint32Array(256);
  for (const value of values) histogram[value]++;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * histogram[i];
  let background = 0, backgroundWeight = 0, best = 127, bestVariance = -1;
  for (let i = 0; i < 256; i++) {
    backgroundWeight += histogram[i];
    if (!backgroundWeight) continue;
    const foregroundWeight = values.length - backgroundWeight;
    if (!foregroundWeight) break;
    background += i * histogram[i];
    const meanBackground = background / backgroundWeight;
    const meanForeground = (sum - background) / foregroundWeight;
    const variance = backgroundWeight * foregroundWeight * (meanBackground - meanForeground) ** 2;
    if (variance > bestVariance) { bestVariance = variance; best = i; }
  }
  return best;
}

export function grayPlane(box: PixelBox): Uint8Array {
  const gray = new Uint8Array(box.width * box.height);
  for (let i = 0, p = 0; i < box.data.length; i += 4, p++) {
    gray[p] = Math.round(luminance(box.data[i], box.data[i + 1], box.data[i + 2]));
  }
  return gray;
}

export function otsuInvMask(box: PixelBox): Uint8Array {
  const gray = grayPlane(box);
  const t = otsu(gray);
  const mask = new Uint8Array(gray.length);
  for (let i = 0; i < gray.length; i++) mask[i] = gray[i] < t ? 255 : 0;
  return mask;
}

function morph(mask: Uint8Array, width: number, height: number, dilate: boolean, radius = 2): Uint8Array {
  const next = new Uint8Array(mask.length);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let hit = dilate ? 0 : 255;
    for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= width || yy >= height) continue;
      const v = mask[yy * width + xx];
      if (dilate) { if (v) hit = 255; }
      else if (!v) hit = 0;
    }
    next[y * width + x] = hit;
  }
  return next;
}

/** Keep the largest blob, close small holes, soften a 1px halo. */
export function cleanupMask(mask: Uint8Array, width: number, height: number): Uint8Array {
  const n = width * height;
  const labels = new Int32Array(n);
  labels.fill(-1);
  const areas: number[] = [];
  let lab = 0;
  const qx = new Int32Array(n), qy = new Int32Array(n);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const start = y * width + x;
    if (!mask[start] || labels[start] >= 0) continue;
    let head = 0, tail = 0, area = 0;
    qx[tail] = x; qy[tail] = y; tail++;
    labels[start] = lab;
    while (head < tail) {
      const cx = qx[head], cy = qy[head]; head++;
      area++;
      const neigh = [[cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1]];
      for (const [nx, ny] of neigh) {
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const i = ny * width + nx;
        if (!mask[i] || labels[i] >= 0) continue;
        labels[i] = lab;
        qx[tail] = nx; qy[tail] = ny; tail++;
      }
    }
    areas.push(area);
    lab++;
  }
  let kept = new Uint8Array(mask);
  if (lab > 1) {
    let best = 0;
    for (let i = 1; i < areas.length; i++) if (areas[i] > areas[best]) best = i;
    kept = new Uint8Array(n);
    for (let i = 0; i < n; i++) if (labels[i] === best) kept[i] = 255;
  }
  const closed = morph(morph(kept, width, height, true, 2), width, height, false, 2);
  const blur = new Uint8Array(n);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let sum = 0, count = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= width || yy >= height) continue;
      sum += closed[yy * width + xx];
      count++;
    }
    blur[y * width + x] = Math.round(sum / count);
  }
  return blur;
}

export function applyMask(box: PixelBox, mask: Uint8Array): PixelBox {
  const data = new Uint8ClampedArray(box.data);
  for (let p = 0, i = 3; p < mask.length; p++, i += 4) data[i] = mask[p];
  return { width: box.width, height: box.height, data };
}

export function cropTransparent(box: PixelBox, pad = 2): PixelBox {
  const { width, height, data } = box;
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (data[(y * width + x) * 4 + 3] === 0) continue;
    minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
  }
  if (maxX < minX) throw new Error('The threshold removed the whole picture. Lower it so the drawing stays.');
  const left = Math.max(0, minX - pad), top = Math.max(0, minY - pad);
  const cropW = Math.min(width - left, maxX - minX + 1 + pad * 2);
  const cropH = Math.min(height - top, maxY - minY + 1 + pad * 2);
  const next = new Uint8ClampedArray(cropW * cropH * 4);
  for (let y = 0; y < cropH; y++) {
    const src = ((top + y) * width + left) * 4;
    next.set(data.subarray(src, src + cropW * 4), y * cropW * 4);
  }
  return { width: cropW, height: cropH, data: next };
}

export function countOpaque(box: PixelBox): { kept: number; removed: number } {
  let kept = 0;
  for (let i = 3; i < box.data.length; i += 4) if (box.data[i]) kept++;
  const total = box.width * box.height;
  return { kept, removed: total - kept };
}

export function isPngDataUrl(value: string): boolean {
  return /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(value) && value.length <= 2_000_000;
}

export type ClipImageSource =
  | { kind: 'file'; file: File }
  | { kind: 'api'; url: string };

export async function loadClipSource(source: ClipImageSource): Promise<Blob> {
  if (source.kind === 'file') {
    if (source.file.size > MAX_FILE) throw new Error('Image exceeds 5 MB.');
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(source.file.type)) throw new Error('Use a PNG, JPEG or WebP image.');
    return source.file;
  }
  const url = source.url.trim();
  if (!url) throw new Error('The picture service is not connected yet.');
  const response = await fetch(url);
  if (!response.ok) throw new Error('The picture service did not return an image.');
  const blob = await response.blob();
  if (blob.size > MAX_FILE) throw new Error('The returned image exceeds 5 MB.');
  if (blob.type && !['image/png', 'image/jpeg', 'image/webp', 'application/octet-stream'].includes(blob.type)) {
    throw new Error('The picture service must return a PNG, JPEG or WebP image.');
  }
  return blob;
}

export function clipApiUrl(): string {
  const env = (import.meta as ImportMeta & { env?: { DEV?: boolean; VITE_CLIP_API_URL?: string } }).env;
  const configured = env?.VITE_CLIP_API_URL?.trim();
  if (configured) return configured.replace(/\/$/, '');
  if (env?.DEV) return '/clip-api';
  return '';
}

export async function clipApiHealth(): Promise<{ ok: boolean; model?: string }> {
  const base = clipApiUrl();
  if (!base) return { ok: false };
  try {
    const response = await fetch(`${base}/health`, { signal: AbortSignal.timeout(1500) });
    if (!response.ok) return { ok: false };
    const body = await response.json() as { ok?: boolean; model?: string };
    return { ok: !!body.ok, model: body.model };
  } catch {
    return { ok: false };
  }
}

async function rasterize(blob: Blob): Promise<PixelBox> {
  const bitmap = await createImageBitmap(blob);
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('This browser cannot read the image.');
    context.drawImage(bitmap, 0, 0, width, height);
    const image = context.getImageData(0, 0, width, height);
    return { width, height, data: image.data };
  } finally { bitmap.close(); }
}

function toPngDataUrl(box: PixelBox): string {
  const canvas = document.createElement('canvas');
  canvas.width = box.width; canvas.height = box.height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser cannot encode PNG.');
  const pixels = new Uint8ClampedArray(box.data);
  context.putImageData(new ImageData(pixels, box.width, box.height), 0, 0);
  const dataUrl = canvas.toDataURL('image/png');
  if (!isPngDataUrl(dataUrl)) throw new Error('Could not encode a PNG stamp.');
  return dataUrl;
}

function finishBox(box: PixelBox, method: ClipMethod, grabCut: boolean): ClipRasterResult {
  const cropped = cropTransparent(box);
  const { kept, removed } = countOpaque(cropped);
  if (kept < 20) throw new Error('Too little ink remains after background removal.');
  return { width: cropped.width, height: cropped.height, dataUrl: toPngDataUrl(cropped), kept, removed, method, grabCut };
}

export function prepareClipLocal(box: PixelBox): ClipRasterResult {
  const mask = cleanupMask(otsuInvMask(box), box.width, box.height);
  return finishBox(applyMask(box, mask), 'threshold', false);
}

async function prepareViaApi(blob: Blob, grabCut: boolean): Promise<ClipRasterResult> {
  const base = clipApiUrl();
  const response = await fetch(`${base}/remove-bg?grabcut=${grabCut ? '1' : '0'}`, {
    method: 'POST',
    headers: { 'Content-Type': blob.type || 'application/octet-stream' },
    body: blob,
  });
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(text || 'The local clip API could not remove the background.');
  }
  const methodRaw = response.headers.get('X-Clip-Method');
  const method: ClipMethod = methodRaw === 'threshold' ? 'threshold' : 'rembg';
  const usedGrab = response.headers.get('X-Clip-GrabCut') === '1';
  const png = await response.blob();
  return finishBox(await rasterize(png), method, usedGrab);
}

export async function prepareClip(blob: Blob, opts: ClipPrepareOpts = {}): Promise<ClipRasterResult> {
  const grabCut = opts.grabCut !== false;
  const source = await rasterize(blob);
  const uniform = bgIsUniformLight(source);
  const api = await clipApiHealth();
  if (api.ok) {
    try { return await prepareViaApi(blob, grabCut && !uniform); }
    catch (e) {
      if (uniform) return { ...prepareClipLocal(source), method: 'threshold-fallback' };
      throw e instanceof Error ? e : new Error('The local clip API failed.');
    }
  }
  if (uniform) return prepareClipLocal(source);
  throw new Error('This photo needs rembg. In a second terminal run: npm run clip-api  (first start downloads the model once, then it stays on this PC).');
}
