import { NextResponse } from 'next/server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { isAdmin } from '../../../../../lib/adminAuth';
import { getSupabaseAdmin } from '../../../../../lib/supabaseAdmin';
import { BLOG_TAG } from '../../../../../lib/blog';
import { BLOG_SETTING_KEYS, DEFAULT_BLOG_SETTINGS, mergeBlogSettings } from '../../../../../lib/blogSettings';

export const dynamic = 'force-dynamic';

const MAX_TEXT: Record<string, number> = {
  hero_eyebrow: 80,
  hero_heading: 160,
  hero_subheading: 400,
  empty_title: 120,
  empty_text: 300,
  meta_title: 200,
  meta_description: 500,
  og_image: 500,
  cta_title: 160,
  cta_text: 500,
  cta_label: 60,
  cta_link: 300,
  default_author: 80,
};

const SETUP_MSG = 'Blog settings table not found. Run supabase-blog-settings.sql in Supabase first.';

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { data, error } = await getSupabaseAdmin().from('blog_settings').select('*').eq('id', 1).maybeSingle();
  if (error) {
    console.error('blog settings GET error:', error);
    return NextResponse.json({ error: SETUP_MSG, setup: true }, { status: 500 });
  }
  return NextResponse.json({ data: mergeBlogSettings(data) });
}

export async function PUT(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Invalid body' }, { status: 400 });

  const update: Record<string, string | number | boolean> = {};

  for (const key of BLOG_SETTING_KEYS) {
    const def = DEFAULT_BLOG_SETTINGS[key];
    const v = (body as Record<string, unknown>)[key];
    if (v === undefined) continue;

    if (typeof def === 'boolean') {
      if (typeof v !== 'boolean') return NextResponse.json({ error: `${key} must be on or off` }, { status: 400 });
      update[key] = v;
    } else if (typeof def === 'number') {
      const n = Number(v);
      if (!Number.isFinite(n)) return NextResponse.json({ error: `${key} must be a number` }, { status: 400 });
      update[key] = Math.min(48, Math.max(3, Math.round(n)));
    } else {
      if (typeof v !== 'string') return NextResponse.json({ error: `${key} must be text` }, { status: 400 });
      const value = v.trim();
      if (value.length > (MAX_TEXT[key] || 500)) return NextResponse.json({ error: `${key} is too long` }, { status: 400 });
      update[key] = value;
    }
  }

  if (update.default_layout && !['grid', 'list'].includes(String(update.default_layout))) {
    return NextResponse.json({ error: 'Layout must be grid or list' }, { status: 400 });
  }
  if (update.default_sort && !['newest', 'oldest', 'title'].includes(String(update.default_sort))) {
    return NextResponse.json({ error: 'Invalid sort option' }, { status: 400 });
  }
  if (update.og_image && !/^(https?:\/\/|\/)/i.test(String(update.og_image))) {
    return NextResponse.json({ error: 'Image URL must start with https:// or /' }, { status: 400 });
  }
  if (update.cta_link && !/^(https?:\/\/|\/|#|mailto:|tel:)/i.test(String(update.cta_link))) {
    return NextResponse.json({ error: 'Button link must start with https://, / or #' }, { status: 400 });
  }
  if (Object.keys(update).length === 0) return NextResponse.json({ error: 'Nothing to update' }, { status: 400 });

  const { error } = await getSupabaseAdmin()
    .from('blog_settings')
    .upsert({ id: 1, ...update, updated_at: new Date().toISOString() });

  if (error) {
    console.error('blog settings PUT error:', error);
    return NextResponse.json({ error: /blog_settings/.test(error.message || '') ? SETUP_MSG : 'DB error' }, { status: 500 });
  }

  try {
    revalidateTag(BLOG_TAG);
    revalidatePath('/blog');
    revalidatePath('/blog/[slug]', 'page');
  } catch (e) {
    console.error('blog revalidate failed:', e);
  }
  return NextResponse.json({ ok: true });
}
