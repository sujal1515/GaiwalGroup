import type { APIRoute } from 'astro';
import { backendReady } from '../../server/env';
import { recordDelivery } from '../../server/mail';

/** Delivery reports from Resend: Webhooks > Add > https://<site>/api/resend */
export const POST: APIRoute = async ({ request }) => {
  if (!backendReady()) return new Response(null, { status: 503 });
  return new Response(null, { status: await recordDelivery(await request.text(), request.headers) });
};
