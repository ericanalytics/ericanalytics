import { NextResponse } from 'next/server';
import {
  ADMIN_COOKIE,
  createToken,
  passwordMatches,
} from '../../../../lib/adminAuth';

export async function POST(req: Request) {
  const { password } = await req.json().catch(() => ({ password: '' }));

  // TEMPORARY DEBUG (delete this console.log once everything works)
  // Only lengths are printed, not the password.
  console.log(
    'DEBUG -> env set:', !!process.env.ADMIN_PASSWORD,
    '| env length:', process.env.ADMIN_PASSWORD?.length,
    '| typed length:', String(password || '').length,
    '| secret set:', !!process.env.ADMIN_SESSION_SECRET
  );

  if (!password || !passwordMatches(String(password))) {
    await new Promise((r) => setTimeout(r, 800)); // slows down brute-force attempts
    return NextResponse.json({ error: 'Invalid password' }, { status: 401 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE, createToken(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    maxAge: 60 * 60 * 8,
  });
  return res;
}