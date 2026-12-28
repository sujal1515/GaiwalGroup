import type { APIRoute } from 'astro';
import { audit, can } from '../../../server/auth';
import { purgeCache } from '../../../server/content';
import { sendMail } from '../../../server/mail';
import { json } from '../../../server/request';
import { saveSettings } from '../../../server/settings';

export const POST: APIRoute = async ({ request, locals: { user } }) => {
  if (!can(user, 'manage')) return json({ error: 'Your account cannot do this.' }, 403);
  const b = await request.json().catch(() => null) as { action?: string; value?: unknown } | null;
  if (!b) return json({ error: 'Something went wrong. Reload the page and try again.' }, 400);
  if (b.action === 'test') {
    const problem = await sendMail({ kind: 'test', to: [user.email], subject: 'Test email from your website', text: 'If you can read this, the website can send email.' });
    return problem ? json({ error: `Not sent. ${problem}` }, 422) : json({ ok: true, message: `Sent to ${user.email}.` });
  }
  const errors = await saveSettings(b.value);
  if (Object.keys(errors).length) return json({ error: 'Please check the highlighted fields.', errors }, 422);
  await purgeCache(); // the Google Analytics ID is on every page
  await audit(user, 'Changed settings');
  return json({ ok: true });
};
