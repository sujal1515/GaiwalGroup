import type { APIRoute } from 'astro';
import { backendReady } from '../../../server/env';
import { startCv } from '../../../server/enquiries';
import { allow, clientIp, json, sameOrigin } from '../../../server/request';

export const POST: APIRoute = async (ctx) => {
  if (!sameOrigin(ctx.request)) return json({ error: 'Refused.' }, 403);
  if (!backendReady()) return json({ error: 'Uploads are not available just now.' }, 503);
  if (!(await allow('cv', clientIp(ctx), 10, 60))) return json({ error: 'Too many uploads. Please try again in an hour.' }, 429);
  const b = await ctx.request.json().catch(() => ({}));
  const r = await startCv(b?.name, b?.size);
  return json(r, 'error' in r ? 422 : 200);
};
