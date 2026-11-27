import { NextResponse } from 'next/server';
import { isAdmin } from '../../../../lib/adminAuth';
import { getSupabaseAdmin } from '../../../../lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

const unauthorized = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
const SETUP_MSG = 'Templates table not found. Run supabase-backup-templates.sql in Supabase first.';

function readFields(body: Record<string, unknown> | null) {
  const title = String(body?.title ?? '').trim().slice(0, 100);
  const subject = String(body?.subject ?? '').trim().slice(0, 200);
  const text = String(body?.body ?? '').slice(0, 5000);
  return { title, subject, body: text };
}

export async function GET() {
  if (!(await isAdmin())) return unauthorized();
  const { data, error } = await getSupabaseAdmin()
    .from('email_templates')
    .select('id, title, subject, body')
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });
  if (error) {
    console.error('templates GET error:', error);
    return NextResponse.json({ error: SETUP_MSG }, { status: 500 });
  }
  return NextResponse.json({ data });
}

export async function POST(req: Request) {
  if (!(await isAdmin())) return unauthorized();
  const f = readFields(await req.json().catch(() => null));
  if (!f.title || !f.body.trim()) {
    return NextResponse.json({ error: 'Title and message are required' }, { status: 400 });
  }
  const { data, error } = await getSupabaseAdmin()
    .from('email_templates')
    .insert(f)
    .select('id, title, subject, body')
    .single();
  if (error) return NextResponse.json({ error: SETUP_MSG }, { status: 500 });
  return NextResponse.json({ data });
}

export async function PUT(req: Request) {
  if (!(await isAdmin())) return unauthorized();
  const raw = await req.json().catch(() => null);
  const f = readFields(raw);
  if (!raw?.id || !f.title || !f.body.trim()) {
    return NextResponse.json({ error: 'Title and message are required' }, { status: 400 });
  }
  const { error } = await getSupabaseAdmin().from('email_templates').update(f).eq('id', String(raw.id));
  if (error) return NextResponse.json({ error: 'DB error' }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  if (!(await isAdmin())) return unauthorized();
  const raw = await req.json().catch(() => null);
  if (!raw?.id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });
  const { error } = await getSupabaseAdmin().from('email_templates').delete().eq('id', String(raw.id));
  if (error) return NextResponse.json({ error: 'DB error' }, { status: 500 });
  return NextResponse.json({ ok: true });
}
