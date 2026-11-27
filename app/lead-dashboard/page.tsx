'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Overview from './_components/Overview';
import Leads from './_components/Leads';
import SettingsSeo from './_components/SettingsSeo';
import SettingsTracking from './_components/SettingsTracking';
import './theme.css';
import EmailTemplates from './_components/EmailTemplates';
import DataBackup from './_components/DataBackup';
import { Icon, inputCls, type Status, type Submission, type View } from './_components/shared';

type ToastState = { msg: string; action?: { label: string; run: () => void } };

const VIEWS: View[] = ['overview', 'leads', 'templates', 'data', 'seo', 'tracking'];

const TITLES: Record<View, { title: string; sub: string }> = {
  overview: { title: 'Dashboard', sub: 'Track and manage enquiries from your website.' },
  leads: { title: 'Leads', sub: 'Every enquiry received through your contact form.' },
  templates: { title: 'Email templates', sub: 'Ready-made replies. Copy any message in one click.' },
  data: { title: 'Data & backup', sub: 'Export, import and automatically back up your leads.' },
  seo: { title: 'SEO & Meta', sub: 'Control how your homepage appears in search and social shares.' },
  tracking: { title: 'Tracking codes', sub: 'Add Google Tag Manager and other tracking scripts.' },
};

export default function LeadDashboardPage() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  const [rows, setRows] = useState<Submission[]>([]);
  const [trash, setTrash] = useState<Submission[]>([]);
  const [jumpLeadId, setJumpLeadId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const [view, setView] = useState<View>('overview');
  const [menuOpen, setMenuOpen] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>('light');
  // highlight the theme button until the user has tried it once
  const [themeHint, setThemeHint] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [replyLeadId, setReplyLeadId] = useState<string | null>(null);

  // a toast with an action (e.g. "Undo") stays for 7 seconds
  const showToast = useCallback((msg: string, action?: ToastState['action']) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ msg, action });
    toastTimer.current = setTimeout(() => setToast(null), action ? 7000 : 2500);
  }, []);

  const goTo = (v: View) => {
    setView(v);
    setMenuOpen(false);
    window.history.replaceState(null, '', `#${v}`);
    window.scrollTo({ top: 0 });
  };

  // Remember the chosen theme in this browser
  useEffect(() => {
    try {
      // light is the default; dark only if the user chose it earlier
      if (localStorage.getItem('ld-theme') === 'dark') setTheme('dark');
      if (localStorage.getItem('ld-theme-seen') !== '1') setThemeHint(true);
    } catch {
      /* storage blocked: stay on light */
      setThemeHint(true);
    }
  }, []);

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    setThemeHint(false);
    try {
      localStorage.setItem('ld-theme', next);
      localStorage.setItem('ld-theme-seen', '1');
    } catch {
      /* ignore */
    }
  };

  const themeCls = `ld-root ${theme === 'light' ? 'ld-light' : ''}`;

  useEffect(() => {
    const h = window.location.hash.replace('#', '') as View;
    if (VIEWS.includes(h)) setView(h);
  }, []);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch('/api/admin/submissions');
      if (res.status === 401) {
        setAuthed(false);
        return;
      }
      const json = await res.json();
      const all: Submission[] = (json.data || []).map((r: Submission) => ({
        ...r,
        status: (r.status as Status) || 'new',
      }));
      setRows(all.filter((r) => !r.deleted_at));
      setTrash(all.filter((r) => r.deleted_at));
      setLastUpdated(new Date());
      setAuthed(true);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!authed) return;
    const t = setInterval(() => load(true), 60000);
    return () => clearInterval(t);
  }, [authed, load]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoggingIn(true);
    setLoginError('');

    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    setLoggingIn(false);

    if (!res.ok) {
      setLoginError('Incorrect password. Please try again.');
      return;
    }
    setPassword('');
    await load();
  };

  const handleLogout = async () => {
    await fetch('/api/admin/logout', { method: 'POST' });
    setRows([]);
    setTrash([]);
    setAuthed(false);
  };

  // ---------- Loading ----------
  if (authed === null) {
    return (
      <div className={`${themeCls} min-h-screen bg-black flex items-center justify-center`}>
        <div className="w-8 h-8 border-2 border-white/20 border-t-[#60ccf1] rounded-full animate-spin" />
      </div>
    );
  }

  // ---------- Login ----------
  if (!authed) {
    return (
      <div className={`${themeCls} relative min-h-screen bg-black text-white flex items-center justify-center px-4 overflow-hidden`}>
        <button
          type="button"
          onClick={toggleTheme}
          className={`absolute top-4 right-4 z-20 flex items-center gap-2 border px-3 py-2 rounded-lg text-sm hover:bg-white/[0.06] cursor-pointer ${themeHint ? 'ld-hint' : 'border-white/10'}`}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={16} />
          <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
        </button>
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[600px] bg-blue-500/[0.07] rounded-full blur-[160px]" />

        <form onSubmit={handleLogin} className="relative z-10 w-full max-w-sm bg-black/80 border border-white/[0.08] rounded-2xl p-8 backdrop-blur">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#60ccf1] to-[#3372f1] flex items-center justify-center mb-6 font-bold text-lg text-white">E</div>

          <h1 className="text-white text-2xl font-bold">Eric Analytics</h1>
          <p className="text-white/50 text-sm mt-1 mb-6">Sign in to Lead Manager.</p>

          <label htmlFor="lm-password" className="block text-sm font-medium text-white mb-2">Password</label>
          <input
            id="lm-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoFocus
            autoComplete="current-password"
            className={`${inputCls} text-white`}
          />

          {loginError && <p className="mt-3 text-sm text-red-400">{loginError}</p>}

          <button type="submit" disabled={loggingIn} className="mt-6 w-full bg-white text-[#080808] py-3 rounded-xl font-semibold hover:bg-white/90 transition disabled:opacity-60 cursor-pointer">
            {loggingIn ? 'Signing in...' : 'Sign in'}
          </button>
        </form>
      </div>
    );
  }

  const newCount = rows.filter((r) => r.status === 'new').length;

  const navItem = (v: View, label: string, icon: 'overview' | 'leads' | 'templates' | 'data' | 'seo' | 'tracking', badge?: number) => (
    <button
      key={v}
      onClick={() => goTo(v)}
      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition cursor-pointer ${
        view === v ? 'bg-white/[0.08] text-white font-medium' : 'text-white/60 hover:text-white hover:bg-white/[0.04]'
      }`}
      aria-current={view === v ? 'page' : undefined}
    >
      <Icon name={icon} />
      <span className="flex-1 text-left">{label}</span>
      {!!badge && <span className="text-[11px] bg-[#3372f1]/25 text-[#60ccf1] rounded-full px-2 py-0.5">{badge}</span>}
    </button>
  );

  // ---------- App ----------
  return (
    <div className={`${themeCls} min-h-screen bg-black text-white`}>
      {menuOpen && <div className="fixed inset-0 z-40 bg-black/70 lg:hidden" onClick={() => setMenuOpen(false)} />}

      {/* Sidebar */}
      <aside className={`fixed inset-y-0 left-0 z-50 w-64 bg-[#0a0a0a] border-r border-white/[0.08] flex flex-col transition-transform duration-200 lg:translate-x-0 ${menuOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="h-16 flex items-center gap-3 px-5 border-b border-white/[0.08]">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-[#60ccf1] to-[#3372f1] flex items-center justify-center font-bold text-sm">E</div>
          <div>
            <p className="font-semibold leading-tight">Eric Analytics</p>
            <p className="text-xs text-white/40 leading-tight">Lead Manager</p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {navItem('overview', 'Dashboard', 'overview')}
          {navItem('leads', 'Leads', 'leads', newCount)}
          {navItem('templates', 'Email templates', 'templates')}
          {navItem('data', 'Data & backup', 'data')}

          <p className="px-3 pt-6 pb-2 text-xs font-medium text-white/30">Admin</p>
          {navItem('seo', 'SEO & Meta', 'seo')}
          {navItem('tracking', 'Tracking codes', 'tracking')}
        </nav>

        <div className="p-3 border-t border-white/[0.08]">
          <button onClick={handleLogout} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-white/60 hover:text-white hover:bg-white/[0.04] transition cursor-pointer">
            <Icon name="logout" />
            Logout
          </button>
        </div>
      </aside>

      {/* Main */}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 h-16 border-b border-white/[0.08] bg-black/80 backdrop-blur">
          <div className="h-full px-4 sm:px-8 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button onClick={() => setMenuOpen(true)} className="lg:hidden p-2 -ml-2 rounded-lg hover:bg-white/[0.06] cursor-pointer" aria-label="Open menu">
                <Icon name="menu" size={22} />
              </button>
              <div className="lg:hidden min-w-0">
                <p className="font-semibold leading-tight truncate">Eric Analytics</p>
                <p className="text-xs text-white/40 leading-tight">Lead Manager</p>
              </div>
              <h1 className="hidden lg:block text-lg font-semibold">{TITLES[view].title}</h1>
            </div>

            <div className="flex items-center gap-3">
              {lastUpdated && (
                <span className="hidden sm:inline text-xs text-white/40">
                  Updated {lastUpdated.toLocaleTimeString('en-IN', { timeStyle: 'short' })}
                </span>
              )}
              <button
                onClick={toggleTheme}
                className={`flex items-center gap-2 border px-3 py-2 rounded-lg text-sm hover:bg-white/[0.06] transition cursor-pointer ${themeHint ? 'ld-hint' : 'border-white/10'}`}
                aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              >
                <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={16} />
                <span className="hidden sm:inline">{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
              </button>
              <button onClick={() => load()} className="flex items-center gap-2 border border-white/10 px-3.5 py-2 rounded-lg text-sm hover:bg-white/[0.06] transition cursor-pointer">
                <Icon name="refresh" size={15} />
                {loading ? 'Refreshing...' : 'Refresh'}
              </button>
            </div>
          </div>
        </header>

        <main className="w-full px-4 sm:px-8 py-8">
          <div className="mb-6 lg:hidden">
            <h1 className="text-xl font-bold">{TITLES[view].title}</h1>
          </div>
          <p className="text-sm text-white/50 mb-6 hidden lg:block">{TITLES[view].sub}</p>

          {view === 'overview' && (
            <Overview
              rows={rows}
              onNavigate={goTo}
              onOpenLead={(id) => {
                setJumpLeadId(id);
                goTo('leads');
              }}
            />
          )}
          {view === 'leads' && (
            <Leads
              rows={rows}
              setRows={setRows}
              trash={trash}
              setTrash={setTrash}
              loading={loading}
              showToast={showToast}
              jumpToId={jumpLeadId}
              onJumpHandled={() => setJumpLeadId(null)}
              onReply={(id) => {
                setReplyLeadId(id);
                goTo('templates');
              }}
            />
          )}
          {view === 'templates' && <EmailTemplates rows={rows} initialLeadId={replyLeadId} showToast={showToast} onChanged={() => load(true)} />}
          {view === 'data' && <DataBackup totalLeads={rows.length} onDataChanged={() => load(true)} showToast={showToast} />}
          {view === 'seo' && <SettingsSeo showToast={showToast} />}
          {view === 'tracking' && <SettingsTracking showToast={showToast} />}
        </main>
      </div>

      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[80] bg-white text-[#080808] pl-5 pr-3 py-2.5 rounded-xl text-sm font-medium shadow-lg flex items-center gap-4">
          <span>{toast.msg}</span>
          {toast.action && (
            <button
              onClick={() => {
                toast.action?.run();
                setToast(null);
              }}
              className="bg-[#080808] text-white px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
            >
              {toast.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}