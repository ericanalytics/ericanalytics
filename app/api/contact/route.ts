import { NextRequest, NextResponse, after } from 'next/server';
import nodemailer from 'nodemailer';
import { parsePhoneNumberFromString } from 'libphonenumber-js/max';
import { promises as dns } from 'dns';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { channelOf, trafficType, withDefaults } from '@/lib/attribution';

export const runtime = 'nodejs';
// DNS check + captcha + DB + emails can take a while; give the function room so it is not killed mid-way
export const maxDuration = 30;

const esc = (v: unknown) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const EMAIL_RE = /^[^\s@]+@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i;

// Throwaway / placeholder domains and obviously fake names. Add or remove entries as you like.
const BLOCKED_DOMAINS = new Set([
  'example.com', 'example.org', 'example.net', 'test.com', 'domain.com', 'yourdomain.com', 'email.com',
  'mailinator.com', 'guerrillamail.com', 'guerrillamail.net', 'sharklasers.com', '10minutemail.com',
  'tempmail.com', 'temp-mail.org', 'yopmail.com', 'trashmail.com', 'getnada.com', 'maildrop.cc',
  'dispostable.com', 'fakeinbox.com', 'throwawaymail.com', 'mailnesia.com', 'moakt.com', 'mohmal.com',
  'emailondeck.com', 'tempail.com', 'mintemail.com', 'spamgourmet.com',
]);
const FAKE_LOCAL_PARTS = new Set([
  'test', 'testing', 'dummy', 'fake', 'asdf', 'asdfgh', 'qwerty', 'sample', 'example', 'noemail', 'xxx',
]);

const oneLine = (v: string) => v.replace(/[\r\n]+/g, ' ').trim();

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error('timeout'), { code: 'ETIMEOUT' })), ms);
  });
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer));
}

// A DNS "this domain does not exist / has no mail records" answer. Anything else (timeout, DNS server
// trouble) is NOT treated as proof the email is fake, so a real person is never blocked by our own network issue.
const isDefinitelyMissing = (e: unknown) => {
  const code = (e as NodeJS.ErrnoException)?.code;
  return code === 'ENODATA' || code === 'ENOTFOUND';
};

async function domainCanReceiveMail(domain: string): Promise<boolean> {
  try {
    const mx = await withTimeout(dns.resolveMx(domain), 2500);
    if (mx.some((r) => r.exchange && r.exchange !== '.')) return true;
  } catch (e) {
    if (!isDefinitelyMissing(e)) return true;
  }
  // No MX record: mail can still be delivered to the domain's A record
  try {
    const a = await withTimeout(dns.resolve4(domain), 2500);
    return a.length > 0;
  } catch (e) {
    return !isDefinitelyMissing(e);
  }
}

// Returns an error message for the email field, or null if the email looks real.
async function checkEmail(email: string): Promise<string | null> {
  if (email.length > 254 || !EMAIL_RE.test(email)) {
    return 'Please enter a valid email address.';
  }
  const at = email.lastIndexOf('@');
  const local = email.slice(0, at).toLowerCase();
  const domain = email.slice(at + 1).toLowerCase();

  if (FAKE_LOCAL_PARTS.has(local) || BLOCKED_DOMAINS.has(domain)) {
    return 'Please use your real email address.';
  }
  if (!(await domainCanReceiveMail(domain))) {
    return "This email domain doesn't seem to exist. Please check your email address.";
  }
  return null;
}

type Row = Record<string, string | null>;

// Builds the SMTP transport once per request. Returns null (with a log) if env vars are missing.
function getMailer() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, CONTACT_TO_EMAIL, CONTACT_FROM_EMAIL } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS || !CONTACT_TO_EMAIL) {
    console.warn('Email skipped: SMTP_HOST / SMTP_USER / SMTP_PASS / CONTACT_TO_EMAIL env vars are not set');
    return null;
  }

  const port = Number(SMTP_PORT) || 465;
  const transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: port === 465, // 465 = SSL, 587 = STARTTLS
    requireTLS: port !== 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });

  return {
    transporter,
    from: CONTACT_FROM_EMAIL || SMTP_USER,
    recipients: CONTACT_TO_EMAIL.split(/[,;\s]+/).filter(Boolean),
  };
}

