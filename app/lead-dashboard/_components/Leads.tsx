'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  DAY,
  STATUSES,
  addDays,
  downloadCsv,
  fmtDay,
  followState,
  formatDate,
  initials,
  inputCls,
  localDate,
  selectCls,
  sourceName,
  statusMeta,
  timeAgo,
  type Activity,
  type Status,
  type Submission,
} from './shared';
import { channelOf } from '../../../lib/attribution';

type Props = {
  rows: Submission[];
  setRows: React.Dispatch<React.SetStateAction<Submission[]>>;
  trash: Submission[];
  setTrash: React.Dispatch<React.SetStateAction<Submission[]>>;
  loading: boolean;
  showToast: (msg: string, action?: { label: string; run: () => void }) => void;
  onReply?: (id: string) => void;
  jumpToId?: string | null;
  onJumpHandled?: () => void;
};

type Tab = 'all' | Status | 'due' | 'trash';

const RANGES = [
  { value: 'all', label: 'All time' },
  { value: 'today', label: 'Today' },
  { value: '3', label: 'Last 3 days' },
  { value: '7', label: 'Last 7 days' },
  { value: '15', label: 'Last 15 days' },
  { value: '28', label: 'Last 28 days' },
  { value: 'custom', label: 'Custom range' },
];

const SORTS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'name', label: 'Name A-Z' },
];

const PAGE_SIZES = [10, 25, 50];

