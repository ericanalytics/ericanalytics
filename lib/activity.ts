import { getSupabaseAdmin } from './supabaseAdmin';

export type ActivityKind = 'status' | 'reply' | 'template' | 'followup' | 'note' | 'trash' | 'restore' | 'summary';

// Logging history must never fail the main action (works even if the table is missing)
export async function logActivity(leadIds: string[], kind: ActivityKind, detail: string) {
  if (leadIds.length === 0) return;
  try {
    await getSupabaseAdmin()
      .from('lead_activity')
      .insert(leadIds.map((lead_id) => ({ lead_id, kind, detail: detail.slice(0, 500) })));
  } catch (e) {
    console.error('activity log failed:', e);
  }
}

export const isMissingColumn = (err: { code?: string; message?: string } | null) =>
  !!err && (err.code === '42703' || err.code === 'PGRST204' || /column .* does not exist|could not find .* column/i.test(err.message || ''));
