import { db } from './db';
import { formNames, statuses } from './enquiries';

/** The filters in the address bar, shared by the list and the CSV download. */
export const filters = (q: URLSearchParams) => ({
  form: Object.hasOwn(formNames, q.get('form') ?? '') ? q.get('form')! : '',
  status: Object.hasOwn(statuses, q.get('status') ?? '') ? q.get('status')! : '',
  topic: (q.get('topic') ?? '').slice(0, 60),
  text: (q.get('q') ?? '').trim().slice(0, 100),
});
export const findEnquiries = async (f: ReturnType<typeof filters>, limit: number, offset = 0) => {
  const sql = db();
  const like = `%${f.text.replace(/[\\%_]/g, '\\$&')}%`, ref = /^(gg-)?(\d{1,9})$/i.exec(f.text)?.[2];
  return sql`
    select e.*, u.name as assignee, count(*) over ()::int as total from enquiries e left join users u on u.id = e.assigned_to
    where ${f.status ? sql`e.status = ${f.status}` : sql`e.status <> 'spam'`}
      ${f.form ? sql`and e.form = ${f.form}` : sql``}
      ${f.topic ? sql`and e.topic = ${f.topic}` : sql``}
      ${f.text ? sql`and (e.name ilike ${like} or e.email ilike ${like} or e.phone ilike ${like} or e.message ilike ${like} ${ref ? sql`or e.ref = ${Number(ref)}` : sql``})` : sql``}
    order by e.created_at desc limit ${limit} offset ${offset}`;
};
