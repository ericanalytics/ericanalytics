import { getSupabaseAdmin } from './supabaseAdmin';

export const STATUS_LIST = ['new', 'contacted', 'qualified', 'closed'];
export const MAX_IMPORT_ROWS = 5000;

type Clean = {
  id?: string;
  created_at?: string;
  first_name: string;
  last_name: string;
  email: string;
  subject: string | null;
  service: string;
  message: string;
  status: string;
  notes: string | null;
} & Partial<Record<(typeof EXTRA)[number], string | null>>;

// New optional columns (supabase-leads-v2.sql). Saved only when present in the file.
const EXTRA = [
  'phone', 'utm_id', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content',
  'gclid', 'fbclid', 'landing_page', 'referrer', 'follow_up_at', 'deleted_at',
] as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// CSV parser that handles quotes, commas and multi-line messages
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQ = false;

  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (inQ) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else inQ = false;
      } else cell += c;
    } else if (c === '"') inQ = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(cell);
      cell = '';
      if (row.some((x) => x !== '')) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x !== '')) rows.push(row);
  return rows;
}

const HEADER_MAP: Record<string, string> = {
  id: 'id',
  date: 'created_at',
  created_at: 'created_at',
  'first name': 'first_name',
  first_name: 'first_name',
  'last name': 'last_name',
  last_name: 'last_name',
  email: 'email',
  phone: 'phone',
  subject: 'subject',
  service: 'service',
  status: 'status',
  message: 'message',
  notes: 'notes',
  source: 'utm_source',
  utm_source: 'utm_source',
  medium: 'utm_medium',
  utm_medium: 'utm_medium',
  campaign: 'utm_campaign',
  utm_campaign: 'utm_campaign',
  'campaign id': 'utm_id',
  utm_id: 'utm_id',
  term: 'utm_term',
  utm_term: 'utm_term',
  content: 'utm_content',
  utm_content: 'utm_content',
  'landing page': 'landing_page',
  landing_page: 'landing_page',
  'follow-up': 'follow_up_at',
  follow_up_at: 'follow_up_at',
};

export function csvToObjects(text: string): Record<string, unknown>[] {
  const table = parseCsv(text);
  if (table.length < 2) return [];
  const keys = table[0].map((h) => HEADER_MAP[h.trim().toLowerCase()] || '');
  return table.slice(1).map((cells) => {
    const o: Record<string, unknown> = {};
    keys.forEach((k, i) => {
      if (!k) return;
      // The export prefixes values starting with =,+,-,@ with ', so strip it here
      o[k] = (cells[i] ?? '').replace(/^'(?=[=+\-@])/, '');
    });
    return o;
  });
}

const str = (v: unknown) => (v == null ? '' : String(v).trim());

export function cleanRow(raw: Record<string, unknown>): Clean | null {
  const first = str(raw.first_name).slice(0, 100);
  const email = str(raw.email).slice(0, 200);
  const service = str(raw.service).slice(0, 200);
  const message = str(raw.message).slice(0, 500);
  if (!first || !email || !service || !message) return null;
  if (!/^\S+@\S+\.\S+$/.test(email)) return null;

  const status = str(raw.status).toLowerCase();
  const out: Clean = {
    first_name: first,
    last_name: str(raw.last_name).slice(0, 100),
    email,
    subject: str(raw.subject).slice(0, 300) || null,
    service,
    message,
    status: STATUS_LIST.includes(status) ? status : 'new',
    notes: str(raw.notes).slice(0, 2000) || null,
  };

  for (const k of EXTRA) {
    const v = str(raw[k]).slice(0, 300);
    if (!v) continue;
    if (k === 'follow_up_at') {
      if (/^\d{4}-\d{2}-\d{2}/.test(v)) out[k] = v.slice(0, 10);
    } else if (k === 'deleted_at') {
      const d = new Date(v);
      if (!isNaN(d.getTime())) out[k] = d.toISOString();
    } else out[k] = v;
  }

  const id = str(raw.id);
  if (UUID.test(id)) out.id = id;

  const ts = str(raw.created_at);
  if (ts) {
    const d = new Date(ts);
    if (!isNaN(d.getTime())) out.created_at = d.toISOString();
  }
  return out;
}

export type ImportResult = {
  total: number;
  added: number;
  updated: number;
  skipped: number;
  invalid: number;
};

// mode 'skip' = leave existing leads alone, 'overwrite' = update them
export async function importLeads(
  rawRows: Record<string, unknown>[],
  mode: 'skip' | 'overwrite'
): Promise<ImportResult> {
  const supabase = getSupabaseAdmin();
  const result: ImportResult = { total: rawRows.length, added: 0, updated: 0, skipped: 0, invalid: 0 };

  const cleaned: Clean[] = [];
  for (const r of rawRows) {
    const c = cleanRow(r);
    if (c) cleaned.push(c);
    else result.invalid++;
  }

  const { data: existing, error } = await supabase
    .from('contact_submissions')
    .select('id, email, created_at');
  if (error) throw new Error('Could not read existing leads');

  const byId = new Set((existing || []).map((e) => e.id));
  const bySig = new Map<string, string>();
  (existing || []).forEach((e) =>
    bySig.set(`${String(e.email).toLowerCase()}|${new Date(e.created_at).getTime()}`, e.id)
  );

  const toInsert: Clean[] = [];
  const toUpdate: Clean[] = [];
  const seen = new Set<string>();

  for (const c of cleaned) {
    const sig = c.created_at ? `${c.email.toLowerCase()}|${new Date(c.created_at).getTime()}` : '';
    const dupKey = c.id || sig;
    if (dupKey) {
      if (seen.has(dupKey)) {
        result.skipped++;
        continue;
      }
      seen.add(dupKey);
    }

    let matchId: string | undefined;
    if (c.id && byId.has(c.id)) matchId = c.id;
    else if (sig && bySig.has(sig)) matchId = bySig.get(sig);

    if (matchId) {
      if (mode === 'overwrite') toUpdate.push({ ...c, id: matchId });
      else result.skipped++;
    } else toInsert.push(c);
  }

  for (let i = 0; i < toInsert.length; i += 200) {
    const chunk = toInsert.slice(i, i + 200);
    const { error: e } = await supabase.from('contact_submissions').insert(chunk);
    if (e) {
      console.error('import insert error:', e);
      throw new Error('Import failed while saving leads');
    }
    result.added += chunk.length;
  }

  for (const c of toUpdate) {
    const { id, ...rest } = c;
    const { error: e } = await supabase.from('contact_submissions').update(rest).eq('id', id!);
    if (e) {
      console.error('import update error:', e);
      throw new Error('Import failed while updating leads');
    }
    result.updated++;
  }

  return result;
}
