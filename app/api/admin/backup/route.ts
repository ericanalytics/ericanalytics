import { NextResponse } from 'next/server';
import { isAdmin } from '../../../../lib/adminAuth';
import { getSupabaseAdmin } from '../../../../lib/supabaseAdmin';
import { createBackup, ensureDailyBackup, getBackupConfig } from '../../../../lib/backup';
import { importLeads } from '../../../../lib/leadImport';

export const dynamic = 'force-dynamic';

const unauthorized = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
const SETUP_MSG = 'Backup tables not found. Run supabase-backup-templates.sql in Supabase first.';

// GET            -> list of backups + settings (and today's auto backup if needed)
// GET ?id=<id>   -> download one backup as a JSON file
export async function GET(req: Request) {
  if (!(await isAdmin())) return unauthorized();
  const supabase = getSupabaseAdmin();
  const id = new URL(req.url).searchParams.get('id');

  if (id) {
    const { data, error } = await supabase.from('lead_backups').select('*').eq('id', id).maybeSingle();
    if (error || !data) return NextResponse.json({ error: 'Backup not found' }, { status: 404 });
    const stamp = new Date(data.created_at).toISOString().slice(0, 16).replace(/[:T]/g, '-');
    return new NextResponse(
      JSON.stringify({ exported_at: data.created_at, count: data.lead_count, leads: data.data }, null, 2),
      {
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': `attachment; filename="leads-backup-${stamp}.json"`,
        },
      }
    );
  }

  try {
    // Even if cron does not run, opening the dashboard refreshes an auto backup older than 24 hours
    await ensureDailyBackup().catch((e) => console.error('lazy backup failed:', e));

    const { data, error } = await supabase
      .from('lead_backups')
      .select('id, created_at, kind, lead_count')
      .order('created_at', { ascending: false });
    if (error) throw error;

    return NextResponse.json({ data: data || [], config: await getBackupConfig() });
  } catch (e) {
    console.error('backup list error:', e);
    return NextResponse.json({ error: SETUP_MSG }, { status: 500 });
  }
}

// POST {}                      -> manual backup now
// POST { action:'restore', id, mode } -> restore leads from a backup (nothing is deleted)
export async function POST(req: Request) {
  if (!(await isAdmin())) return unauthorized();
  const body = await req.json().catch(() => ({}));

  try {
    if (body?.action === 'restore') {
      const { data, error } = await getSupabaseAdmin()
        .from('lead_backups')
        .select('data')
        .eq('id', String(body.id))
        .maybeSingle();
      if (error || !data) return NextResponse.json({ error: 'Backup not found' }, { status: 404 });
      const result = await importLeads(
        data.data as Record<string, unknown>[],
        body.mode === 'overwrite' ? 'overwrite' : 'skip'
      );
      return NextResponse.json({ ok: true, result });
    }

    const row = await createBackup('manual');
    return NextResponse.json({ ok: true, backup: row });
  } catch (e) {
    console.error('backup POST error:', e);
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Backup failed' }, { status: 500 });
  }
}

// PATCH { auto_enabled?, keep_count? }
export async function PATCH(req: Request) {
  if (!(await isAdmin())) return unauthorized();
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: 'Invalid body' }, { status: 400 });

  const update: Record<string, unknown> = { id: 1, updated_at: new Date().toISOString() };
  if (typeof body.auto_enabled === 'boolean') update.auto_enabled = body.auto_enabled;
  if (body.keep_count !== undefined) {
    const n = Number(body.keep_count);
    if (!Number.isInteger(n) || n < 1 || n > 365) {
      return NextResponse.json({ error: 'Keep count must be 1 to 365' }, { status: 400 });
    }
    update.keep_count = n;
  }

  const { error } = await getSupabaseAdmin().from('backup_config').upsert(update);
  if (error) {
    console.error('backup config error:', error);
    return NextResponse.json({ error: SETUP_MSG }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}

// DELETE { id }
export async function DELETE(req: Request) {
  if (!(await isAdmin())) return unauthorized();
  const body = await req.json().catch(() => null);
  if (!body?.id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });

  const { error } = await getSupabaseAdmin().from('lead_backups').delete().eq('id', String(body.id));
  if (error) return NextResponse.json({ error: 'DB error' }, { status: 500 });
  return NextResponse.json({ ok: true });
}
