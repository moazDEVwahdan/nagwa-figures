import { create } from 'zustand';
import type { Lang, SymbolVector, UploadedSymbol } from './types';

export interface SymbolLibraryItem extends UploadedSymbol {
  createdAt: number;
}

export const SYMBOLS_KEY = 'nagwa-figure-studio.symbols.v1';
const LIMIT = 100;
const SIZE_LIMIT = 10_000_000;
const key = (name: string) => name.trim().normalize('NFKC').toLowerCase();

function validVector(value: unknown): value is SymbolVector {
  if (!value || typeof value !== 'object') return false;
  const vector = value as SymbolVector;
  return Number.isFinite(vector.width) && vector.width > 0 && vector.width <= 2048 &&
    Number.isFinite(vector.height) && vector.height > 0 && vector.height <= 2048 &&
    Array.isArray(vector.paths) && vector.paths.length > 0 && vector.paths.length <= 2000 &&
    vector.paths.every(path => typeof path === 'string' && path.length > 0 && path.length <= 500_000 && /^[MmLlHhVvCcSsQqTtAaZz0-9eE+.,\-\s]+$/.test(path));
}

export function validateSymbol(value: unknown): SymbolLibraryItem {
  if (!value || typeof value !== 'object') throw new Error('Invalid symbol.');
  const item = value as SymbolLibraryItem;
  const name = item.name?.trim().normalize('NFKC');
  if (!item.libraryId || typeof item.libraryId !== 'string' || item.libraryId.length > 120 ||
      !name || name.length > 80 || !['ar', 'en', 'both'].includes(item.language) ||
      !Number.isFinite(item.createdAt)) throw new Error('Invalid symbol details.');
  const required: Lang[] = item.language === 'both' ? ['ar', 'en'] : [item.language];
  if (!item.variants || !required.every(lang => validVector(item.variants[lang])) ||
      Object.entries(item.variants).some(([lang, vector]) => !['ar', 'en'].includes(lang) || !validVector(vector))) {
    throw new Error(`Invalid vector data for ${name}.`);
  }
  return { libraryId: item.libraryId, name, language: item.language, variants: structuredClone(item.variants), createdAt: item.createdAt };
}

export function symbolLibraryText(symbols: SymbolLibraryItem[]): string {
  if (symbols.length > LIMIT) throw new Error(`Maximum ${LIMIT} saved symbols.`);
  const text = JSON.stringify({ format: 'nagwa-symbol-library', version: 1, symbols });
  if (new TextEncoder().encode(text).length > SIZE_LIMIT) throw new Error('Symbol library exceeds 10 MB.');
  return text;
}

export function parseSymbolLibrary(text: string): SymbolLibraryItem[] {
  if (new TextEncoder().encode(text).length > SIZE_LIMIT) throw new Error('Symbol library exceeds 10 MB.');
  const value = JSON.parse(text);
  if (value?.format !== 'nagwa-symbol-library' || value.version !== 1 || !Array.isArray(value.symbols) || value.symbols.length > LIMIT) {
    throw new Error('Invalid symbol library.');
  }
  const names = new Set<string>(), ids = new Set<string>();
  return value.symbols.map((raw: unknown) => {
    const item = validateSymbol(raw), nameKey = key(item.name);
    if (names.has(nameKey) || ids.has(item.libraryId)) throw new Error('Duplicate symbol name or ID.');
    names.add(nameKey); ids.add(item.libraryId); return item;
  });
}

interface SymbolStore {
  symbols: SymbolLibraryItem[];
  error: string;
  set: (symbols: SymbolLibraryItem[]) => void;
  remove: (id: string) => void;
}
export const useSymbolStore = create<SymbolStore>((set) => ({
  symbols: [], error: '',
  set: symbols => {
    const checked = parseSymbolLibrary(symbolLibraryText(symbols));
    set({ symbols: checked, error: '' });
    try { localStorage.setItem(SYMBOLS_KEY, symbolLibraryText(checked)); }
    catch { set({ error: 'Symbols could not be autosaved. Export the library to keep a backup.' }); }
  },
  remove: id => {
    const next = useSymbolStore.getState().symbols.filter(symbol => symbol.libraryId !== id);
    useSymbolStore.getState().set(next);
  },
}));

export function restoreSymbols(): void {
  try {
    const text = localStorage.getItem(SYMBOLS_KEY);
    if (text) useSymbolStore.setState({ symbols: parseSymbolLibrary(text), error: '' });
  } catch { useSymbolStore.setState({ error: 'The saved symbol library could not be restored.' }); }
}

export function symbolNameExists(name: string, exceptId?: string): boolean {
  return useSymbolStore.getState().symbols.some(item => item.libraryId !== exceptId && key(item.name) === key(name));
}
