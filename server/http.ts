/**
 * Minimal request/response shape shared by Express (local dev, `npm start`)
 * and Vercel serverless functions (`/api/*`), so each handler is written once.
 */
export type Req = {
  method?: string;
  body?: any;
  query: Record<string, string | string[] | undefined>;
};

export type Res = {
  status(code: number): Res;
  json(body: unknown): void;
  send(body: unknown): void;
  setHeader(name: string, value: string): unknown;
  end(): void;
};

export type Handler = (req: Req, res: Res) => unknown | Promise<unknown>;

/** Reject anything but the expected method. Returns false when the request was rejected. */
export function allow(req: Req, res: Res, method: 'GET' | 'POST'): boolean {
  if (req.method && req.method !== method) {
    res.setHeader('Allow', method);
    res.status(405).json({ error: `Use ${method}` });
    return false;
  }
  return true;
}
