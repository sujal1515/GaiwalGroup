import { clean, type Errors, type Field } from '../cms/schema';
import { db } from './db';
import { env } from './env';

const emails = (label: string, help?: string): Field => ({ type: 'list', label, help, noun: 'address', max: 10, item: { type: 'email', label: 'Email', required: true } });
const reply = (label: string): Field => ({ type: 'textarea', label, required: true, max: 1000 });
export const settingsField: Extract<Field, { type: 'object' }> = {
  type: 'object', label: 'Settings',
  fields: {
    fromName: { type: 'text', label: 'Sender name', required: true, max: 60, pattern: '^[^<>"\\r\\n]+$', patternHint: 'No quotes or angle brackets.' },
    fromEmail: { type: 'email', label: 'Sender address', help: 'Must be on a domain you have verified in Resend.' },
    notify: emails('Send every new enquiry to', 'These people get an email for each enquiry, proposal and application.'),
    notifyPartner: emails('Also send partnership proposals to'),
    notifyCareers: emails('Also send job applications to'),
    forwardToCompany: { type: 'bool', label: 'Also email the company the visitor chose, at the address on its page' },
    autoReply: { type: 'bool', label: 'Send visitors a confirmation email' },
    replyContact: reply('Confirmation for enquiries'),
    replyPartner: reply('Confirmation for proposals'),
    replyCareers: reply('Confirmation for applications'),
    digest: { type: 'bool', label: 'Email a summary every Monday to the addresses above' },
    ga4Id: { type: 'text', label: 'Google Analytics 4 measurement ID', max: 20, pattern: '^G-[A-Z0-9]{4,16}$', patternHint: 'It looks like G-ABC123XYZ.', help: 'Optional. Loads only for visitors who choose “Accept all”.' },
  },
};
export interface Settings {
  fromName: string; fromEmail: string; notify: string[]; notifyPartner: string[]; notifyCareers: string[];
  forwardToCompany: boolean; autoReply: boolean; replyContact: string; replyPartner: string; replyCareers: string; digest: boolean; ga4Id: string;
}
// The client asked for no promises about reply times, so none are made here.
const base = (): Settings => ({
  fromName: 'Gaiwal Group',
  fromEmail: env('RESEND_FROM') ?? '',
  notify: env('NOTIFY_EMAIL')?.split(',').map((s) => s.trim()).filter(Boolean) ?? [],
  notifyPartner: [], notifyCareers: [],
  forwardToCompany: false, autoReply: true, digest: false, ga4Id: '',
  replyContact: 'Thank you for writing to Gaiwal Group. Your enquiry has reached our team, and the right person will be in touch.',
  replyPartner: 'Thank you for telling us about your property. A director will review your proposal and get in touch.',
  replyCareers: 'Thank you for applying to Gaiwal Group. We have received your details and CV, and will be in touch if there is a fit.',
});

export const getSettings = async (): Promise<Settings> => {
  const [r] = await db()`select value from settings where key = 'settings'`;
  return { ...base(), ...r?.value };
};
export const saveSettings = async (value: unknown) => {
  const errors: Errors = {};
  const v = clean(settingsField, value, '', errors) as Settings;
  if (!Object.keys(errors).length) {
    await db()`insert into settings (key, value) values ('settings', ${db().json(v as never)}) on conflict (key) do update set value = excluded.value`;
  }
  return errors;
};
