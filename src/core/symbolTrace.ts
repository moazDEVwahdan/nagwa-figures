import type { SymbolVector } from './types';

export type SymbolQuality = 'good' | 'warning' | 'poor';
export interface SymbolAssessment {
  quality: SymbolQuality;
  score: number;
  messages: string[];
  width: number;
  height: number;
  contrast: number;
  foreground: number;
}
export interface SymbolTraceResult {
  assessment: SymbolAssessment;
  vector?: SymbolVector;
  previewUrl: string;
}

const MAX_FILE = 5_000_000;
const MAX_TRACE_SIDE = 1024;

function percentile(values: Uint8Array, fraction: number): number {
  const histogram = new Uint32Array(256);
  for (const value of values) histogram[value]++;
  const target = values.length * fraction;
  let total = 0;
  for (let i = 0; i < histogram.length; i++) {
    total += histogram[i];
    if (total >= target) return i;
  }
  return 255;
}

function otsu(values: Uint8Array): number {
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

async function bitmap(file: File): Promise<ImageBitmap> {
  try { return await createImageBitmap(file); }
  catch {
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      return await createImageBitmap(image);
    } finally { URL.revokeObjectURL(url); }
  }
}

function isBlackPath(path: Element): boolean {
  const value = `${path.getAttribute('fill') ?? ''} ${path.getAttribute('style') ?? ''}`.toLowerCase().replace(/\s/g, '');
  return value.includes('#000') || value.includes('rgb(0,0,0)') || value.includes('fill:black');
}

export async function traceSymbolFile(file: File): Promise<SymbolTraceResult> {
  if (file.size > MAX_FILE) throw new Error('Image exceeds 5 MB.');
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw new Error('Use a PNG, JPEG or WebP image.');
  const source = await bitmap(file);
  try {
    const scale = Math.min(1, MAX_TRACE_SIDE / Math.max(source.width, source.height));
    const width = Math.max(1, Math.round(source.width * scale));
    const height = Math.max(1, Math.round(source.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('This browser cannot analyse the image.');
    context.fillStyle = '#fff'; context.fillRect(0, 0, width, height);
    context.drawImage(source, 0, 0, width, height);
    const image = context.getImageData(0, 0, width, height);
    const gray = new Uint8Array(width * height);
    for (let i = 0; i < gray.length; i++) {
      const p = i * 4;
      gray[i] = Math.round(image.data[p] * .2126 + image.data[p + 1] * .7152 + image.data[p + 2] * .0722);
    }
    const low = percentile(gray, .05), high = percentile(gray, .95), contrast = high - low;
    const threshold = otsu(gray);
    let count = 0, minX = width, minY = height, maxX = -1, maxY = -1, border = 0;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const dark = gray[y * width + x] <= threshold;
      if (!dark) continue;
      count++; minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
      if (x < 2 || y < 2 || x >= width - 2 || y >= height - 2) border++;
    }
    const foreground = count / gray.length;
    const messages: string[] = [];
    let quality: SymbolQuality = 'good';
    const poor = (message: string) => { quality = 'poor'; messages.push(message); };
    const warn = (message: string) => { if (quality !== 'poor') quality = 'warning'; messages.push(message); };
    if (source.width < 96 || source.height < 96) poor('Resolution is too low. Upload an image at least 96 × 96 px.');
    else if (source.width < 220 || source.height < 220) warn('A larger image (220 px or more) will produce smoother edges.');
    if (contrast < 45) poor('The symbol and background do not have enough contrast.');
    else if (contrast < 90) warn('Contrast is low. A pure black symbol on white will trace better.');
    if (foreground < .002) poor('No clear black symbol was found.');
    if (foreground > .68) poor('Most of the image is dark. Use a black symbol on a white background.');
    if (count && border / count > .04) warn('The symbol touches the image edge. Add white space around it.');
    if (minX > maxX || minY > maxY) poor('No symbol could be detected.');
    if (quality === 'good') messages.push('Image quality looks good for vector tracing.');
    const score = Math.max(0, Math.min(100, Math.round(
      Math.min(1, Math.min(source.width, source.height) / 300) * 35 +
      Math.min(1, contrast / 170) * 45 +
      (foreground >= .01 && foreground <= .5 ? 20 : 5),
    )));
    const assessment: SymbolAssessment = { quality, score, messages, width: source.width, height: source.height, contrast, foreground };
    const previewUrl = URL.createObjectURL(file);
    if ((quality as SymbolQuality) === 'poor') return { assessment, previewUrl };

    const pad = Math.max(4, Math.round(Math.max(maxX - minX, maxY - minY) * .04));
    const left = Math.max(0, minX - pad), top = Math.max(0, minY - pad);
    const cropWidth = Math.min(width - left, maxX - minX + 1 + pad * 2);
    const cropHeight = Math.min(height - top, maxY - minY + 1 + pad * 2);
    const binary = new ImageData(cropWidth, cropHeight);
    for (let y = 0; y < cropHeight; y++) for (let x = 0; x < cropWidth; x++) {
      const dark = gray[(top + y) * width + left + x] <= threshold;
      const p = (y * cropWidth + x) * 4, value = dark ? 0 : 255;
      binary.data[p] = value; binary.data[p + 1] = value; binary.data[p + 2] = value; binary.data[p + 3] = 255;
    }
    const { default: ImageTracer } = await import('imagetracerjs');
    const svg = ImageTracer.imagedataToSVG(binary, {
      ltres: 1, qtres: 1, pathomit: Math.max(2, Math.round(Math.max(cropWidth, cropHeight) / 180)),
      rightangleenhance: true, colorsampling: 0, numberofcolors: 2, colorquantcycles: 1,
      layering: 0, strokewidth: 0, linefilter: true, roundcoords: 1, viewbox: true, desc: false,
      pal: [{ r: 0, g: 0, b: 0, a: 255 }, { r: 255, g: 255, b: 255, a: 255 }],
    });
    const parsed = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const paths = [...parsed.querySelectorAll('path')].filter(isBlackPath).map((path) => path.getAttribute('d') ?? '').filter(Boolean);
    if (!paths.length) {
      URL.revokeObjectURL(previewUrl);
      return { assessment: { ...assessment, quality: 'poor', messages: ['The image could not be converted into a clean symbol. Try a sharper PNG.'] }, previewUrl: '' };
    }
    const vector = { width: cropWidth, height: cropHeight, paths };
    return { assessment, vector, previewUrl };
  } finally { source.close(); }
}
