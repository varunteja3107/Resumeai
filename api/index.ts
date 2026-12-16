import type { IncomingMessage, ServerResponse } from 'http';
import app from '../server.ts';

export default function handler(
  req: IncomingMessage & { query?: Record<string, string | string[] | undefined> },
  res: ServerResponse
) {
  const parsed = new URL(req.url || '/', 'http://localhost');
  const queryVpath = req.query?.__vpath;
  const vpathFromUrl = parsed.searchParams.get('__vpath');
  const rawVpath =
    vpathFromUrl !== null
      ? vpathFromUrl
      : Array.isArray(queryVpath)
        ? queryVpath[0]
        : typeof queryVpath === 'string'
          ? queryVpath
          : null;

  if (rawVpath !== null) {
    parsed.searchParams.delete('__vpath');
    const cleanSubpath = rawVpath.replace(/^\/+/, '');
    const remainingSearch = parsed.searchParams.toString();
    const qs = remainingSearch ? `?${remainingSearch}` : '';

    if (cleanSubpath === 'assetlinks' || cleanSubpath === '.well-known/assetlinks.json') {
      req.url = `/.well-known/assetlinks.json${qs}`;
    } else if (cleanSubpath) {
      req.url = `/api/${cleanSubpath}${qs}`;
    } else {
      req.url = `/api${qs}`;
    }
  } else if (parsed.pathname === '/api/index' || parsed.pathname === '/api/index/') {
    const remainingSearch = parsed.searchParams.toString();
    req.url = `/api${remainingSearch ? `?${remainingSearch}` : ''}`;
  }

  return app(req as unknown as Parameters<typeof app>[0], res as unknown as Parameters<typeof app>[1]);
}
