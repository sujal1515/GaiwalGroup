import type { APIRoute } from 'astro';
import { audit } from '../../../../server/auth';
import { db } from '../../../../server/db';
import { readFile } from '../../../../server/enquiries';

/** Downloads the CV of one application. Always a download, never opened in the panel's own page. */
export const GET: APIRoute = async ({ params, locals }) => {
  const id = /^[0-9a-f-]{36}$/.test(params.id ?? '') ? params.id! : null;
  const [f] = id ? await db()`select f.id, f.name, f.mime, e.ref from enquiries e join files f on f.id = e.file_id where e.id = ${id}` : [];
  if (!f) return new Response('Not found', { status: 404 });
  const data = await readFile(f.id);
  await audit(locals.user, 'Downloaded CV', `GG-${f.ref}`);
  // streamed: the host limits a whole response to 4.5 MB, but not a stream
  let at = 0;
  const body = new ReadableStream({ pull(c) { if (at >= data.length) return c.close(); c.enqueue(new Uint8Array(data.subarray(at, at += 65536))); } });
  return new Response(body, { headers: { 'content-type': f.mime, 'content-length': String(data.length), 'content-disposition': `attachment; filename="GG-${f.ref}.${f.name.split('.').pop()}"; filename*=UTF-8''${encodeURIComponent(f.name).replace(/['()*]/g, (c: string) => `%${c.charCodeAt(0).toString(16)}`)}` } });
};
