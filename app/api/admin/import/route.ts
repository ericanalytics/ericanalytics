import { NextResponse } from 'next/server';
import { isAdmin } from '../../../../lib/adminAuth';
import { MAX_IMPORT_ROWS, csvToObjects, importLeads } from '../../../../lib/leadImport';

export const dynamic = 'force-dynamic';

// Body: { format: 'json' | 'csv', content: string, mode?: 'skip' | 'overwrite', dryRun?: boolean }
export async function POST(req: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body.content !== 'string' || !body.content.trim()) {
    return NextResponse.json({ error: 'File is empty' }, { status: 400 });
  }
  if (body.content.length > 8_000_000) {
    return NextResponse.json({ error: 'File is too large (max 8 MB)' }, { status: 400 });
  }

  let rows: Record<string, unknown>[] = [];
  try {
    if (body.format === 'csv') {
      rows = csvToObjects(body.content);
    } else {
      const parsed = JSON.parse(body.content);
      const list = Array.isArray(parsed) ? parsed : parsed?.leads;
      if (!Array.isArray(list)) throw new Error('bad shape');
      rows = list.filter((x: unknown) => x && typeof x === 'object');
    }
  } catch {
    return NextResponse.json(
      { error: body.format === 'csv' ? 'Could not read this CSV file' : 'Could not read this JSON file' },
      { status: 400 }
    );
  }

  if (rows.length === 0) {
    return NextResponse.json({ error: 'No leads found in this file' }, { status: 400 });
  }
  if (rows.length > MAX_IMPORT_ROWS) {
    return NextResponse.json({ error: `Max ${MAX_IMPORT_ROWS} leads per import` }, { status: 400 });
  }

  try {
    const result = await importLeads(rows, body.mode === 'overwrite' ? 'overwrite' : 'skip');
    return NextResponse.json({ ok: true, result });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Import failed' }, { status: 500 });
  }
}
