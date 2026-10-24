import { create } from 'zustand';
import { isPngDataUrl } from './clipImage';
import type { ClipRaster, Lang, UploadedClip } from './types';

export interface ClipLibraryItem extends UploadedClip {
  createdAt: number;
}

export const CLIPS_KEY = 'nagwa-figure-studio.clips.v1';
const LIMIT = 80;
const SIZE_LIMIT = 12_000_000;
const key = (name: string) => name.trim().normalize('NFKC').toLowerCase();

function validRaster(value: unknown): value is ClipRaster {
  if (!value || typeof value !== 'object') return false;
  const raster = value as ClipRaster;
  return Number.isFinite(raster.width) && raster.width > 0 && raster.width <= 2048 &&
    Number.isFinite(raster.height) && raster.height > 0 && raster.height <= 2048 &&
    typeof raster.dataUrl === 'string' && isPngDataUrl(raster.dataUrl);
}

export function validateClip(value: unknown): ClipLibraryItem {
  if (!value || typeof value !== 'object') throw new Error('Invalid picture stamp.');
  const item = value as ClipLibraryItem;
  const name = item.name?.trim().normalize('NFKC');
  if (!item.libraryId || typeof item.libraryId !== 'string' || item.libraryId.length > 120 ||
      !name || name.length > 80 || !['ar', 'en', 'both'].includes(item.language) ||
      !Number.isFinite(item.createdAt) || !Number.isFinite(item.threshold) || item.threshold < 0 || item.threshold > 255) {
    throw new Error('Invalid picture-stamp details.');
  }
  const required: Lang[] = item.language === 'both' ? ['ar', 'en'] : [item.language];
  if (!item.variants || !required.every(lang => validRaster(item.variants[lang])) ||
      Object.entries(item.variants).some(([lang, raster]) => !['ar', 'en'].includes(lang) || !validRaster(raster))) {
    throw new Error(`Invalid PNG data for ${name}.`);
  }
  return { libraryId: item.libraryId, name, language: item.language, threshold: item.threshold, variants: structuredClone(item.variants), createdAt: item.createdAt };
}

export function clipLibraryText(clips: ClipLibraryItem[]): string {
  if (clips.length > LIMIT) throw new Error(`Maximum ${LIMIT} saved picture stamps.`);
  const text = JSON.stringify({ format: 'nagwa-clip-library', version: 1, clips });
  if (new TextEncoder().encode(text).length > SIZE_LIMIT) throw new Error('Picture-stamp library exceeds 12 MB.');
  return text;
}

export function parseClipLibrary(text: string): ClipLibraryItem[] {
  if (new TextEncoder().encode(text).length > SIZE_LIMIT) throw new Error('Picture-stamp library exceeds 12 MB.');
  const value = JSON.parse(text);
  if (value?.format !== 'nagwa-clip-library' || value.version !== 1 || !Array.isArray(value.clips) || value.clips.length > LIMIT) {
    throw new Error('Invalid picture-stamp library.');
  }
  const names = new Set<string>(), ids = new Set<string>();
  return value.clips.map((raw: unknown) => {
    const item = validateClip(raw), nameKey = key(item.name);
    if (names.has(nameKey) || ids.has(item.libraryId)) throw new Error('Duplicate picture-stamp name or ID.');
    names.add(nameKey); ids.add(item.libraryId); return item;
  });
}

interface ClipStore {
  clips: ClipLibraryItem[];
  error: string;
  set: (clips: ClipLibraryItem[]) => void;
  remove: (id: string) => void;
}
export const useClipStore = create<ClipStore>((set) => ({
  clips: [], error: '',
  set: clips => {
    const checked = parseClipLibrary(clipLibraryText(clips));
    set({ clips: checked, error: '' });
    try { localStorage.setItem(CLIPS_KEY, clipLibraryText(checked)); }
    catch { set({ error: 'Picture stamps could not be autosaved. Export the library to keep a backup.' }); }
  },
  remove: id => {
    const next = useClipStore.getState().clips.filter(clip => clip.libraryId !== id);
    useClipStore.getState().set(next);
  },
}));

export function restoreClips(): void {
  try {
    const text = localStorage.getItem(CLIPS_KEY);
    if (text) useClipStore.setState({ clips: parseClipLibrary(text), error: '' });
  } catch { useClipStore.setState({ error: 'The saved picture-stamp library could not be restored.' }); }
}

export function clipNameExists(name: string, exceptId?: string): boolean {
  return useClipStore.getState().clips.some(item => item.libraryId !== exceptId && key(item.name) === key(name));
}
