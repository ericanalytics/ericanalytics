import { getSupabaseAdmin } from './supabaseAdmin';

export const DAY_MS = 864e5;

export type BackupConfig = { auto_enabled: boolean; keep_count: number };

export async function getBackupConfig(): Promise<BackupConfig> {
  const { data } = await getSupabaseAdmin()
    .from('backup_config')
    .select('auto_enabled, keep_count')
    .eq('id', 1)
    .maybeSingle();
  return {
    auto_enabled: data?.auto_enabled ?? true,
    keep_count: data?.keep_count ?? 30,
  };
}

// Takes a snapshot of the leads, saves it in lead_backups, and removes older backups
export async function createBackup(kind: 'auto' | 'manual') {
  const supabase = getSupabaseAdmin();

  const { data: leads, error } = await supabase
    .from('contact_submissions')
    .select('*')
    .order('created_at', { ascending: false });
  if (error || !leads) throw new Error('Could not read leads');

  const { data: row, error: insErr } = await supabase
    .from('lead_backups')
    .insert({ kind, lead_count: leads.length, data: leads })
    .select('id, created_at, kind, lead_count')
    .single();
  if (insErr) throw new Error('Could not save backup (run the SQL setup?)');

  const { keep_count } = await getBackupConfig();
  const { data: old } = await supabase
    .from('lead_backups')
    .select('id')
    .order('created_at', { ascending: false })
    .range(keep_count, keep_count + 500);
  if (old && old.length) {
    await supabase.from('lead_backups').delete().in('id', old.map((o) => o.id));
  }
  return row;
}

// Creates a new backup if the last auto backup is older than 24 hours
export async function ensureDailyBackup() {
  const cfg = await getBackupConfig();
  if (!cfg.auto_enabled) return { ran: false, reason: 'disabled' as const };

  const { data: last } = await getSupabaseAdmin()
    .from('lead_backups')
    .select('created_at')
    .eq('kind', 'auto')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (last && Date.now() - new Date(last.created_at).getTime() < DAY_MS - 5 * 60 * 1000) {
    return { ran: false, reason: 'recent' as const };
  }
  await createBackup('auto');
  return { ran: true, reason: 'created' as const };
}
