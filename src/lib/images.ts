/**
 * Image helpers: same-origin proxying (so canvases stay untainted for export),
 * studio-background removal, and photo downscaling.
 */

/** Route remote catalog images through our API so canvas export works. Relative URLs pass through. */
export function proxied(url: string): string {
  if (!/^https?:\/\//i.test(url)) return url;
  return `/api/img?url=${encodeURIComponent(url)}`;
}

/** ImageKit thumbnail transform for catalog grids. */
export function thumb(url: string, size = 360): string {
  if (!url.includes('ik.imagekit.io')) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}tr=w-${size},h-${size},c-at_max`;
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load image: ${src}`));
    img.src = src;
  });
}

export type Prepared = { src: string; aspect: number };

const cache = new Map<string, Promise<Prepared>>();

/**
 * Load a product image and (optionally) strip the near-white studio background.
 * Uses an edge-seeded flood fill so white areas *inside* the product survive,
 * then crops to the opaque bounding box so the piece sits tightly in its frame.
 */
export function prepareProductImage(url: string, cutout: boolean, tolerance = 26): Promise<Prepared> {
  const key = `${url}|${cutout}|${tolerance}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const job = loadImage(proxied(url)).then((img) => {
    const max = 1000;
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0, w, h);

    if (!cutout) return { src: canvas.toDataURL('image/png'), aspect: w / h };

    const data = ctx.getImageData(0, 0, w, h);
    const px = data.data;
    const n = w * h;
    const bg = new Uint8Array(n);
    const queue = new Int32Array(n);
    let qh = 0;
    let qt = 0;
    const floor = 255 - tolerance;

    const isBg = (i: number) => {
      const o = i * 4;
      const r = px[o], g = px[o + 1], b = px[o + 2];
      const hi = Math.max(r, g, b), lo = Math.min(r, g, b);
      return lo >= floor && hi - lo < 20;
    };
    const seed = (i: number) => {
      if (!bg[i] && isBg(i)) {
        bg[i] = 1;
        queue[qt++] = i;
      }
    };
    for (let x = 0; x < w; x++) {
      seed(x);
      seed((h - 1) * w + x);
    }
    for (let y = 0; y < h; y++) {
      seed(y * w);
      seed(y * w + w - 1);
    }
    while (qh < qt) {
      const i = queue[qh++];
      const x = i % w;
      const y = (i - x) / w;
      if (x > 0) seed(i - 1);
      if (x < w - 1) seed(i + 1);
      if (y > 0) seed(i - w);
      if (y < h - 1) seed(i + w);
    }

    // Clear background; soften the 1px fringe next to it.
    let minX = w, minY = h, maxX = -1, maxY = -1;
    for (let i = 0; i < n; i++) {
      const o = i * 4;
      if (bg[i]) {
        px[o + 3] = 0;
        continue;
      }
      const x = i % w;
      const y = (i - x) / w;
      const edge =
        (x > 0 && bg[i - 1]) || (x < w - 1 && bg[i + 1]) || (y > 0 && bg[i - w]) || (y < h - 1 && bg[i + w]);
      if (edge) {
        const light = (px[o] + px[o + 1] + px[o + 2]) / 3;
        px[o + 3] = Math.round(255 * Math.min(1, Math.max(0.35, (255 - light) / 60)));
      }
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    ctx.putImageData(data, 0, 0);

    if (maxX < 0) return { src: canvas.toDataURL('image/png'), aspect: w / h };
    const cw = maxX - minX + 1;
    const ch = maxY - minY + 1;
    const out = document.createElement('canvas');
    out.width = cw;
    out.height = ch;
    out.getContext('2d')!.drawImage(canvas, minX, minY, cw, ch, 0, 0, cw, ch);
    return { src: out.toDataURL('image/png'), aspect: cw / ch };
  });

  cache.set(key, job);
  job.catch(() => cache.delete(key));
  return job;
}

/** Read an uploaded photo, downscale to `max` px on the long edge, return JPEG data URL + size. */
export async function readPhoto(file: File, max = 2000): Promise<{ src: string; w: number; h: number }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * scale);
    const h = Math.round(img.naturalHeight * scale);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    c.getContext('2d')!.drawImage(img, 0, 0, w, h);
    return { src: c.toDataURL('image/jpeg', 0.9), w, h };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Re-encode a data URL smaller (for sending to AI endpoints). */
export async function shrinkDataUrl(src: string, max = 1280, quality = 0.85): Promise<string> {
  const img = await loadImage(src);
  const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * scale);
  c.height = Math.round(img.naturalHeight * scale);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', quality);
}
