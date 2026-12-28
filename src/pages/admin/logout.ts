import type { APIRoute } from 'astro';
import { endSession } from '../../server/auth';
export const POST: APIRoute = async ({ cookies, redirect }) => { await endSession(cookies); return redirect('/admin/login', 303); };
export const GET: APIRoute = ({ redirect }) => redirect('/admin');
