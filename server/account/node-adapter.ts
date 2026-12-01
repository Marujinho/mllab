import type { IncomingMessage, ServerResponse } from 'node:http';
import { Refusal } from '../guard';

/** Corpos maiores que isto nem chegam ao handler (as rotas têm limites menores). */
export const NODE_BODY_LIMIT = 64 * 1024;

/** Um pedido do servidor Node (dev/preview do Vite) como Request da Web, com o corpo limitado. */
export async function toRequest(req: IncomingMessage, limit = NODE_BODY_LIMIT): Promise<Request> {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? '127.0.0.1'}`);
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (v === undefined) continue;
    for (const one of Array.isArray(v) ? v : [v]) headers.append(k, one);
  }
  const method = req.method ?? 'GET';
  if (method === 'GET' || method === 'HEAD') return new Request(url, { method, headers });
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer | string>) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
    size += buf.length;
    if (size > limit) throw new Refusal(413, 'corpo grande demais');
    chunks.push(buf);
  }
  return new Request(url, { method, headers, body: Buffer.concat(chunks) });
}

/** Escreve a Response no ServerResponse, preservando vários Set-Cookie. */
export async function sendResponse(res: ServerResponse, response: Response): Promise<void> {
  const out: Record<string, string | string[]> = {};
  response.headers.forEach((v, k) => {
    if (k !== 'set-cookie') out[k] = v;
  });
  const cookies = response.headers.getSetCookie();
  if (cookies.length > 0) out['set-cookie'] = cookies;
  res.writeHead(response.status, out);
  res.end(Buffer.from(await response.arrayBuffer()));
}
