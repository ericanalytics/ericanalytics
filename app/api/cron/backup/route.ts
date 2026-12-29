import { NextResponse } from 'next/server';
import { ensureDailyBackup } from '../../../../lib/backup';

export const dynamic = 'force-dynamic';

// Vercel Cron (or cron-job.org) calls this URL every day.
// Header: Authorization: Bearer <CRON_SECRET>
export async function GET(req: Request) {
  const secret = (process.env.CRON_SECRET || '').trim();
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  try {
    const result = await ensureDailyBackup();
    return NextResponse.json({ ok: true, ...result });
  } catch (e) {
    console.error('cron backup failed:', e);
    return NextResponse.json({ error: 'Backup failed' }, { status: 500 });
  }
}
