import { GoogleGenAI } from '@google/genai';
import { getProducts, parseDataUrl } from './catalog.js';
import { allow, type Req, type Res } from './http.js';

/**
 * Photoreal render: give an image model (1) the untouched room photo, (2) the homeowner's rough
 * layout (catalog cut-outs pasted on the photo) and (3) the clean product shots, and ask it to
 * redraw the room with those exact pieces in those positions with correct perspective, light and shadow.
 */
export async function render(req: Req, res: Res) {
  if (!allow(req, res, 'POST')) return;
  if (!process.env.GEMINI_API_KEY) {
    return res.status(501).json({ error: 'GEMINI_API_KEY is not set on the server.' });
  }
  try {
    const { room, layout, productIds, notes } = req.body as {
      room: string;
      layout: string;
      productIds: string[];
      notes?: string;
    };
    const roomImg = parseDataUrl(room);
    const layoutImg = parseDataUrl(layout);
    const products = (await getProducts([...new Set(productIds)])).slice(0, 6);

    const productParts = await Promise.all(
      products.map(async (p) => {
        const r = await fetch(p.image, { signal: AbortSignal.timeout(15_000) }).catch(() => null);
        if (!r?.ok) return null;
        const buf = Buffer.from(await r.arrayBuffer());
        return {
          label: `${p.name}${p.brand ? ` by ${p.brand}` : ''}`,
          part: { inlineData: { mimeType: r.headers.get('content-type') || 'image/jpeg', data: buf.toString('base64') } },
        };
      }),
    );
    const found = productParts.filter((x): x is NonNullable<typeof x> => Boolean(x));

    const prompt = [
      'You are a photorealistic interior visualisation renderer.',
      'IMAGE 1 is the homeowner’s real room. Preserve it exactly: same camera angle, walls, windows, flooring, ceiling, trim and existing fixtures.',
      'IMAGE 2 is a rough layout: furniture cut-outs pasted onto the same photo to show what goes where and roughly how big.',
      `The remaining images are the exact catalog products, in order: ${found.map((f, i) => `(${i + 3}) ${f.label}`).join('; ')}.`,
      'Produce one photograph of the room from IMAGE 1 with each product placed where IMAGE 2 shows it.',
      'Match each product’s real design, material, colour and proportions from its catalog photo. Fix perspective so pieces sit on the floor plane, add contact shadows and reflections consistent with the room’s light. Do not add any other furniture or decor.',
      notes ? `Homeowner notes: ${notes}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const result = await ai.models.generateContent({
      model: process.env.GEMINI_IMAGE_MODEL || 'gemini-2.5-flash-image',
      contents: [
        {
          role: 'user',
          parts: [
            { text: prompt },
            { inlineData: { mimeType: roomImg.mediaType, data: roomImg.data } },
            { inlineData: { mimeType: layoutImg.mediaType, data: layoutImg.data } },
            ...found.map((f) => f.part),
          ],
        },
      ],
    });

    const parts = result.candidates?.[0]?.content?.parts ?? [];
    const imagePart = parts.find((p) => p.inlineData?.data);
    if (!imagePart?.inlineData?.data) {
      const said = parts.map((p) => p.text).filter(Boolean).join(' ');
      return res.status(502).json({ error: `The image model returned no image. ${said}`.trim() });
    }
    res.json({ image: `data:${imagePart.inlineData.mimeType || 'image/png'};base64,${imagePart.inlineData.data}` });
  } catch (err) {
    console.error('[render]', err);
    res.status(500).json({ error: err instanceof Error ? err.message : 'Render failed' });
  }
}
