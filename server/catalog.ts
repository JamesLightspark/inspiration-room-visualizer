import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Catalog, Product } from '../src/types';

const catalogPath = path.resolve(process.env.CATALOG_PATH || 'data/catalog.json');

let cached: { at: number; data: Catalog } | null = null;

/** Reads the catalog file, re-reading at most every 60s so a fresh scrape is picked up without a restart. */
export async function getCatalog(): Promise<Catalog> {
  if (cached && Date.now() - cached.at < 60_000) return cached.data;
  const data = JSON.parse(await readFile(catalogPath, 'utf8')) as Catalog;
  cached = { at: Date.now(), data };
  return data;
}

export async function getProducts(ids: string[]): Promise<Product[]> {
  const { products } = await getCatalog();
  const byId = new Map(products.map((p) => [p.id, p]));
  return ids.map((id) => byId.get(id)).filter((p): p is Product => Boolean(p));
}

/** Compact one-line-per-product listing for LLM prompts. */
export function catalogForPrompt(products: Product[]): string {
  return products
    .map((p) => {
      const d = p.dims;
      const dims = d ? [d.w && `W${d.w}`, d.d && `D${d.d}`, d.h && `H${d.h}`].filter(Boolean).join(' ') + ' in' : '';
      return [p.id, p.name, `${p.room} › ${p.category}`, p.brand ?? '', `$${p.price}`, dims].join(' | ');
    })
    .join('\n');
}

export function parseDataUrl(dataUrl: string): { mediaType: string; data: string } {
  const m = /^data:(image\/[a-z+.-]+);base64,(.+)$/i.exec(dataUrl || '');
  if (!m) throw new Error('Expected a base64 image data URL');
  return { mediaType: m[1].toLowerCase(), data: m[2] };
}
