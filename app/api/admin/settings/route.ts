import { NextResponse } from 'next/server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { isAdmin } from '../../../../lib/adminAuth';
import { getSupabaseAdmin } from '../../../../lib/supabaseAdmin';
import {
  SETTING_KEYS,
  mergeSettings,
  type SiteSettings,
} from '../../../../lib/siteSettings';

export const dynamic = 'force-dynamic';

const MAX: Record<keyof SiteSettings, number> = {
  meta_title: 200,
  meta_description: 500,
  og_title: 200,
  og_description: 500,
  og_image: 500,
  gtm_id: 20,
  head_code: 20000,
  body_start_code: 20000,
  body_end_code: 20000,
};

export async function GET() {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { data, error } = await getSupabaseAdmin()
    .from('site_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle();

  if (error) {
    console.error('settings GET error:', error);
    return NextResponse.json(
      { error: 'Settings table not found. Run the SQL setup in Supabase first.' },
      { status: 500 }
    );
  }
  return NextResponse.json({ data: mergeSettings(data) });
}

export async function PUT(req: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 });
  }

  const update: Record<string, string> = {};

  for (const key of SETTING_KEYS) {
    if (body[key] === undefined) continue;
    if (typeof body[key] !== 'string') {
      return NextResponse.json({ error: `${key} must be text` }, { status: 400 });
    }
    const isCode = key.endsWith('_code');
    const value = isCode ? body[key] : body[key].trim();

    if (value.length > MAX[key]) {
      return NextResponse.json({ error: `${key} is too long` }, { status: 400 });
    }
    update[key] = value;
  }

  if (update.gtm_id && !/^GTM-[A-Z0-9]{4,12}$/i.test(update.gtm_id)) {
    return NextResponse.json(
      { error: 'GTM ID looks like GTM-XXXXXXX' },
      { status: 400 }
    );
  }
  if (update.og_image && !/^(https?:\/\/|\/)/i.test(update.og_image)) {
    return NextResponse.json(
      { error: 'Image URL must start with https:// or /' },
      { status: 400 }
    );
  }
  if (update.gtm_id) update.gtm_id = update.gtm_id.toUpperCase();

  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: 'Nothing to update' }, { status: 400 });
  }

  const { error } = await getSupabaseAdmin()
    .from('site_settings')
    .upsert({ id: 1, ...update, updated_at: new Date().toISOString() });

  if (error) {
    console.error('settings PUT error:', error);
    return NextResponse.json({ error: 'DB error' }, { status: 500 });
  }

  revalidateTag('site-settings');
  revalidatePath('/', 'layout');

  return NextResponse.json({ ok: true });
}