type Mailer = NonNullable<ReturnType<typeof getMailer>>;

// Lead notification to you. Never throws: the lead is already saved in Supabase.
async function sendLeadNotification(m: Mailer, row: Row, tracking: Record<string, string>) {
  try {
    const fullName = `${row.first_name} ${row.last_name}`;
    const rows: [string, string | null | undefined][] = [
      ['Name', fullName],
      ['Email', row.email],
      ['Phone', row.phone],
      ['Subject', row.subject],
      ['Service', row.service],
      ['Message', row.message],
      // Empty values are removed below, so blank parameters are never shown
      ['Traffic Type', trafficType(tracking.utm_source, tracking.utm_medium)],
      ['Channel', channelOf(tracking.utm_source, tracking.utm_medium)],
      ...Object.entries(tracking).filter(([k, v]) => !(k === 'utm_medium' && v === 'none')),
    ];

    const html = `<table cellpadding="8" style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:14px">${rows
      .filter(([, v]) => v)
      .map(([k, v]) => `<tr><td style="font-weight:bold;border-bottom:1px solid #eee;vertical-align:top">${esc(k)}</td><td style="border-bottom:1px solid #eee;white-space:pre-wrap">${esc(v)}</td></tr>`)
      .join('')}</table>`;
    const text = rows.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join('\n');

    const info = await m.transporter.sendMail({
      from: m.from,
      to: m.recipients,
      replyTo: row.email ?? undefined,
      subject: oneLine(`New lead: ${row.subject || row.service} - ${fullName}`),
      text,
      html,
    });
    console.log('Lead notification sent:', info.messageId, 'accepted:', info.accepted, 'rejected:', info.rejected);
  } catch (err) {
    console.error('Email notification error:', err);
  }
}

