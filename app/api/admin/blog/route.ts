import { NextResponse } from 'next/server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { isAdmin } from '../../../../lib/adminAuth';
import { getSupabaseAdmin } from '../../../../lib/supabaseAdmin';
import {
  BLOG_TAG,
  LIST_COLUMNS,
  RESERVED_SLUGS,
  makeExcerpt,
  readingMinutes,
  sanitizeContent,
  slugify,
} from '../../../../lib/blog';

export const dynamic = 'force-dynamic';

const TRASH_DAYS = 30;
const SETUP_MSG = 'Blog tables not found. Run supabase-blog.sql in Supabase first.';

const unauthorized = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

function client() {
  try {
    return getSupabaseAdmin();
  } catch {
    return null;
  }
}

function isSetupError(err: { code?: string; message?: string } | null) {
  if (!err) return false;
  if (err.code === '42P01' || err.code === 'PGRST205') return true;
  return /blog_posts/.test(err.message || '') && /(not find|does not exist)/i.test(err.message || '');
}

function fail(err: { code?: string; message?: string }, fallback = 'DB error') {
  console.error('blog api error:', err);
  if (isSetupError(err)) return NextResponse.json({ error: SETUP_MSG, setup: true }, { status: 500 });
  if (err?.code === '23505') return NextResponse.json({ error: 'That URL slug is already used by another post.' }, { status: 409 });
  return NextResponse.json({ error: fallback }, { status: 500 });
}

// Public pages are cached, so refresh them whenever a post changes
function refresh() {
  try {
    revalidateTag(BLOG_TAG);
    revalidatePath('/blog');
    revalidatePath('/blog/[slug]', 'page');
    revalidatePath('/blog-sitemap.xml');
    revalidatePath('/blog/feed.xml');
  } catch (e) {
    console.error('blog revalidate failed:', e);
  }
}

// ---------- input cleaning ----------

