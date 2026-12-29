'use client';

import { useMemo } from 'react';
import LeadsChart from './LeadsChart';
import {
  Card,
  DAY,
  STATUSES,
  fmtDay,
  followState,
  initials,
  sourceName,
  statusMeta,
  timeAgo,
  type Submission,
  type View,
} from './shared';

export default function Overview({
  rows,
  onNavigate,
  onOpenLead,
}: {
  rows: Submission[];
  onNavigate: (v: View) => void;
  onOpenLead?: (id: string) => void;
}) {
  const stats = useMemo(() => {
    const now = Date.now();
    const sod = new Date();
    sod.setHours(0, 0, 0, 0);

    const today = rows.filter((r) => new Date(r.created_at).getTime() >= sod.getTime()).length;
    const week = rows.filter((r) => now - new Date(r.created_at).getTime() <= 7 * DAY).length;
    const prevWeek = rows.filter((r) => {
      const d = now - new Date(r.created_at).getTime();
      return d > 7 * DAY && d <= 14 * DAY;
    }).length;

    let trend: number | null = null;
    if (prevWeek > 0) trend = Math.round(((week - prevWeek) / prevWeek) * 100);
    else if (week > 0) trend = 100;

    const counts: Record<string, number> = {};
    STATUSES.forEach((s) => (counts[s.value] = 0));
    rows.forEach((r) => (counts[r.status] = (counts[r.status] || 0) + 1));

    const rate = rows.length ? Math.round((counts.closed / rows.length) * 100) : 0;
    return { total: rows.length, today, week, trend, counts, rate };
  }, [rows]);

  const services = useMemo(() => {
    const c: Record<string, number> = {};
    rows.forEach((r) => (c[r.service] = (c[r.service] || 0) + 1));
    const list = Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 5);
    return { list, max: Math.max(1, ...list.map((x) => x[1])) };
  }, [rows]);

  const recent = rows.slice(0, 5);

  const followUps = useMemo(() => {
    const order = { overdue: 0, today: 1, upcoming: 2 } as const;
    const list = rows
      .filter((r) => followState(r))
      .sort((a, b) => {
        const d = order[followState(a)!] - order[followState(b)!];
        return d !== 0 ? d : (a.follow_up_at || '').localeCompare(b.follow_up_at || '');
      });
    const due = list.filter((r) => followState(r) !== 'upcoming').length;
    return { list: list.slice(0, 6), due, total: list.length };
  }, [rows]);

  const sources = useMemo(() => {
    const c: Record<string, number> = {};
    rows.forEach((r) => {
      const k = sourceName(r);
      c[k] = (c[k] || 0) + 1;
    });
    const list = Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 6);
    return { list, max: Math.max(1, ...list.map((x) => x[1])) };
  }, [rows]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5">
          <p className="text-xs text-white/50">Total leads</p>
          <p className="mt-3 text-3xl font-bold bg-gradient-to-r from-[#60ccf1] to-[#3372f1] bg-clip-text text-transparent">{stats.total}</p>
          <p className="text-xs text-white/40 mt-1">{stats.today} today</p>
        </Card>

        <Card className="p-5">
          <p className="text-xs text-white/50">Last 7 days</p>
          <p className="mt-3 text-3xl font-bold">{stats.week}</p>
          <p className={`text-xs mt-1 ${stats.trend === null ? 'text-white/40' : stats.trend >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
            {stats.trend === null
              ? 'No previous data'
              : `${stats.trend >= 0 ? '▲' : '▼'} ${Math.abs(stats.trend)}% vs previous week`}
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-xs text-white/50">Needs follow-up</p>
          <p className="mt-3 text-3xl font-bold text-[#60ccf1]">{stats.counts.new}</p>
          <p className="text-xs text-white/40 mt-1">New, not contacted yet</p>
        </Card>

        <Card className="p-5">
          <p className="text-xs text-white/50">Closed rate</p>
          <p className="mt-3 text-3xl font-bold text-emerald-400">{stats.rate}%</p>
          <p className="text-xs text-white/40 mt-1">{stats.counts.closed} closed leads</p>
        </Card>
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2 p-5">
          <LeadsChart rows={rows} />
        </Card>

        <Card className="p-5">
          <p className="text-sm font-semibold mb-1">Pipeline</p>
          <p className="text-xs text-white/40 mb-4">Leads by status</p>

          <div className="flex h-2.5 rounded-full overflow-hidden bg-white/[0.06] mb-4">
            {STATUSES.map((s) => {
              const pct = stats.total ? (stats.counts[s.value] / stats.total) * 100 : 0;
              const color = { new: '#60ccf1', contacted: '#fbbf24', qualified: '#a78bfa', closed: '#34d399' }[s.value];
              return <div key={s.value} style={{ width: `${pct}%`, background: color }} title={`${s.label}: ${stats.counts[s.value]}`} />;
            })}
          </div>

          <div className="space-y-2.5 mb-6">
            {STATUSES.map((s) => (
              <div key={s.value} className="flex items-center justify-between text-sm">
                <span className={`px-2.5 py-0.5 rounded-full text-xs border ${s.cls}`}>{s.label}</span>
                <span className="text-white/70">{stats.counts[s.value]}</span>
              </div>
            ))}
          </div>

          <p className="text-sm font-semibold mb-3">Top services</p>
          {services.list.length === 0 ? (
            <p className="text-sm text-white/40">No data yet</p>
          ) : (
            <div className="space-y-3">
              {services.list.map(([name, count]) => (
                <div key={name}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="truncate pr-2 text-white/80">{name}</span>
                    <span className="text-white/50">{count}</span>
                  </div>
                  <div className="h-1.5 bg-white/[0.06] rounded-full overflow-hidden">
                    <div className="h-full rounded-full bg-gradient-to-r from-[#60ccf1] to-[#3372f1]" style={{ width: `${(count / services.max) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.06]">
            <div>
              <p className="text-sm font-semibold">Follow-ups</p>
              <p className="text-xs text-white/40 mt-0.5">
                {followUps.total === 0 ? 'Nothing scheduled' : `${followUps.due} due or overdue, ${followUps.total - followUps.due} upcoming`}
              </p>
            </div>
          </div>
          {followUps.list.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-white/40">Open a lead and set a follow-up date. It will show up here.</p>
          ) : (
            <ul>
              {followUps.list.map((r) => {
                const st = followState(r)!;
                const chip =
                  st === 'overdue'
                    ? 'bg-red-400/15 text-red-300 border-red-400/30'
                    : st === 'today'
                    ? 'bg-amber-400/15 text-amber-300 border-amber-400/30'
                    : 'bg-white/[0.05] text-white/60 border-white/10';
                return (
                  <li
                    key={r.id}
                    onClick={() => onOpenLead?.(r.id)}
                    className="flex items-center gap-3 px-5 py-3.5 border-t border-white/[0.04] first:border-t-0 hover:bg-white/[0.03] cursor-pointer"
                  >
                    <div className="w-9 h-9 shrink-0 rounded-full bg-gradient-to-br from-[#60ccf1]/30 to-[#3372f1]/30 border border-white/10 flex items-center justify-center text-xs font-semibold">
                      {initials(r)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium truncate">{r.first_name} {r.last_name}</p>
                      <p className="text-xs text-white/50 truncate">{r.subject || r.service}</p>
                    </div>
                    <span className={`px-2.5 py-0.5 rounded-full text-xs border whitespace-nowrap ${chip}`}>
                      {st === 'overdue' ? `Overdue · ${fmtDay(r.follow_up_at!)}` : st === 'today' ? 'Today' : fmtDay(r.follow_up_at!)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card className="p-5">
          <p className="text-sm font-semibold mb-1">Lead sources</p>
          <p className="text-xs text-white/40 mb-4">Where your leads come from</p>
          {sources.list.length === 0 ? (
            <p className="text-sm text-white/40">No data yet</p>
          ) : (
            <div className="space-y-3">
              {sources.list.map(([name, count]) => (
                <div key={name}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="truncate pr-2 text-white/80 capitalize">{name}</span>
                    <span className="text-white/50">{count}</span>
                  </div>
                  <div className="h-1.5 bg-white/[0.06] rounded-full overflow-hidden">
                    <div className="h-full rounded-full bg-gradient-to-r from-[#60ccf1] to-[#3372f1]" style={{ width: `${(count / sources.max) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card>
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.06]">
          <p className="text-sm font-semibold">Recent leads</p>
          <button onClick={() => onNavigate('leads')} className="text-sm text-[#60ccf1] hover:underline cursor-pointer">
            View all leads
          </button>
        </div>
        {recent.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-white/40">No leads yet. New enquiries will show up here.</p>
        ) : (
          <ul>
            {recent.map((r) => (
              <li key={r.id} className="flex items-center gap-3 px-5 py-3.5 border-t border-white/[0.04] first:border-t-0">
                <div className="w-9 h-9 shrink-0 rounded-full bg-gradient-to-br from-[#60ccf1]/30 to-[#3372f1]/30 border border-white/10 flex items-center justify-center text-xs font-semibold">
                  {initials(r)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium truncate">{r.first_name} {r.last_name}</p>
                  <p className="text-xs text-white/50 truncate">{r.subject || r.service}</p>
                </div>
                <span className={`hidden sm:inline px-2.5 py-0.5 rounded-full text-xs border ${statusMeta(r.status).cls}`}>
                  {statusMeta(r.status).label}
                </span>
                <span className="text-xs text-white/40 w-16 text-right">{timeAgo(r.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
