import type { APIRoute } from 'astro';
import { recordEnquiry, isBot } from '../../server/analytics';
import { loadContent } from '../../server/content';
import { backendReady } from '../../server/env';
import { checkTurnstile, putCvPart, readSubmission, startCv, submit } from '../../server/enquiries';
import { allow, clientIp, json, publicUrl, sameOrigin } from '../../server/request';
import { escapeHtml } from '../../lib/text';
import { PART } from '../../server/enquiries';

const FAILED = 'We could not send this just now. Please try again, or call or email us instead.';

export const POST: APIRoute = async (ctx) => {
  const { request } = ctx;
  const script = request.headers.get('content-type')?.startsWith('application/json') ?? false;
  // without JavaScript the browser posts the form itself and needs a page back
  const answer = (status: number, body: { error?: string; errors?: Record<string, string>; ok?: true }) => {
    if (script) return json(body, status);
    const text = body.ok ? 'Thank you. Your message has reached the Gaiwal Group team.' : (body.error ?? Object.values(body.errors ?? {})[0] ?? FAILED);
    return new Response(`<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><title>Gaiwal Group</title><body style="font:18px/1.6 system-ui;max-width:36em;margin:15vh auto;padding:0 20px"><p>${escapeHtml(text)}</p><p><a href="/contact">Back to the site</a></p>`, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
  };
  if (!sameOrigin(request)) return answer(403, { error: 'Please send this from our website.' });
  if (!backendReady()) return answer(503, { error: FAILED });

  let b: Record<string, unknown>;
  try {
    if (Number(request.headers.get('content-length') ?? 0) > (script ? 40_000 : 4_500_000)) return answer(413, { error: 'That is too long to send.' });
    b = script ? await request.json() : Object.fromEntries(await request.formData());
    if (!b || typeof b !== 'object' || Array.isArray(b)) throw new Error('not an object');
  } catch { return answer(400, { error: FAILED }); }

  if (b.website) return answer(200, { ok: true }); // the hidden field: only a bot fills it
  const ventures = (await loadContent())?.content.ventures.ventures ?? [];
  const { data, errors } = readSubmission(b, ventures);
  if (!data || Object.keys(errors).length) return answer(422, { errors });

  try {
    const ip = clientIp(ctx), ua = request.headers.get('user-agent') ?? '';
    if (!(await allow('enquiry', ip, 8, 60)) || !(await allow('enquiry-to', data.email, 5, 60))) return answer(429, { error: 'You have sent several messages already. Please try again in an hour, or call us.' });
    if (!(await checkTurnstile(b['cf-turnstile-response'], ip))) return answer(422, { error: 'We could not confirm you are not a robot. Please try again.' });
    let cv = b.cvId ? { id: b.cvId, token: b.cvToken } : null;
    if (b.cv instanceof File && data.form === 'careers') {
      const up = await startCv(b.cv.name, b.cv.size);
      if ('error' in up) return answer(422, { errors: { cv: up.error! } });
      const bytes = Buffer.from(await b.cv.arrayBuffer());
      for (let n = 0; n * PART < bytes.length; n++) await putCvPart(up.id, up.token, n, bytes.subarray(n * PART, (n + 1) * PART));
      cv = up;
    }
    data.country = request.headers.get('x-vercel-ip-country') ?? '';
    const r = await submit(data, cv, publicUrl(request), ventures);
    if ('errors' in r) return answer(422, { errors: r.errors as Record<string, string> });
    if (r.ref && !isBot(ua)) await recordEnquiry(data.page, { ip, ua, country: data.country || null }).catch((e) => console.error('analytics', e));
    return answer(200, { ok: true });
  } catch (e) {
    console.error('enquiry not saved', e);
    return answer(500, { error: FAILED });
  }
};