const str = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);
const url = (v: unknown) => {
  const s = str(v, 1000);
  return /^https?:\/\//i.test(s) ? s : '';
};
// full URL, or a path on this site such as /#contact
const link = (v: unknown) => {
  const s = str(v, 300);
  return /^(https?:\/\/|\/(?!\/)|#)/i.test(s) ? s : '';
};
const date = (v: unknown) => {
  if (!v) return null;
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

function cleanTags(v: unknown) {
  const raw = Array.isArray(v) ? v : String(v ?? '').split(',');
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of raw) {
    const tag = str(t, 40);
    const key = tag.toLowerCase();
    if (!tag || seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
    if (out.length >= 15) break;
  }
  return out;
}

function cleanFaqs(v: unknown) {
  if (!Array.isArray(v)) return [];
  return v
    .map((item) => ({ question: str(item?.question, 250), answer: str(item?.answer, 2000) }))
    .filter((item) => item.question && item.answer)
    .slice(0, 30);
}

function readFields(body: Record<string, unknown> | null) {
  const content = sanitizeContent(String(body?.content ?? '').slice(0, 600_000));
  const typedExcerpt = str(body?.excerpt, 400);
  return {
    title: str(body?.title, 200),
    // left empty = generated from the post content on every save
    excerpt: typedExcerpt || makeExcerpt(content),
    excerpt_auto: !typedExcerpt,
    content,
    featured_image: url(body?.featured_image),
    featured_image_alt: str(body?.featured_image_alt, 200),
    category: str(body?.category, 60) || 'General',
    tags: cleanTags(body?.tags),
    author_name: str(body?.author_name, 80) || 'Eric Case',
    meta_title: str(body?.meta_title, 120),
    meta_description: str(body?.meta_description, 320),
    og_image: url(body?.og_image),
    canonical_url: url(body?.canonical_url),
    noindex: body?.noindex === true,
    cta_title: str(body?.cta_title, 160),
    cta_text: str(body?.cta_text, 500),
    cta_label: str(body?.cta_label, 60),
    cta_link: link(body?.cta_link),
    faqs: cleanFaqs(body?.faqs),
    faq_heading: str(body?.faq_heading, 160),
    reading_minutes: readingMinutes(content),
  };
}

async function uniqueSlug(supabase: ReturnType<typeof getSupabaseAdmin>, wanted: string, title: string, excludeId?: string) {
  let base = slugify(wanted) || slugify(title) || `post-${Date.now().toString(36)}`;
  if (RESERVED_SLUGS.includes(base)) base = `${base}-post`;

  let candidate = base;
  for (let n = 2; n < 60; n++) {
    let q = supabase.from('blog_posts').select('id').eq('slug', candidate).limit(1);
    if (excludeId) q = q.neq('id', excludeId);
    const { data, error } = await q;
    if (error) throw error;
    if (!data || data.length === 0) return candidate;
    candidate = `${base}-${n}`;
  }
  return `${base}-${Date.now().toString(36)}`;
}

function statusOf(v: unknown) {
  return v === 'published' ? 'published' : 'draft';
}

// A published post needs a publish date: use the given one, else keep the old one, else now
function publishDate(status: string, given: unknown, existing?: string | null) {
  const d = date(given);
  if (status === 'published') return d || existing || new Date().toISOString();
  return d || existing || null;
}

// ---------- GET ----------
// GET            -> list of all posts (no content)
// GET ?id=...    -> one full post
// GET ?export=1  -> JSON download of every post with content
export async function GET(req: Request) {
  if (!(await isAdmin())) return unauthorized();
  const supabase = client();
  if (!supabase) return NextResponse.json({ error: 'Server config missing' }, { status: 500 });

  const params = new URL(req.url).searchParams;

  if (params.get('id')) {
    const { data, error } = await supabase.from('blog_posts').select('*').eq('id', params.get('id')!).maybeSingle();
    if (error) return fail(error);
    if (!data) return NextResponse.json({ error: 'Post not found' }, { status: 404 });
    return NextResponse.json({ data });
  }

  if (params.get('export')) {
    const { data, error } = await supabase.from('blog_posts').select('*').order('created_at', { ascending: true });
    if (error) return fail(error);
    return new NextResponse(JSON.stringify({ exported_at: new Date().toISOString(), posts: data }, null, 2), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="blog-posts-${new Date().toISOString().slice(0, 10)}.json"`,
        'Cache-Control': 'no-store',
      },
    });
  }

  // Permanently remove posts that have been in trash for over 30 days
  const cutoff = new Date(Date.now() - TRASH_DAYS * 864e5).toISOString();
  await supabase.from('blog_posts').delete().lt('deleted_at', cutoff);

  const { data, error } = await supabase
    .from('blog_posts')
    .select(LIST_COLUMNS)
    .order('updated_at', { ascending: false });
  if (error) return fail(error);
  return NextResponse.json({ data });
}

// ---------- POST (create) ----------
export async function POST(req: Request) {
  if (!(await isAdmin())) return unauthorized();
  const supabase = client();
  if (!supabase) return NextResponse.json({ error: 'Server config missing' }, { status: 500 });

  const body = await req.json().catch(() => null);
  const f = readFields(body);
  if (!f.title) return NextResponse.json({ error: 'Title is required' }, { status: 400 });

  const status = statusOf(body?.status);

  try {
    const slug = await uniqueSlug(supabase, String(body?.slug ?? ''), f.title);
    const { data, error } = await supabase
      .from('blog_posts')
      .insert({ ...f, slug, status, published_at: publishDate(status, body?.published_at) })
      .select('*')
      .single();
    if (error) return fail(error);
    refresh();
    return NextResponse.json({ data });
  } catch (err) {
    return fail(err as { code?: string; message?: string });
  }
}

// ---------- PUT (update) ----------
export async function PUT(req: Request) {
  if (!(await isAdmin())) return unauthorized();
  const supabase = client();
  if (!supabase) return NextResponse.json({ error: 'Server config missing' }, { status: 500 });

  const body = await req.json().catch(() => null);
  const id = body?.id ? String(body.id) : '';
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });

  const f = readFields(body);
  if (!f.title) return NextResponse.json({ error: 'Title is required' }, { status: 400 });

  const status = statusOf(body?.status);

  try {
    const { data: existing, error: findErr } = await supabase
      .from('blog_posts')
      .select('published_at')
      .eq('id', id)
      .maybeSingle();
    if (findErr) return fail(findErr);
    if (!existing) return NextResponse.json({ error: 'Post not found' }, { status: 404 });

    const slug = await uniqueSlug(supabase, String(body?.slug ?? ''), f.title, id);
    const { data, error } = await supabase
      .from('blog_posts')
      .update({
        ...f,
        slug,
        status,
        published_at: publishDate(status, body?.published_at, existing.published_at),
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select('*')
      .single();
    if (error) return fail(error);
    refresh();
    return NextResponse.json({ data });
  } catch (err) {
    return fail(err as { code?: string; message?: string });
  }
}

// ---------- PATCH ----------
// { ids, action: 'trash' | 'restore' }
// { ids, action: 'update', changes: { status?, category?, author_name?, noindex?, add_tags? } }  (bulk edit)
export async function PATCH(req: Request) {
  if (!(await isAdmin())) return unauthorized();
  const supabase = client();
  if (!supabase) return NextResponse.json({ error: 'Server config missing' }, { status: 500 });

  const body = await req.json().catch(() => null);
  const ids: string[] = (Array.isArray(body?.ids) ? body.ids.map(String) : body?.id ? [String(body.id)] : []).slice(0, 200);
  if (ids.length === 0) return NextResponse.json({ error: 'Missing id' }, { status: 400 });

  const action = body?.action;
  if (action === 'trash' || action === 'restore') {
    const { error } = await supabase
      .from('blog_posts')
      .update({ deleted_at: action === 'trash' ? new Date().toISOString() : null })
      .in('id', ids);
    if (error) return fail(error);
    refresh();
    return NextResponse.json({ ok: true });
  }

  if (action === 'update') {
    const c = (body?.changes || {}) as Record<string, unknown>;
    const now = new Date().toISOString();
    const upd: Record<string, unknown> = {};

    const category = str(c.category, 60);
    if (category) upd.category = category;
    const author = str(c.author_name, 80);
    if (author) upd.author_name = author;
    if (typeof c.noindex === 'boolean') upd.noindex = c.noindex;
    if (c.status === 'draft' || c.status === 'published') upd.status = c.status;
    const addTags = cleanTags(c.add_tags);

    if (Object.keys(upd).length === 0 && addTags.length === 0) {
      return NextResponse.json({ error: 'Choose at least one change' }, { status: 400 });
    }

    try {
      // posts being published without a date go live now
      if (upd.status === 'published') {
        const { error } = await supabase.from('blog_posts').update({ published_at: now }).in('id', ids).is('published_at', null);
        if (error) return fail(error);
      }
      if (Object.keys(upd).length > 0) {
        const { error } = await supabase.from('blog_posts').update({ ...upd, updated_at: now }).in('id', ids);
        if (error) return fail(error);
      }
      if (addTags.length > 0) {
        const { data, error } = await supabase.from('blog_posts').select('id,tags').in('id', ids);
        if (error) return fail(error);
        for (const row of data || []) {
          const merged = cleanTags([...(row.tags || []), ...addTags]);
          const { error: e2 } = await supabase.from('blog_posts').update({ tags: merged, updated_at: now }).eq('id', row.id);
          if (e2) return fail(e2);
        }
      }
    } catch (err) {
      return fail(err as { code?: string; message?: string });
    }
    refresh();
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
}

// ---------- DELETE { id } : permanent, only for posts already in trash ----------
export async function DELETE(req: Request) {
  if (!(await isAdmin())) return unauthorized();
  const supabase = client();
  if (!supabase) return NextResponse.json({ error: 'Server config missing' }, { status: 500 });

  const body = await req.json().catch(() => null);
  const ids: string[] = Array.isArray(body?.ids) ? body.ids.map(String) : body?.id ? [String(body.id)] : [];
  if (ids.length === 0) return NextResponse.json({ error: 'Missing id' }, { status: 400 });

  const { error } = await supabase.from('blog_posts').delete().in('id', ids).not('deleted_at', 'is', null);
  if (error) return fail(error);
  refresh();
  return NextResponse.json({ ok: true });
}
