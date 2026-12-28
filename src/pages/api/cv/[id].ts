import type { APIRoute } from 'astro';
import { backendReady } from '../../../server/env';
import { PART, putCvPart } from '../../../server/enquiries';
import { json, sameOrigin } from '../../../server/request';

export const PUT: APIRoute = async ({ request, params, url }) => {
  if (!sameOrigin(request) || !backendReady()) return json({ error: 'Refused.' }, 403);
  if (Number(request.headers.get('content-length') ?? Infinity) > PART) return json({ error: 'Too large.' }, 413);
  const ok = await putCvPart(params.id!, request.headers.get('x-upload-token') ?? '', Number(url.searchParams.get('n')), Buffer.from(await request.arrayBuffer()));
  return ok ? json({ ok: true }) : json({ error: 'The upload was interrupted. Please choose the file again.' }, 422);
};
