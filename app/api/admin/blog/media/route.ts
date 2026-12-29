import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { isAdmin } from '../../../../../lib/adminAuth';
import { getSupabaseAdmin } from '../../../../../lib/supabaseAdmin';
import { BLOG_BUCKET, slugify } from '../../../../../lib/blog';

export const dynamic = 'force-dynamic';

const FOLDER = 'uploads';
const MAX_BYTES = 4 * 1024 * 1024; // Vercel functions accept request bodies up to about 4.5 MB
const SETUP_MSG = 'Image storage not found. Run supabase-blog.sql in Supabase first.';

const unauthorized = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

const TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

// Check the real file header, not just the type the browser claims
function matchesMagic(type: string, b: Uint8Array) {
  if (type === 'image/jpeg') return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  if (type === 'image/png') return b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  if (type === 'image/gif') return b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38;
  if (type === 'image/webp') {
    return (
      b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
      b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50
    );
  }
  return false;
}

function client() {
  try {
    return getSupabaseAdmin();
  } catch {
    return null;
  }
}

function storageFail(err: { message?: string }) {
  console.error('blog media error:', err);
  if (/bucket not found/i.test(err.message || '')) {
    return NextResponse.json({ error: SETUP_MSG, setup: true }, { status: 500 });
  }
  return NextResponse.json({ error: 'Storage error' }, { status: 500 });
}

// GET -> latest uploaded images
export async function GET() {
  if (!(await isAdmin())) return unauthorized();
  const supabase = client();
  if (!supabase) return NextResponse.json({ error: 'Server config missing' }, { status: 500 });

  const store = supabase.storage.from(BLOG_BUCKET);
  const { data, error } = await store.list(FOLDER, {
    limit: 200,
    sortBy: { column: 'created_at', order: 'desc' },
  });
  if (error) return storageFail(error);

  const files = (data || [])
    .filter((f) => f.name && !f.name.startsWith('.'))
    .map((f) => ({
      name: f.name,
      url: store.getPublicUrl(`${FOLDER}/${f.name}`).data.publicUrl,
      size: Number(f.metadata?.size || 0),
      created_at: f.created_at || null,
    }));
  return NextResponse.json({ data: files });
}

// POST (multipart, field "file") -> uploads one image
export async function POST(req: Request) {
  if (!(await isAdmin())) return unauthorized();
  const supabase = client();
  if (!supabase) return NextResponse.json({ error: 'Server config missing' }, { status: 500 });

  const form = await req.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof File)) return NextResponse.json({ error: 'No file received' }, { status: 400 });

  const ext = TYPES[file.type];
  if (!ext) return NextResponse.json({ error: 'Only JPG, PNG, WebP or GIF images are allowed' }, { status: 400 });
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: 'Image is larger than 4 MB. Please use a smaller one.' }, { status: 413 });
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!matchesMagic(file.type, bytes)) {
    return NextResponse.json({ error: 'This file is not a valid image' }, { status: 400 });
  }

  const base = slugify(file.name.replace(/\.[^.]+$/, ''), 50) || 'image';
  const name = `${Date.now()}-${crypto.randomBytes(3).toString('hex')}-${base}.${ext}`;

  const store = supabase.storage.from(BLOG_BUCKET);
  const { error } = await store.upload(`${FOLDER}/${name}`, bytes, {
    contentType: file.type,
    cacheControl: '31536000',
    upsert: false,
  });
  if (error) return storageFail(error);

  return NextResponse.json({
    data: { name, url: store.getPublicUrl(`${FOLDER}/${name}`).data.publicUrl, size: file.size },
  });
}

// DELETE { name } -> removes an uploaded image
export async function DELETE(req: Request) {
  if (!(await isAdmin())) return unauthorized();
  const supabase = client();
  if (!supabase) return NextResponse.json({ error: 'Server config missing' }, { status: 500 });

  const body = await req.json().catch(() => null);
  const name = String(body?.name || '');
  if (!/^[\w.-]+$/.test(name)) return NextResponse.json({ error: 'Invalid file name' }, { status: 400 });

  const { error } = await supabase.storage.from(BLOG_BUCKET).remove([`${FOLDER}/${name}`]);
  if (error) return storageFail(error);
  return NextResponse.json({ ok: true });
}
