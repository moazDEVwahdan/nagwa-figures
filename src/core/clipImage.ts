export const DEFAULT_CLIP_THRESHOLD = 245;
const MAX_FILE = 5_000_000;
const MAX_SIDE = 1024;

export interface ClipRasterResult {
  width: number;
  height: number;
  dataUrl: string;
  kept: number;
  removed: number;
}

export interface PixelBox {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

/** Luminance above `threshold` (0–255) becomes fully transparent. */
export function applyLuminanceThreshold(box: PixelBox, threshold: number): PixelBox {
  const t = Math.max(0, Math.min(255, Math.round(threshold)));
  const data = new Uint8ClampedArray(box.data);
  for (let i = 0; i < data.length; i += 4) {
    const y = data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722;
    if (y > t) data[i + 3] = 0;
  }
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

/** The API only returns a raster (white background included). The site always strips it. */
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
  const env = (import.meta as ImportMeta & { env?: { VITE_CLIP_API_URL?: string } }).env;
  return env?.VITE_CLIP_API_URL?.trim() ?? '';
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

export async function prepareClip(blob: Blob, threshold = DEFAULT_CLIP_THRESHOLD): Promise<ClipRasterResult> {
  const source = await rasterize(blob);
  const stripped = applyLuminanceThreshold(source, threshold);
  const cropped = cropTransparent(stripped);
  const { kept, removed } = countOpaque(cropped);
  if (kept < 20) throw new Error('Too little ink remains. Lower the threshold.');
  return { width: cropped.width, height: cropped.height, dataUrl: toPngDataUrl(cropped), kept, removed };
}
