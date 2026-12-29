import React from 'react';

export type Status = 'new' | 'contacted' | 'qualified' | 'closed';

export type Submission = {
  id: string;
  created_at: string;
  first_name: string;
  last_name: string;
  email: string;
  phone?: string | null;
  subject: string | null;
  service: string;
  message: string;
  status: Status;
  notes: string | null;
  utm_id?: string | null;
  utm_source?: string | null;
  utm_medium?: string | null;
  utm_campaign?: string | null;
  utm_term?: string | null;
  utm_content?: string | null;
  gclid?: string | null;
  fbclid?: string | null;
  landing_page?: string | null;
  referrer?: string | null;
  follow_up_at?: string | null;
  deleted_at?: string | null;
};

export type Activity = { id: string; created_at: string; kind: string; detail: string };

export const localDate = (d = new Date()) => d.toLocaleDateString('en-CA');
export const addDays = (n: number) => localDate(new Date(Date.now() + n * 864e5));
export const fmtDay = (ymd: string) =>
  new Date(`${ymd}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

// 'overdue' | 'today' | 'upcoming' | null
export function followState(r: Submission): 'overdue' | 'today' | 'upcoming' | null {
  if (!r.follow_up_at || r.status === 'closed') return null;
  const t = localDate();
  if (r.follow_up_at < t) return 'overdue';
  if (r.follow_up_at === t) return 'today';
  return 'upcoming';
}

function host(u: string) {
  try {
    return new URL(u).host.replace(/^www\./, '');
  } catch {
    return u.slice(0, 40);
  }
}

// Where the lead came from: UTM source > Google Ads (gclid) > Meta (fbclid) > referrer site > Direct
export function sourceName(r: Submission) {
  if (r.utm_source) return r.utm_source.toLowerCase();
  if (r.gclid) return 'google ads';
  if (r.fbclid) return 'meta';
  if (r.referrer) return host(r.referrer);
  return 'direct';
}

export type View = 'overview' | 'leads' | 'blog' | 'templates' | 'data' | 'seo' | 'tracking';

export const STATUSES: { value: Status; label: string; cls: string }[] = [
  { value: 'new', label: 'New', cls: 'bg-[#60ccf1]/15 text-[#60ccf1] border-[#60ccf1]/30' },
  { value: 'contacted', label: 'Contacted', cls: 'bg-amber-400/15 text-amber-300 border-amber-400/30' },
  { value: 'qualified', label: 'Qualified', cls: 'bg-violet-400/15 text-violet-300 border-violet-400/30' },
  { value: 'closed', label: 'Closed', cls: 'bg-emerald-400/15 text-emerald-300 border-emerald-400/30' },
];

export const statusMeta = (s: string) =>
  STATUSES.find((x) => x.value === s) || STATUSES[0];

export const DAY = 864e5;

export function csvCell(value: unknown) {
  let s = value == null ? '' : String(value);
  if (/^[=+\-@]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export function timeAgo(iso: string) {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}d ago`;
  return new Date(iso).toLocaleDateString('en-IN', { dateStyle: 'medium' });
}

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

export const initials = (r: Submission) =>
  `${r.first_name?.[0] || ''}${r.last_name?.[0] || ''}`.toUpperCase();

export function downloadCsv(list: Submission[], name: string) {
  const headers = ['Date', 'First Name', 'Last Name', 'Email', 'Phone', 'Subject', 'Service', 'Status', 'Message', 'Notes', 'Source', 'Medium', 'Campaign', 'Campaign ID', 'Term', 'Content', 'Landing page', 'Follow-up'];
  const lines = list.map((r) =>
    [r.created_at, r.first_name, r.last_name, r.email, r.phone, r.subject, r.service, r.status, r.message, r.notes, r.utm_source, r.utm_medium, r.utm_campaign, r.utm_id, r.utm_term, r.utm_content, r.landing_page, r.follow_up_at]
      .map(csvCell)
      .join(',')
  );
  const csv = '\uFEFF' + [headers.join(','), ...lines].join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export const selectCls =
  'bg-white/[0.04] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-[#60ccf1]/50 cursor-pointer';

export const inputCls =
  'w-full bg-white/[0.04] border border-white/10 rounded-xl px-4 py-3 text-sm outline-none focus:border-[#60ccf1]/50 transition-colors';

const ICONS = {
  overview: (<><rect x="3" y="3" width="7" height="9" rx="1" /><rect x="14" y="3" width="7" height="5" rx="1" /><rect x="14" y="12" width="7" height="9" rx="1" /><rect x="3" y="16" width="7" height="5" rx="1" /></>),
  leads: (<><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></>),
  blog: (<><path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" /></>),
  seo: (<><circle cx="12" cy="12" r="10" /><path d="M2 12h20" /><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" /></>),
  tracking: (<><polyline points="16 18 22 12 16 6" /><polyline points="8 6 2 12 8 18" /></>),
  templates: (<><rect x="2" y="4" width="20" height="16" rx="2" /><path d="M22 7l-10 6L2 7" /></>),
  data: (<><ellipse cx="12" cy="5" rx="9" ry="3" /><path d="M3 5v14c0 1.7 4 3 9 3s9-1.3 9-3V5" /><path d="M3 12c0 1.7 4 3 9 3s9-1.3 9-3" /></>),
  sun: (<><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" /></>),
  moon: (<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />),
  logout: (<><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" /></>),
  menu: (<><line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="18" x2="21" y2="18" /></>),
  refresh: (<><polyline points="23 4 23 10 17 10" /><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" /></>),
};

export function Icon({ name, size = 18 }: { name: keyof typeof ICONS; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}

export function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`bg-white/[0.03] border border-white/[0.08] rounded-2xl ${className}`}>
      {children}
    </div>
  );
}

export function Field({
  label,
  hint,
  right,
  children,
}: {
  label: string;
  hint?: string;
  right?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <label className="text-sm font-medium text-white">{label}</label>
        {right}
      </div>
      {children}
      {hint && <p className="text-xs text-white/40 mt-1.5">{hint}</p>}
    </div>
  );
}