// Automatic thank-you reply to the person who filled the form. Never throws.
async function sendAutoReply(m: Mailer, row: Row) {
  if (!row.email) return;
  try {
    const fullName = `${row.first_name} ${row.last_name}`.trim();

    const lines = [
      `Hi ${fullName},`,
      'Well, this is a nice start.',
      "You've reached out, and your message has landed safely in my inbox. No black hole, no mysterious disappearance, and definitely no robot pretending to be me. (Well, except for this little automated email.)",
      "I read every message that comes through, and I'll get back to you as soon as I can.",
      "Whether you've got a project in mind, a question about analytics, or just something interesting you'd like to discuss, I'm glad you reached out.",
    ];

    const text = lines.join('\n\n') + '\n\nTalk soon,\nEric\nEric Analytics';
    const html =
      `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#222">` +
      lines.map((l) => `<p style="margin:0 0 14px">${esc(l)}</p>`).join('') +
      `<p style="margin:0">Talk soon,<br>Eric<br>Eric Analytics</p></div>`;

    const info = await m.transporter.sendMail({
      from: m.from,
      to: row.email,
      replyTo: m.recipients[0], // client's reply goes to the first address in CONTACT_TO_EMAIL
      subject: 'Thanks for reaching out - Eric Analytics',
      text,
      html,
      headers: { 'Auto-Submitted': 'auto-replied' },
    });
    console.log('Auto-reply sent:', info.messageId, 'accepted:', info.accepted, 'rejected:', info.rejected);
  } catch (err) {
    console.error('Auto-reply error:', err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { firstName, lastName, email, phone, subject, service, message, captchaToken, attribution } = body;

    if (!firstName || !lastName || !email || !phone || !service || !message || !captchaToken) {
      return NextResponse.json({ error: 'Missing fields', message: 'Please fill all required fields.' }, { status: 400 });
    }

    if (!process.env.RECAPTCHA_SECRET_KEY) {
      console.error('RECAPTCHA_SECRET_KEY is not set');
      return NextResponse.json({ error: 'Server error', message: 'Form is not configured yet (captcha key missing).' }, { status: 500 });
    }
    const supabase = getSupabaseAdmin();

    // Email check runs before the captcha so the captcha token is not used up when the email is rejected
    const cleanEmail = String(email).trim();
    const emailProblem = await checkEmail(cleanEmail);
    if (emailProblem) {
      return NextResponse.json({ error: 'Invalid email', field: 'email', message: emailProblem }, { status: 400 });
    }

    const parsedPhone = parsePhoneNumberFromString(String(phone).trim(), { extract: false });
    if (!parsedPhone || !parsedPhone.isValid()) {
      return NextResponse.json({ error: 'Invalid phone', field: 'phone', message: 'Please enter a valid phone number with the correct country code.' }, { status: 400 });
    }

    // 1. reCAPTCHA server-side verify
    const verify = await fetch('https://www.google.com/recaptcha/api/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        secret: process.env.RECAPTCHA_SECRET_KEY,
        response: captchaToken,
      }),
      signal: AbortSignal.timeout(8000),
    });
    const verifyData = await verify.json();

    if (!verifyData.success) {
      console.error('reCAPTCHA failed:', verifyData['error-codes']);
      return NextResponse.json(
        { error: 'Captcha failed', message: 'Captcha verification failed. Please tick the checkbox again and retry.' },
        { status: 400 }
      );
    }

    // 2. Save to Supabase (all text fields trimmed and length-capped)
    const baseRow = {
      first_name: oneLine(String(firstName)).slice(0, 100),
      last_name: oneLine(String(lastName)).slice(0, 100),
      email: cleanEmail,
      phone: parsedPhone.number as string,
      subject: subject ? oneLine(String(subject)).slice(0, 200) : null,
      service: oneLine(String(service)).slice(0, 100),
      message: String(message).trim().slice(0, 500),
    };

    // UTM / source data (comes from the client, so it is sanitized before saving)
    let tracking: Record<string, string> = {};
    if (attribution && typeof attribution === 'object') {
      const keys = ['utm_id', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'fbclid', 'landing_page', 'referrer'];
      for (const k of keys) {
        const v = (attribution as Record<string, unknown>)[k];
        if (typeof v === 'string' && v.trim()) tracking[k] = v.trim().slice(0, 300);
      }
    }

    tracking = withDefaults(tracking);

    let { error } = await supabase.from('contact_submissions').insert({ ...baseRow, ...tracking });

    // If the new columns (supabase-phone-utm.sql) do not exist yet, keep everything else.
    // Phone and utm_id still reach you in the email.
    const oldRow = { ...baseRow, phone: undefined };
    if (error) {
      const rest = { ...tracking };
      delete rest.utm_id;
      console.warn('Insert failed, retrying without new columns:', error.message);
      ({ error } = await supabase.from('contact_submissions').insert({ ...oldRow, ...rest }));
    }
    // The lead must still be saved even if supabase-leads-v2.sql was never run
    if (error) {
      ({ error } = await supabase.from('contact_submissions').insert(oldRow));
    }

    if (error) {
      console.error('Supabase error:', error);
      return NextResponse.json({ error: 'DB error', message: 'Could not save your message. Please try again.' }, { status: 500 });
    }

    // 3. Emails: notification to you + auto-reply to the client, sent in parallel.
    //    after() runs them once the response is sent, so a slow SMTP server can never make the form
    //    look failed (and cause duplicate submissions). Failures are logged, never shown to the user.
    const mailer = getMailer();
    if (mailer) {
      after(async () => {
        await Promise.allSettled([
          sendLeadNotification(mailer, baseRow, tracking),
          sendAutoReply(mailer, baseRow),
        ]);
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('Contact form error:', err);
    return NextResponse.json({ error: 'Server error', message: 'Server error. Please try again.' }, { status: 500 });
  }
}
