import { NextResponse } from 'next/server';
import { isAdmin } from '../../../../lib/adminAuth';
import { getSupabaseAdmin } from '../../../../lib/supabaseAdmin';
import { isMissingColumn, logActivity } from '../../../../lib/activity';

export const dynamic = 'force-dynamic';

const STATUSES = ['new', 'contacted', 'qualified', 'closed'];
const TRASH_DAYS = 30;
const SETUP_MSG = 'Run supabase-leads-v2.sql in Supabase first (new columns are missing).';

const unauthorized = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

function client() {
  try {
    return getSupabaseAdmin();
  } catch {
    return null;
  }
}

export async function GET() {
  if (!(await isAdmin())) return unauthorized();
  const supabase = client();
  if (!supabase) return NextResponse.json({ error: 'Server config missing' }, { status: 500 });

  // Permanently remove leads that have been in trash for over 30 days (error ignored if the column is missing)
  const cutoff = new Date(Date.now() - TRASH_DAYS * 864e5).toISOString();
  await supabase.from('contact_submissions').delete().lt('deleted_at', cutoff);

  const { data, error } = await supabase
    .from('contact_submissions')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    console.error(error);
    return NextResponse.json({ error: 'DB error' }, { status: 500 });
  }
  return NextResponse.json({ data });
}

// PATCH { id | ids, status?, notes?, follow_up_at? (YYYY-MM-DD or null), restore? }
export async function PATCH(req: Request) {
  if (!(await isAdmin())) return unauthorized();
  const supabase = client();
  if (!supabase) return NextResponse.json({ error: 'Server config missing' }, { status: 500 });

  const body = await req.json().catch(() => null);
  const ids: string[] = Array.isArray(body?.ids) ? body.ids.map(String) : body?.id ? [String(body.id)] : [];
  if (ids.length === 0) return NextResponse.json({ error: 'Missing id' }, { status: 400 });

  const update: Record<string, unknown> = {};

  if (body.status !== undefined) {
    if (!STATUSES.includes(body.status)) {
      return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
    }
    update.status = body.status;
  }
  if (body.notes !== undefined) {
    update.notes = String(body.notes).slice(0, 2000);
  }
  if (body.follow_up_at !== undefined) {
    if (body.follow_up_at === null || body.follow_up_at === '') update.follow_up_at = null;
    else if (/^\d{4}-\d{2}-\d{2}$/.test(String(body.follow_up_at))) update.follow_up_at = body.follow_up_at;
    else return NextResponse.json({ error: 'Invalid date' }, { status: 400 });
  }
  if (body.restore === true) update.deleted_at = null;

  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: 'Nothing to update' }, { status: 400 });
  }

  const { error } = await supabase.from('contact_submissions').update(update).in('id', ids);
  if (error) {
    console.error(error);
    return NextResponse.json({ error: isMissingColumn(error) ? SETUP_MSG : 'DB error' }, { status: 500 });
  }

  // History
  if (update.status) await logActivity(ids, 'status', `Status changed to ${String(update.status)}`);
  if (body.follow_up_at !== undefined) {
    await logActivity(ids, 'followup', update.follow_up_at ? `Follow-up set for ${String(update.follow_up_at)}` : 'Follow-up cleared');
  }
  if (body.restore === true) await logActivity(ids, 'restore', 'Restored from trash');

  return NextResponse.json({ ok: true });
}

// DELETE { ids, permanent? }  -> by default moves to trash (can be restored for 30 days)
export async function DELETE(req: Request) {
  if (!(await isAdmin())) return unauthorized();
  const supabase = client();
  if (!supabase) return NextResponse.json({ error: 'Server config missing' }, { status: 500 });

  const body = await req.json().catch(() => null);
  const ids: string[] = Array.isArray(body?.ids) ? body.ids.map(String) : [];
  if (ids.length === 0) return NextResponse.json({ error: 'Missing ids' }, { status: 400 });

  if (body?.permanent === true) {
    const { error } = await supabase.from('contact_submissions').delete().in('id', ids);
    if (error) {
      console.error(error);
      return NextResponse.json({ error: 'DB error' }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }

  const { error } = await supabase
    .from('contact_submissions')
    .update({ deleted_at: new Date().toISOString() })
    .in('id', ids);
  if (error) {
    console.error(error);
    return NextResponse.json({ error: isMissingColumn(error) ? SETUP_MSG : 'DB error' }, { status: 500 });
  }
  await logActivity(ids, 'trash', 'Moved to trash');
  return NextResponse.json({ ok: true });
}
