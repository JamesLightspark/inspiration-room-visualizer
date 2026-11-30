/**
 * Pulls the full INspiration Furniture catalog into data/catalog.json.
 *
 *   npm run scrape                       # all furniture + decor categories
 *   npm run scrape -- sofas beds rugs    # just these category slugs
 *   npm run scrape -- --limit 20         # cap products per category (quick test)
 *
 * The store runs nopCommerce. Category pages paginate with ?pagenumber=N; product pages expose
 * og:image (ImageKit CDN), name, price, SKU, manufacturer and breadcrumbs. We crawl politely
 * (one request at a time, ~700ms apart). Selectors fall back to Open Graph / schema.org meta
 * where possible, so minor theme changes shouldn't break it — check the summary it prints.
 */
import * as cheerio from 'cheerio';
import { writeFile } from 'node:fs/promises';
import type { Product } from '../src/types';

const BASE = 'https://inspirationfurniture.ca';
const DEFAULT_CATEGORIES = [
  'sofas', 'sectionals', 'accent-chairs', 'coffee-tables', 'side-tables', 'entertainment-storage',
  'console-tables', 'dining-tables', 'dining-chairs', 'dining-storage', 'stools', 'beds', 'case-goods',
  'desks', 'desk-chairs', 'shelves-storage', 'lighting', 'mirrors-2', 'rugs', 'decor', 'outdoor-3',
];
const DELAY_MS = 700;
const UA = 'RoomStudioCatalogBot/0.1 (+catalog sync for room visualiser)';

const args = process.argv.slice(2);
const limitIdx = args.indexOf('--limit');
const limit = limitIdx >= 0 ? Number(args[limitIdx + 1]) : Infinity;
const slugs = args.filter((a, i) => !a.startsWith('--') && i !== limitIdx + 1);
const categories = slugs.length ? slugs : DEFAULT_CATEGORIES;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function get(url: string): Promise<string> {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html' } });
    if (res.ok) return res.text();
    if (res.status === 429 || res.status >= 500) {
      await sleep(2000 * attempt);
      continue;
    }
    throw new Error(`${res.status} ${url}`);
  }
  throw new Error(`Gave up on ${url}`);
}

const money = (s?: string) => {
  const n = Number(String(s ?? '').replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

async function listCategory(slug: string): Promise<string[]> {
  const urls = new Set<string>();
  for (let page = 1; page < 50 && urls.size < limit; page++) {
    const html = await get(`${BASE}/en/${slug}${page > 1 ? `?pagenumber=${page}` : ''}`);
    const $ = cheerio.load(html);
    const before = urls.size;
    $('.product-item .product-title a, .item-box .product-title a, .product-item h2 a').each((_, a) => {
      const href = $(a).attr('href');
      if (href) urls.add(new URL(href, BASE).toString());
    });
    if (urls.size === before) break;
    await sleep(DELAY_MS);
  }
  return [...urls].slice(0, limit === Infinity ? undefined : limit);
}

function parseDims(text: string): Product['dims'] {
  const t = text.replace(/\s+/g, ' ');
  const grab = (label: string) => {
    const m =
      new RegExp(`${label}\\s*[:\\-]?\\s*(\\d+(?:\\.\\d+)?)\\s*(?:"|”|in|inch)`, 'i').exec(t) ||
      new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(?:"|”|in|inch)?\\s*${label}\\b`, 'i').exec(t);
    return m ? Number(m[1]) : undefined;
  };
  const dims = { w: grab('W(?:idth)?'), h: grab('H(?:eight)?'), d: grab('D(?:epth)?') };
  return dims.w || dims.h || dims.d ? dims : undefined;
}

async function scrapeProduct(url: string): Promise<Product | null> {
  const $ = cheerio.load(await get(url));
  const meta = (p: string) => $(`meta[property="${p}"], meta[name="${p}"]`).attr('content')?.trim();

  const name = $('.product-name h1').first().text().trim() || meta('og:title') || $('h1').first().text().trim();
  let image = meta('og:image') || $('.picture img, .gallery img').first().attr('src') || '';
  if (image) image = new URL(image, BASE).toString().replace(/\?updatedAt=\d+$/, '');
  const price =
    money(meta('product:price:amount')) ??
    money($('[itemprop="price"]').attr('content')) ??
    money($('.product-price span, .prices .actual-price').first().text());
  if (!name || !image || !price) return null;

  const wasPrice = money($('.old-product-price span, .prices .old-price').first().text());
  const crumbs = $('.breadcrumb [itemprop="name"], .breadcrumb li a, .breadcrumb li span')
    .map((_, el) => $(el).text().trim())
    .get()
    .filter((t, i, all) => t && t !== '/' && !/^home$/i.test(t) && all.indexOf(t) === i && t !== name);
  const sku = $('.sku .value, [itemprop="sku"]').first().text().trim() || undefined;
  const brand = $('.manufacturers .value a, .manufacturers a').first().text().trim() || undefined;
  const specText = $('.full-description, .product-specs-box, .short-description, .overview').text();
  const id = new URL(url).pathname.split('/').filter(Boolean).pop()!;

  return {
    id,
    name,
    url,
    image,
    price,
    ...(wasPrice && wasPrice > price ? { wasPrice } : {}),
    sku,
    brand,
    room: crumbs[0] || 'Other',
    category: crumbs[crumbs.length - 1] || 'Other',
    dims: parseDims(specText),
  };
}

async function main() {
  const seen = new Map<string, Product>();
  for (const slug of categories) {
    process.stdout.write(`\n${slug}: `);
    let links: string[] = [];
    try {
      links = await listCategory(slug);
    } catch (e) {
      console.warn(`skipped (${(e as Error).message})`);
      continue;
    }
    process.stdout.write(`${links.length} links `);
    for (const link of links) {
      if ([...seen.values()].some((p) => p.url === link)) continue;
      try {
        const p = await scrapeProduct(link);
        if (p && !seen.has(p.id)) {
          seen.set(p.id, p);
          process.stdout.write('.');
        } else process.stdout.write('x');
      } catch {
        process.stdout.write('!');
      }
      await sleep(DELAY_MS);
    }
  }
  const products = [...seen.values()];
  await writeFile(
    'data/catalog.json',
    JSON.stringify({ source: `${BASE}/en/`, generatedAt: new Date().toISOString(), products }, null, 2),
  );
  const noDims = products.filter((p) => !p.dims).length;
  console.log(`\n\nWrote ${products.length} products to data/catalog.json (${noDims} without dimensions).`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
