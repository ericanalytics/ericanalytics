import { NextResponse } from 'next/server';
import { isAdmin } from '../../../../lib/adminAuth';
import { getSupabaseAdmin } from '../../../../lib/supabaseAdmin';
import { logActivity, type ActivityKind } from '../../../../lib/activity';

export const dynamic = 'force-dynamic';

const KINDS: ActivityKind[] = ['reply', 'template', 'summary'];

// GET ?leadId=... -> history of that lead
export async function GET(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const leadId = new URL(req.url).searchParams.get('leadId');
  if (!leadId) return NextResponse.json({ error: 'Missing leadId' }, { status: 400 });

  const { data, error } = await getSupabaseAdmin()
    .from('lead_activity')
    .select('id, created_at, kind, detail')
    .eq('lead_id', leadId)
    .order('created_at', { ascending: false })
    .limit(50);

  // If the table does not exist yet, return an empty list so the dashboard does not break
  if (error) return NextResponse.json({ data: [] });
  return NextResponse.json({ data });
}

// POST { leadId, kind: 'reply' | 'template' | 'summary', detail }
// A 'reply' (via Gmail/Outlook) moves a New lead to Contacted automatically
export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = await req.json().catch(() => null);
  const leadId = String(body?.leadId || '');
  const kind = body?.kind as ActivityKind;
  if (!leadId || !KINDS.includes(kind)) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }

  await logActivity([leadId], kind, String(body?.detail || '').trim());

  let statusChanged = false;
  if (kind === 'reply') {
    const { data } = await getSupabaseAdmin()
      .from('contact_submissions')
      .update({ status: 'contacted' })
      .eq('id', leadId)
      .eq('status', 'new')
      .select('id');
    statusChanged = !!data?.length;
    if (statusChanged) await logActivity([leadId], 'status', 'Status: New → Contacted (after reply)');
  }
  return NextResponse.json({ ok: true, statusChanged });
}
