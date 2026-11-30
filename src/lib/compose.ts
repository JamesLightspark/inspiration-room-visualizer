import type { Product, Room } from '../types';
import { loadImage, prepareProductImage } from './images';

/**
 * Flatten a room photo plus its placed pieces into one image.
 * Used for "Download" and as the layout guide sent to the photoreal renderer.
 */
export async function composeRoom(
  room: Room,
  products: Map<string, Product>,
  opts: { max?: number; type?: 'image/png' | 'image/jpeg' } = {},
): Promise<string> {
  const max = opts.max ?? 2400;
  const scale = Math.min(1, max / Math.max(room.natW, room.natH));
  const W = Math.round(room.natW * scale);
  const H = Math.round(room.natH * scale);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(await loadImage(room.src), 0, 0, W, H);

  const items = [...room.items].sort((a, b) => a.z - b.z);
  for (const it of items) {
    const p = products.get(it.productId);
    if (!p) continue;
    let prepared, img;
    try {
      prepared = await prepareProductImage(p.image, it.cutout);
      img = await loadImage(prepared.src);
    } catch {
      console.warn(`Skipping ${p.name}: image unavailable`);
      continue;
    }
    const w = it.w * W;
    const h = w / prepared.aspect;
    ctx.save();
    ctx.translate(it.x * W, it.y * H);
    ctx.rotate((it.rot * Math.PI) / 180);
    ctx.scale(it.flip ? -1 : 1, it.squash);
    if (it.shadow) {
      ctx.shadowColor = 'rgba(0,0,0,0.35)';
      ctx.shadowBlur = Math.max(6, w * 0.04);
      ctx.shadowOffsetY = Math.max(3, h * 0.03);
    }
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
    ctx.restore();
  }
  return canvas.toDataURL(opts.type ?? 'image/png', 0.92);
}

export function download(dataUrl: string, filename: string) {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