export default function Leads({ rows, setRows, trash, setTrash, loading, showToast, onReply, jumpToId, onJumpHandled }: Props) {
  const [search, setSearch] = useState('');
  const [statusTab, setStatusTab] = useState<Tab>('all');
  const [service, setService] = useState('all');
  const [range, setRange] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sort, setSort] = useState('newest');
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [openId, setOpenId] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState('');
  const [deleteIds, setDeleteIds] = useState<string[] | null>(null);
  const [deleteForever, setDeleteForever] = useState(false);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [activityTick, setActivityTick] = useState(0);
  const inTrash = statusTab === 'trash';
  const isDueTab = statusTab === 'due';

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenId(null);
        setDeleteIds(null);
        setDeleteForever(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const opened = useMemo(
    () => rows.find((r) => r.id === openId) || trash.find((r) => r.id === openId) || null,
    [rows, trash, openId]
  );
  const openedInTrash = !!opened?.deleted_at;

  // Clicking a lead in the dashboard Follow-ups card opens its drawer
  useEffect(() => {
    if (jumpToId) {
      setOpenId(jumpToId);
      onJumpHandled?.();
    }
  }, [jumpToId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!opened?.id) {
      setActivity([]);
      return;
    }
    let off = false;
    fetch(`/api/admin/activity?leadId=${opened.id}`)
      .then((r) => r.json())
      .then((j) => !off && setActivity(j.data || []))
      .catch(() => !off && setActivity([]));
    return () => {
      off = true;
    };
  }, [opened?.id, activityTick]);

  useEffect(() => {
    setNotesDraft(opened?.notes || '');
  }, [opened?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- Actions ----------
  const updateStatus = async (ids: string[], status: Status) => {
    const prev = rows;
    setRows((r) => r.map((x) => (ids.includes(x.id) ? { ...x, status } : x)));

    const res = await fetch('/api/admin/submissions', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids, status }),
    });

    if (!res.ok) {
      setRows(prev);
      showToast('Could not update status');
    } else {
      showToast(ids.length > 1 ? `${ids.length} leads marked ${statusMeta(status).label}` : `Marked ${statusMeta(status).label}`);
      setActivityTick((n) => n + 1);
    }
  };

  const setFollowUp = async (ids: string[], date: string | null) => {
    const prev = rows;
    setRows((r) => r.map((x) => (ids.includes(x.id) ? { ...x, follow_up_at: date } : x)));
    const res = await fetch('/api/admin/submissions', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids, follow_up_at: date }),
    });
    if (!res.ok) {
      setRows(prev);
      const j = await res.json().catch(() => ({}));
      showToast(j.error || 'Could not save follow-up');
    } else {
      showToast(date ? `Follow-up set for ${fmtDay(date)}` : 'Follow-up cleared');
      setActivityTick((n) => n + 1);
    }
  };

  const saveNotes = async () => {
    if (!opened) return;
    const res = await fetch('/api/admin/submissions', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: opened.id, notes: notesDraft }),
    });
    if (res.ok) {
      setRows((r) => r.map((x) => (x.id === opened.id ? { ...x, notes: notesDraft } : x)));
      showToast('Notes saved');
    } else {
      showToast('Could not save notes');
    }
  };

  const restoreLeads = async (ids: string[]) => {
    const res = await fetch('/api/admin/submissions', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids, restore: true }),
    });
    if (!res.ok) return showToast('Could not restore');
    setTrash((t) => {
      const back = t.filter((x) => ids.includes(x.id)).map((x) => ({ ...x, deleted_at: null }));
      if (back.length) setRows((r) => [...back, ...r.filter((x) => !ids.includes(x.id))]);
      return t.filter((x) => !ids.includes(x.id));
    });
    setSelectedIds(new Set());
    setActivityTick((n) => n + 1);
    showToast(ids.length > 1 ? `${ids.length} leads restored` : 'Lead restored');
  };

  const confirmDelete = async () => {
    if (!deleteIds) return;
    const ids = deleteIds;
    const res = await fetch('/api/admin/submissions', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids, permanent: deleteForever }),
    });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      showToast(j.error || 'Could not delete');
    } else if (deleteForever) {
      setTrash((t) => t.filter((x) => !ids.includes(x.id)));
      showToast(`${ids.length} deleted forever`);
    } else {
      const moved = rows.filter((x) => ids.includes(x.id)).map((x) => ({ ...x, deleted_at: new Date().toISOString() }));
      setRows((r) => r.filter((x) => !ids.includes(x.id)));
      setTrash((t) => [...moved, ...t]);
      showToast(`${ids.length} moved to trash`, { label: 'Undo', run: () => restoreLeads(ids) });
    }
    if (res.ok) {
      setSelectedIds(new Set());
      if (openId && ids.includes(openId)) setOpenId(null);
    }
    setDeleteIds(null);
    setDeleteForever(false);
  };

  const askDelete = (ids: string[], forever = false) => {
    setDeleteForever(forever);
    setDeleteIds(ids);
  };

  const copyText = async (text: string, msg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(msg);
    } catch {
      showToast('Could not copy');
    }
  };

  // ---------- Derived ----------
  const baseRows = inTrash ? trash : rows;
  const services = useMemo(() => Array.from(new Set(baseRows.map((r) => r.service))).sort(), [baseRows]);

  const statusCounts = useMemo(() => {
    const c: Record<string, number> = { all: rows.length, trash: trash.length, due: 0 };
    STATUSES.forEach((s) => (c[s.value] = 0));
    rows.forEach((r) => {
      c[r.status] = (c[r.status] || 0) + 1;
      const f = followState(r);
      if (f === 'overdue' || f === 'today') c.due++;
    });
    return c;
  }, [rows, trash]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = Date.now();
    const sod = new Date();
    sod.setHours(0, 0, 0, 0);

    const fromTs = from ? new Date(`${from}T00:00:00`).getTime() : null;
    const toTs = to ? new Date(`${to}T23:59:59.999`).getTime() : null;

    const list = baseRows.filter((r) => {
      if (statusTab === 'due') {
        const f = followState(r);
        if (f !== 'overdue' && f !== 'today') return false;
      } else if (statusTab !== 'all' && statusTab !== 'trash' && r.status !== statusTab) return false;
      if (service !== 'all' && r.service !== service) return false;

      const t = new Date(r.created_at).getTime();
      if (range === 'today') {
        if (t < sod.getTime()) return false;
      } else if (range === 'custom') {
        if (fromTs !== null && t < fromTs) return false;
        if (toTs !== null && t > toTs) return false;
      } else if (range !== 'all') {
        if (now - t > Number(range) * DAY) return false;
      }

      if (!q) return true;
      return [r.first_name, r.last_name, r.email, r.subject, r.service, r.message, r.notes, sourceName(r)]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });

    list.sort((a, b) => {
      if (sort === 'oldest') return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      if (sort === 'name') return `${a.first_name} ${a.last_name}`.localeCompare(`${b.first_name} ${b.last_name}`);
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
    return list;
  }, [baseRows, search, statusTab, service, range, from, to, sort]);

  useEffect(() => {
    setPage(1);
  }, [search, statusTab, service, range, from, to, sort, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pageRows = filtered.slice((page - 1) * pageSize, page * pageSize);
  const allOnPageSelected = pageRows.length > 0 && pageRows.every((r) => selectedIds.has(r.id));
  const selectedRows = baseRows.filter((r) => selectedIds.has(r.id));
  const uniqueEmails = (list: Submission[]) => Array.from(new Set(list.map((r) => r.email)));

  const toggleAllOnPage = () =>
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allOnPageSelected) pageRows.forEach((r) => next.delete(r.id));
      else pageRows.forEach((r) => next.add(r.id));
      return next;
    });

  const toggleOne = (id: string) =>
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const hasFilters = search || statusTab !== 'all' || service !== 'all' || range !== 'all' || from || to;
  const clearFilters = () => {
    setSearch('');
    setStatusTab('all');
    setService('all');
    setRange('all');
    setFrom('');
    setTo('');
  };

  const exportFiltered = () => {
    downloadCsv(filtered, 'leads-filtered');
    showToast(`Exported ${filtered.length} leads`);
  };

  return (
    <div>
      {/* Status tabs */}
      <div className="flex flex-wrap gap-2 mb-4">
        {[{ value: 'all', label: 'All' }, ...STATUSES, { value: 'due', label: 'Follow-ups due' }, { value: 'trash', label: 'Trash' }].map((t) => (
          <button
            key={t.value}
            onClick={() => { setStatusTab(t.value as Tab); setSelectedIds(new Set()); }}
            className={`px-4 py-2 rounded-xl text-sm border transition cursor-pointer ${
              statusTab === t.value ? 'bg-white text-[#080808] border-white font-semibold' : 'border-white/10 text-white/70 hover:bg-white/[0.06]'
            }`}
          >
            {t.label}
            <span className={`ml-2 text-xs ${statusTab === t.value ? 'text-black/50' : 'text-white/40'}`}>{statusCounts[t.value] ?? 0}</span>
          </button>
        ))}
      </div>

      {/* Toolbar */}
      <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-3 mb-4">
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, message, notes..."
            className="bg-white/[0.04] border border-white/10 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-[#60ccf1]/50 w-full sm:w-72"
          />
          <select value={service} onChange={(e) => setService(e.target.value)} className={selectCls}>
            <option value="all" className="text-[#111]">All services</option>
            {services.map((s) => (
              <option key={s} value={s} className="text-[#111]">{s}</option>
            ))}
          </select>
          <select value={range} onChange={(e) => setRange(e.target.value)} className={selectCls}>
            {RANGES.map((r) => (
              <option key={r.value} value={r.value} className="text-[#111]">{r.label}</option>
            ))}
          </select>

          {range === 'custom' && (
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-xs text-white/50" htmlFor="date-from">From</label>
              <input
                id="date-from"
                type="date"
                value={from}
                max={to || undefined}
                onChange={(e) => setFrom(e.target.value)}
                className="bg-white/[0.04] border border-white/10 rounded-xl px-3 py-2 text-sm outline-none focus:border-[#60ccf1]/50 [color-scheme:dark]"
              />
              <label className="text-xs text-white/50" htmlFor="date-to">To</label>
              <input
                id="date-to"
                type="date"
                value={to}
                min={from || undefined}
                onChange={(e) => setTo(e.target.value)}
                className="bg-white/[0.04] border border-white/10 rounded-xl px-3 py-2 text-sm outline-none focus:border-[#60ccf1]/50 [color-scheme:dark]"
              />
            </div>
          )}

          <select value={sort} onChange={(e) => setSort(e.target.value)} className={selectCls}>
            {SORTS.map((s) => (
              <option key={s.value} value={s.value} className="text-[#111]">{s.label}</option>
            ))}
          </select>

          {hasFilters && (
            <button onClick={clearFilters} className="text-sm text-white/50 hover:text-white cursor-pointer">
              Clear filters
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => copyText(uniqueEmails(filtered).join(', '), `${uniqueEmails(filtered).length} emails copied`)}
            disabled={filtered.length === 0}
            className="border border-white/10 px-4 py-2.5 rounded-xl text-sm hover:bg-white/[0.06] transition disabled:opacity-40 cursor-pointer"
          >
            Copy emails
          </button>
          <button
            onClick={exportFiltered}
            disabled={filtered.length === 0}
            className="border border-white/10 px-4 py-2.5 rounded-xl text-sm hover:bg-white/[0.06] transition disabled:opacity-40 cursor-pointer"
          >
            Export filtered
          </button>
          <a href="/api/admin/export" className="bg-white text-[#080808] px-4 py-2.5 rounded-xl text-sm font-semibold hover:bg-white/90 transition">
            Export all CSV
          </a>
        </div>
      </div>

      {/* Bulk bar */}
      {selectedIds.size > 0 && (
        <div className="flex flex-wrap items-center gap-3 mb-4 bg-[#3372f1]/10 border border-[#3372f1]/30 rounded-xl px-4 py-3">
          <span className="text-sm font-medium">{selectedIds.size} selected</span>
          {inTrash ? (
            <button onClick={() => restoreLeads(Array.from(selectedIds))} className="border border-white/10 px-3.5 py-2 rounded-lg text-sm hover:bg-white/[0.06] cursor-pointer">
              Restore
            </button>
          ) : (
            <>
              <select
                value=""
                onChange={(e) => e.target.value && updateStatus(Array.from(selectedIds), e.target.value as Status)}
                className={selectCls}
              >
                <option value="" className="text-[#111]">Mark as...</option>
                {STATUSES.map((s) => (
                  <option key={s.value} value={s.value} className="text-[#111]">{s.label}</option>
                ))}
              </select>
              <select
                value=""
                onChange={(e) => {
                  const v = e.target.value;
                  if (!v) return;
                  setFollowUp(Array.from(selectedIds), v === 'clear' ? null : addDays(Number(v)));
                }}
                className={selectCls}
              >
                <option value="" className="text-[#111]">Follow-up...</option>
                <option value="1" className="text-[#111]">Tomorrow</option>
                <option value="3" className="text-[#111]">In 3 days</option>
                <option value="7" className="text-[#111]">In 1 week</option>
                <option value="clear" className="text-[#111]">Clear</option>
              </select>
            </>
          )}
          <button onClick={() => copyText(uniqueEmails(selectedRows).join(', '), 'Emails copied')} className="border border-white/10 px-3.5 py-2 rounded-lg text-sm hover:bg-white/[0.06] cursor-pointer">
            Copy emails
          </button>
          <button onClick={() => { downloadCsv(selectedRows, 'leads-selected'); showToast(`Exported ${selectedRows.length} leads`); }} className="border border-white/10 px-3.5 py-2 rounded-lg text-sm hover:bg-white/[0.06] cursor-pointer">
            Export selected
          </button>
          <button onClick={() => askDelete(Array.from(selectedIds), inTrash)} className="border border-red-400/30 text-red-400 px-3.5 py-2 rounded-lg text-sm hover:bg-red-500/10 cursor-pointer">
            {inTrash ? 'Delete forever' : 'Move to trash'}
          </button>
          <button onClick={() => setSelectedIds(new Set())} className="ml-auto text-sm text-white/50 hover:text-white cursor-pointer">
            Clear selection
          </button>
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto border border-white/[0.08] rounded-2xl">
        <table className="w-full text-sm text-left">
          <thead className="bg-white/[0.03] text-white/50 text-xs">
            <tr>
              <th className="pl-5 pr-2 py-3.5 w-10">
                <input type="checkbox" checked={allOnPageSelected} onChange={toggleAllOnPage} className="accent-[#3372f1] cursor-pointer" aria-label="Select all on page" />
              </th>
              <th className="px-4 py-3.5 font-medium">Contact</th>
              <th className="px-4 py-3.5 font-medium">Subject</th>
              <th className="px-4 py-3.5 font-medium">Service</th>
              <th className="px-4 py-3.5 font-medium">Status</th>
              <th className="px-4 py-3.5 font-medium">Received</th>
              <th className="px-4 py-3.5 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && rows.length === 0 &&
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={i} className="border-t border-white/[0.06]">
                  <td colSpan={7} className="px-5 py-4"><div className="h-5 bg-white/[0.05] rounded animate-pulse" /></td>
                </tr>
              ))}

            {!loading && pageRows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-5 py-14 text-center text-white/40">
                  {inTrash ? 'Trash is empty. Deleted leads stay here for 30 days.' : isDueTab ? 'No follow-ups due. You are all caught up.' : hasFilters ? 'No leads match these filters.' : 'No leads yet.'}
                </td>
              </tr>
            )}

            {pageRows.map((r) => (
              <tr
                key={r.id}
                onClick={() => setOpenId(r.id)}
                className={`border-t border-white/[0.06] hover:bg-white/[0.03] cursor-pointer transition-colors ${selectedIds.has(r.id) ? 'bg-[#3372f1]/[0.06]' : ''}`}
              >
                <td className="pl-5 pr-2 py-4" onClick={(e) => e.stopPropagation()}>
                  <input type="checkbox" checked={selectedIds.has(r.id)} onChange={() => toggleOne(r.id)} className="accent-[#3372f1] cursor-pointer" aria-label="Select row" />
                </td>
                <td className="px-4 py-4">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 shrink-0 rounded-full bg-gradient-to-br from-[#60ccf1]/30 to-[#3372f1]/30 border border-white/10 flex items-center justify-center text-xs font-semibold">
                      {initials(r)}
                    </div>
                    <div className="min-w-0">
                      <p className="font-medium truncate">
                        {r.first_name} {r.last_name}
                        {r.notes && <span className="ml-2 text-[10px] text-amber-300" title="Has notes">● note</span>}
                      </p>
                      <p className="text-xs text-white/50 truncate">{r.email}</p>
                      {(() => {
                        const f = followState(r);
                        if (!f) return null;
                        const cls = f === 'overdue' ? 'text-red-300' : f === 'today' ? 'text-amber-300' : 'text-white/40';
                        return (
                          <p className={`text-[11px] mt-0.5 ${cls}`}>
                            Follow-up: {f === 'today' ? 'today' : fmtDay(r.follow_up_at!)}{f === 'overdue' ? ' (overdue)' : ''}
                          </p>
                        );
                      })()}
                    </div>
                  </div>
                </td>
                <td className="px-4 py-4 max-w-[240px]"><p className="truncate text-white/80">{r.subject || '-'}</p></td>
                <td className="px-4 py-4">
                  <span className="inline-block bg-white/[0.05] text-white/80 border border-white/10 rounded-full px-3 py-1 text-xs whitespace-nowrap">{r.service}</span>
                  <p className="text-[11px] text-white/40 mt-1 capitalize">via {sourceName(r)}</p>
                </td>
                <td className="px-4 py-4" onClick={(e) => e.stopPropagation()}>
                  {inTrash ? (
                    <span className={`inline-block rounded-full px-3 py-1 text-xs border ${statusMeta(r.status).cls}`}>{statusMeta(r.status).label}</span>
                  ) : (
                  <select
                    value={r.status}
                    onChange={(e) => updateStatus([r.id], e.target.value as Status)}
                    className={`rounded-full px-3 py-1 text-xs border outline-none cursor-pointer ${statusMeta(r.status).cls}`}
                  >
                    {STATUSES.map((s) => (
                      <option key={s.value} value={s.value} className="text-[#111] bg-white">{s.label}</option>
                    ))}
                  </select>
                  )}
                </td>
                <td className="px-4 py-4 whitespace-nowrap">
                  <p className="text-white/70">{timeAgo(r.created_at)}</p>
                  <p className="text-xs text-white/40">{formatDate(r.created_at)}</p>
                </td>
                <td className="px-4 py-4 text-right whitespace-nowrap">
                  <button onClick={(e) => { e.stopPropagation(); setOpenId(r.id); }} className="text-[#60ccf1] hover:underline text-xs mr-4 cursor-pointer">View</button>
                  {inTrash && (
                    <button onClick={(e) => { e.stopPropagation(); restoreLeads([r.id]); }} className="text-amber-300 hover:underline text-xs mr-4 cursor-pointer">Restore</button>
                  )}
                  <button onClick={(e) => { e.stopPropagation(); askDelete([r.id], inTrash); }} className="text-red-400 hover:text-red-300 text-xs cursor-pointer">{inTrash ? 'Delete forever' : 'Delete'}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex flex-wrap items-center justify-between gap-3 mt-4 text-sm text-white/50">
        <div className="flex items-center gap-3">
          <p>
            Showing {filtered.length === 0 ? 0 : (page - 1) * pageSize + 1}-{Math.min(page * pageSize, filtered.length)} of {filtered.length}
          </p>
          <select value={pageSize} onChange={(e) => setPageSize(Number(e.target.value))} className="bg-white/[0.04] border border-white/10 rounded-lg px-2 py-1.5 text-xs outline-none cursor-pointer">
            {PAGE_SIZES.map((n) => (
              <option key={n} value={n} className="text-[#111]">{n} / page</option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1} className="border border-white/10 px-3.5 py-2 rounded-lg hover:bg-white/[0.06] disabled:opacity-40 cursor-pointer">Previous</button>
          <span className="px-2">{page} / {totalPages}</span>
          <button onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages} className="border border-white/10 px-3.5 py-2 rounded-lg hover:bg-white/[0.06] disabled:opacity-40 cursor-pointer">Next</button>
        </div>
      </div>

      {/* Drawer */}
      {opened && (
        <div className="fixed inset-0 z-[60] flex justify-end">
          <div className="absolute inset-0 bg-black/70" onClick={() => setOpenId(null)} />
          <aside className="relative w-full max-w-md bg-[#0a0a0a] border-l border-white/10 p-6 overflow-y-auto">
            <div className="flex items-start justify-between mb-6">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-gradient-to-br from-[#60ccf1]/30 to-[#3372f1]/30 border border-white/10 flex items-center justify-center font-semibold">{initials(opened)}</div>
                <div>
                  <p className="font-semibold">{opened.first_name} {opened.last_name}</p>
                  <p className="text-xs text-white/50">{formatDate(opened.created_at)}</p>
                </div>
              </div>
              <button onClick={() => setOpenId(null)} className="text-white/50 hover:text-white text-xl leading-none cursor-pointer" aria-label="Close">&times;</button>
            </div>

            <div className="space-y-5 text-sm">
              <div>
                <p className="text-xs text-white/40 mb-2">Status</p>
                <div className="flex flex-wrap gap-2">
                  {STATUSES.map((s) => (
                    <button
                      key={s.value}
                      onClick={() => updateStatus([opened.id], s.value)}
                      className={`px-3 py-1.5 rounded-full text-xs border transition cursor-pointer ${opened.status === s.value ? s.cls : 'border-white/10 text-white/50 hover:bg-white/[0.06]'}`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              {!openedInTrash && (
                <div>
                  <p className="text-xs text-white/40 mb-2">Follow-up reminder</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="date"
                      value={opened.follow_up_at || ''}
                      min={localDate()}
                      onChange={(e) => setFollowUp([opened.id], e.target.value || null)}
                      className="bg-white/[0.04] border border-white/10 rounded-xl px-3 py-2 text-sm outline-none focus:border-[#60ccf1]/50 [color-scheme:dark]"
                    />
                    {([['Tomorrow', 1], ['3 days', 3], ['1 week', 7]] as const).map(([label, n]) => (
                      <button key={label} onClick={() => setFollowUp([opened.id], addDays(n))} className="border border-white/10 px-3 py-2 rounded-lg text-xs hover:bg-white/[0.06] cursor-pointer">
                        {label}
                      </button>
                    ))}
                    {opened.follow_up_at && (
                      <button onClick={() => setFollowUp([opened.id], null)} className="text-xs text-white/50 hover:text-white cursor-pointer">Clear</button>
                    )}
                  </div>
                  {followState(opened) === 'overdue' && <p className="text-xs text-red-300 mt-2">This follow-up is overdue.</p>}
                </div>
              )}

              <div>
                <p className="text-xs text-white/40 mb-1">Email</p>
                <div className="flex items-center gap-3">
                  <span className="break-all">{opened.email}</span>
                  <button onClick={() => copyText(opened.email, 'Email copied')} className="text-[#60ccf1] hover:underline text-xs shrink-0 cursor-pointer">Copy</button>
                </div>
              </div>

              {opened.phone && (
                <div><p className="text-xs text-white/40 mb-1">Phone</p><a href={`tel:${opened.phone}`} className="text-[#60ccf1] hover:underline">{opened.phone}</a></div>
              )}

              <div><p className="text-xs text-white/40 mb-1">Service</p><p>{opened.service}</p></div>
              <div><p className="text-xs text-white/40 mb-1">Subject</p><p>{opened.subject || '-'}</p></div>

              <div>
                <p className="text-xs text-white/40 mb-1">Message</p>
                <p className="whitespace-pre-wrap leading-relaxed text-white/80 bg-white/[0.03] border border-white/[0.08] rounded-xl p-4">{opened.message}</p>
              </div>

              <div>
                <p className="text-xs text-white/40 mb-1">Source</p>
                <div className="bg-white/[0.03] border border-white/[0.08] rounded-xl p-4 space-y-1.5 text-xs">
                  <p><span className="text-white/40">Source: </span><span className="capitalize">{sourceName(opened)}</span></p>
                  <p><span className="text-white/40">Channel: </span>{channelOf(opened.utm_source, opened.utm_medium)}</p>
                  {opened.utm_medium && opened.utm_medium !== 'none' && <p className="break-all"><span className="text-white/40">Medium: </span>{opened.utm_medium}</p>}
                  {opened.utm_campaign && <p className="break-all"><span className="text-white/40">Campaign: </span>{opened.utm_campaign}</p>}
                  {opened.utm_id && <p className="break-all"><span className="text-white/40">Campaign ID: </span>{opened.utm_id}</p>}
                  {opened.utm_term && <p className="break-all"><span className="text-white/40">Keyword: </span>{opened.utm_term}</p>}
                  {opened.utm_content && <p className="break-all"><span className="text-white/40">Content: </span>{opened.utm_content}</p>}
                  {opened.gclid && <p><span className="text-white/40">Google Ads click: </span>yes</p>}
                  {opened.landing_page && <p className="break-all"><span className="text-white/40">Landing page: </span>{opened.landing_page}</p>}
                  {opened.referrer && <p className="break-all"><span className="text-white/40">Referrer: </span>{opened.referrer}</p>}
                  {!opened.utm_source && !opened.gclid && !opened.fbclid && !opened.referrer && !opened.landing_page && (
                    <p className="text-white/40">Direct visit, or this lead came in before source tracking started.</p>
                  )}
                </div>
              </div>

              <div>
                <p className="text-xs text-white/40 mb-1">Internal notes</p>
                <textarea
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  rows={4}
                  maxLength={2000}
                  placeholder="Add private notes about this lead..."
                  className={`${inputCls} resize-none`}
                />
                <button
                  onClick={saveNotes}
                  disabled={notesDraft === (opened.notes || '')}
                  className="mt-2 bg-white text-[#080808] px-4 py-2 rounded-lg text-sm font-semibold hover:bg-white/90 disabled:opacity-40 cursor-pointer"
                >
                  Save notes
                </button>
              </div>

              <div>
                <p className="text-xs text-white/40 mb-2">History</p>
                {activity.length === 0 ? (
                  <p className="text-xs text-white/40">No activity yet. Replies, status changes and follow-ups will show here.</p>
                ) : (
                  <ul className="space-y-3 border-l border-white/10 pl-4">
                    {activity.map((a) => (
                      <li key={a.id} className="relative">
                        <span className="absolute -left-[21px] top-1.5 w-2 h-2 rounded-full bg-[#60ccf1]" />
                        <p className="text-xs text-white/80">{a.detail}</p>
                        <p className="text-[11px] text-white/40 mt-0.5">{formatDate(a.created_at)}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="flex gap-3 mt-8">
              {openedInTrash ? (
                <>
                  <button onClick={() => restoreLeads([opened.id])} className="flex-1 bg-white text-[#080808] py-2.5 rounded-xl text-sm font-semibold hover:bg-white/90 cursor-pointer">Restore lead</button>
                  <button onClick={() => askDelete([opened.id], true)} className="border border-red-400/30 text-red-400 px-4 py-2.5 rounded-xl text-sm hover:bg-red-500/10 cursor-pointer">Delete forever</button>
                </>
              ) : (
                <>
                  {onReply && (
                    <button onClick={() => onReply(opened.id)} className="flex-1 bg-white text-[#080808] py-2.5 rounded-xl text-sm font-semibold hover:bg-white/90 cursor-pointer">Reply template</button>
                  )}
                  <button onClick={() => copyText(opened.email, 'Email copied')} className="flex-1 border border-white/10 py-2.5 rounded-xl text-sm hover:bg-white/[0.06] cursor-pointer">Copy email</button>
                  <button onClick={() => askDelete([opened.id])} className="border border-red-400/30 text-red-400 px-4 py-2.5 rounded-xl text-sm hover:bg-red-500/10 cursor-pointer">Trash</button>
                </>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Delete confirm */}
      {deleteIds && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center px-4">
          <div className="absolute inset-0 bg-black/80" onClick={() => { setDeleteIds(null); setDeleteForever(false); }} />
          <div className="relative w-full max-w-sm bg-[#0a0a0a] border border-white/10 rounded-2xl p-6">
            <h3 className="font-semibold text-lg">
              {deleteForever ? 'Delete' : 'Move'} {deleteIds.length > 1 ? `${deleteIds.length} leads` : 'this lead'} {deleteForever ? 'forever?' : 'to trash?'}
            </h3>
            <p className="text-sm text-white/60 mt-2">
              {deleteForever
                ? "This can't be undone."
                : 'You can undo this right after, or restore it from the Trash tab within 30 days.'}
            </p>
            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => { setDeleteIds(null); setDeleteForever(false); }} className="border border-white/10 px-4 py-2 rounded-lg text-sm hover:bg-white/[0.06] cursor-pointer">Cancel</button>
              <button onClick={confirmDelete} className="bg-red-500 hover:bg-red-600 px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer">{deleteForever ? 'Delete forever' : 'Move to trash'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
