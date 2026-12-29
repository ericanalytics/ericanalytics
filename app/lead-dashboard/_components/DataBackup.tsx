'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Card, formatDate, selectCls } from './shared';

type Backup = { id: string; created_at: string; kind: 'auto' | 'manual'; lead_count: number };
type Config = { auto_enabled: boolean; keep_count: number };
type ImportResult = { total: number; added: number; updated: number; skipped: number; invalid: number };

const KEEP_OPTIONS = [7, 14, 30, 60, 90];

function summary(r: ImportResult) {
  const parts = [`${r.added} added`];
  if (r.updated) parts.push(`${r.updated} updated`);
  if (r.skipped) parts.push(`${r.skipped} already existed`);
  if (r.invalid) parts.push(`${r.invalid} invalid skipped`);
  return parts.join(', ');
}

export default function DataBackup({
  totalLeads,
  onDataChanged,
  showToast,
}: {
  totalLeads: number;
  onDataChanged: () => void;
  showToast: (m: string) => void;
}) {
  // ---------- Import ----------
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ name: string; content: string; format: 'json' | 'csv' } | null>(null);
  const [mode, setMode] = useState<'skip' | 'overwrite'>('skip');
  const [importing, setImporting] = useState(false);
  const [importMsg, setImportMsg] = useState('');
  const [importErr, setImportErr] = useState('');
  const [dragOver, setDragOver] = useState(false);

  const pickFile = async (f: File | undefined | null) => {
    setImportMsg('');
    setImportErr('');
    if (!f) return;
    const ext = f.name.toLowerCase().endsWith('.csv') ? 'csv' : f.name.toLowerCase().endsWith('.json') ? 'json' : null;
    if (!ext) {
      setFile(null);
      setImportErr('Please choose a .json or .csv file.');
      return;
    }
    if (f.size > 8_000_000) {
      setFile(null);
      setImportErr('File is too large (max 8 MB).');
      return;
    }
    setFile({ name: f.name, content: await f.text(), format: ext });
  };

  const runImport = async () => {
    if (!file) return;
    setImporting(true);
    setImportErr('');
    setImportMsg('');
    try {
      const res = await fetch('/api/admin/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ format: file.format, content: file.content, mode }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setImportErr(json.error || 'Import failed');
        return;
      }
      setImportMsg(`Import done: ${summary(json.result)}.`);
      showToast('Import complete');
      setFile(null);
      if (fileRef.current) fileRef.current.value = '';
      onDataChanged();
    } finally {
      setImporting(false);
    }
  };

  // ---------- Backups ----------
  const [backups, setBackups] = useState<Backup[]>([]);
  const [config, setConfig] = useState<Config>({ auto_enabled: true, keep_count: 30 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [restoreId, setRestoreId] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [restoreMode, setRestoreMode] = useState<'skip' | 'overwrite'>('skip');
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const loadBackups = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/backup');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not load backups');
      setBackups(json.data);
      setConfig(json.config);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load backups');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBackups();
  }, [loadBackups]);

  const saveConfig = async (patch: Partial<Config>) => {
    const prev = config;
    setConfig({ ...config, ...patch });
    const res = await fetch('/api/admin/backup', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      setConfig(prev);
      showToast('Could not save backup settings');
    } else showToast('Backup settings saved');
  };

  const backupNow = async () => {
    setCreating(true);
    try {
      const res = await fetch('/api/admin/backup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) return showToast(json.error || 'Backup failed');
      showToast('Backup created');
      loadBackups();
    } finally {
      setCreating(false);
    }
  };

  const confirmRestore = async () => {
    if (!restoreId) return;
    setRestoring(true);
    try {
      const res = await fetch('/api/admin/backup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'restore', id: restoreId, mode: restoreMode }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) return showToast(json.error || 'Restore failed');
      showToast(`Restored: ${summary(json.result)}`);
      onDataChanged();
    } finally {
      setRestoring(false);
      setRestoreId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteId) return;
    const res = await fetch('/api/admin/backup', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: deleteId }),
    });
    if (res.ok) {
      setBackups((b) => b.filter((x) => x.id !== deleteId));
      showToast('Backup deleted');
    } else showToast('Could not delete backup');
    setDeleteId(null);
  };

  const lastAuto = backups.find((b) => b.kind === 'auto');

  return (
    <div className="grid xl:grid-cols-2 gap-4 items-start">
      {/* Export */}
      <Card className="p-6 space-y-4">
        <div>
          <h2 className="font-semibold">Export data</h2>
          <p className="text-sm text-white/50 mt-1">Download all {totalLeads} leads, including status and notes.</p>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <a href="/api/admin/export?format=json" className="block rounded-xl border border-white/10 hover:bg-white/[0.05] transition p-4">
            <p className="font-medium text-sm">JSON (full backup)</p>
            <p className="text-xs text-white/50 mt-1">Best for restoring later. Keeps every field.</p>
          </a>
          <a href="/api/admin/export" className="block rounded-xl border border-white/10 hover:bg-white/[0.05] transition p-4">
            <p className="font-medium text-sm">CSV (Excel / Sheets)</p>
            <p className="text-xs text-white/50 mt-1">Opens in Excel or Google Sheets. Can be imported back too.</p>
          </a>
        </div>
      </Card>

      {/* Import */}
      <Card className="p-6 space-y-4">
        <div>
          <h2 className="font-semibold">Import data</h2>
          <p className="text-sm text-white/50 mt-1">Upload a .json or .csv file exported from this dashboard.</p>
        </div>

        <div
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => { e.preventDefault(); setDragOver(false); pickFile(e.dataTransfer.files?.[0]); }}
          onClick={() => fileRef.current?.click()}
          className={`rounded-xl border border-dashed px-4 py-8 text-center cursor-pointer transition ${dragOver ? 'border-[#60ccf1] bg-[#60ccf1]/5' : 'border-white/15 hover:bg-white/[0.03]'}`}
        >
          <p className="text-sm">{file ? file.name : 'Click to choose a file or drop it here'}</p>
          <p className="text-xs text-white/40 mt-1">JSON or CSV, up to 8 MB</p>
          <input ref={fileRef} type="file" accept=".json,.csv,application/json,text/csv" className="hidden" onChange={(e) => pickFile(e.target.files?.[0])} />
        </div>

        <div>
          <p className="text-xs text-white/40 mb-2">If a lead already exists</p>
          <div className="flex flex-wrap gap-2">
            {([
              ['skip', 'Skip it (safe)'],
              ['overwrite', 'Overwrite with file data'],
            ] as const).map(([v, label]) => (
              <button
                key={v}
                onClick={() => setMode(v)}
                className={`px-3.5 py-2 rounded-xl text-sm border transition cursor-pointer ${mode === v ? 'bg-white text-[#080808] border-white font-semibold' : 'border-white/10 text-white/70 hover:bg-white/[0.06]'}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {importErr && <p className="text-sm text-red-400">{importErr}</p>}
        {importMsg && <p className="text-sm text-emerald-400">{importMsg}</p>}

        <button onClick={runImport} disabled={!file || importing} className="bg-white text-[#080808] px-5 py-2.5 rounded-xl text-sm font-semibold hover:bg-white/90 disabled:opacity-40 cursor-pointer">
          {importing ? 'Importing...' : 'Import leads'}
        </button>
      </Card>

      {/* Backups */}
      <Card className="p-6 space-y-5 xl:col-span-2">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold">Backups</h2>
            <p className="text-sm text-white/50 mt-1">
              {lastAuto ? `Last automatic backup: ${formatDate(lastAuto.created_at)}` : 'No automatic backup yet.'}
            </p>
          </div>
          <button onClick={backupNow} disabled={creating || !!error} className="bg-white text-[#080808] px-5 py-2.5 rounded-xl text-sm font-semibold hover:bg-white/90 disabled:opacity-40 cursor-pointer">
            {creating ? 'Backing up...' : 'Backup now'}
          </button>
        </div>

        {loading ? (
          <div className="h-32 bg-white/[0.03] rounded-xl animate-pulse" />
        ) : error ? (
          <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-300">
            {error}
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-x-8 gap-y-4 rounded-xl border border-white/[0.08] px-4 py-3.5">
              <label className="flex items-center gap-3 cursor-pointer text-sm">
                <input
                  type="checkbox"
                  checked={config.auto_enabled}
                  onChange={(e) => saveConfig({ auto_enabled: e.target.checked })}
                  className="accent-[#3372f1] w-4 h-4 cursor-pointer"
                />
                Daily automatic backup
              </label>
              <label className="flex items-center gap-3 text-sm">
                <span className="text-white/60">Keep last</span>
                <select value={config.keep_count} onChange={(e) => saveConfig({ keep_count: Number(e.target.value) })} className={selectCls}>
                  {KEEP_OPTIONS.map((n) => (
                    <option key={n} value={n} className="text-[#111]">{n} backups</option>
                  ))}
                </select>
              </label>
            </div>

            <div className="overflow-x-auto border border-white/[0.08] rounded-xl">
              <table className="w-full text-sm text-left">
                <thead className="bg-white/[0.03] text-white/50 text-xs">
                  <tr>
                    <th className="px-4 py-3 font-medium">Created</th>
                    <th className="px-4 py-3 font-medium">Type</th>
                    <th className="px-4 py-3 font-medium">Leads</th>
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {backups.length === 0 && (
                    <tr><td colSpan={4} className="px-4 py-10 text-center text-white/40">No backups yet. Click &quot;Backup now&quot; to create the first one.</td></tr>
                  )}
                  {backups.map((b) => (
                    <tr key={b.id} className="border-t border-white/[0.06]">
                      <td className="px-4 py-3.5 whitespace-nowrap">{formatDate(b.created_at)}</td>
                      <td className="px-4 py-3.5">
                        <span className={`px-2.5 py-0.5 rounded-full text-xs border ${b.kind === 'auto' ? 'bg-[#60ccf1]/15 text-[#60ccf1] border-[#60ccf1]/30' : 'bg-white/[0.05] text-white/70 border-white/10'}`}>
                          {b.kind === 'auto' ? 'Automatic' : 'Manual'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-white/80">{b.lead_count}</td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <a href={`/api/admin/backup?id=${b.id}`} className="text-[#60ccf1] hover:underline text-xs mr-4">Download</a>
                        <button onClick={() => setRestoreId(b.id)} className="text-amber-300 hover:underline text-xs mr-4 cursor-pointer">Restore</button>
                        <button onClick={() => setDeleteId(b.id)} className="text-red-400 hover:text-red-300 text-xs cursor-pointer">Delete</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="text-xs text-white/40 leading-relaxed">
              The backup runs every night around 3:00 AM IST through the scheduled job in <code className="text-white/60">vercel.json</code> (needs <code className="text-white/60">CRON_SECRET</code> in your environment variables). As a safety net, opening this dashboard also creates a backup if the last automatic one is older than 24 hours. Restoring adds missing leads back and never deletes existing ones.
            </p>
          </>
        )}
      </Card>

      {/* Restore confirm */}
      {restoreId && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center px-4">
          <div className="absolute inset-0 bg-black/80" onClick={() => !restoring && setRestoreId(null)} />
          <div className="relative w-full max-w-sm bg-[#0a0a0a] border border-white/10 rounded-2xl p-6">
            <h3 className="font-semibold text-lg">Restore this backup?</h3>
            <p className="text-sm text-white/60 mt-2">Leads missing from your dashboard will be added back. Nothing is deleted.</p>
            <label className="flex items-center gap-3 mt-4 text-sm cursor-pointer">
              <input type="checkbox" checked={restoreMode === 'overwrite'} onChange={(e) => setRestoreMode(e.target.checked ? 'overwrite' : 'skip')} className="accent-[#3372f1] cursor-pointer" />
              Also overwrite leads that changed since this backup
            </label>
            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setRestoreId(null)} disabled={restoring} className="border border-white/10 px-4 py-2 rounded-lg text-sm hover:bg-white/[0.06] cursor-pointer">Cancel</button>
              <button onClick={confirmRestore} disabled={restoring} className="bg-white text-[#080808] px-4 py-2 rounded-lg text-sm font-semibold hover:bg-white/90 disabled:opacity-60 cursor-pointer">
                {restoring ? 'Restoring...' : 'Restore'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirm */}
      {deleteId && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center px-4">
          <div className="absolute inset-0 bg-black/80" onClick={() => setDeleteId(null)} />
          <div className="relative w-full max-w-sm bg-[#0a0a0a] border border-white/10 rounded-2xl p-6">
            <h3 className="font-semibold text-lg">Delete this backup?</h3>
            <p className="text-sm text-white/60 mt-2">This can&apos;t be undone. Your leads are not affected.</p>
            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setDeleteId(null)} className="border border-white/10 px-4 py-2 rounded-lg text-sm hover:bg-white/[0.06] cursor-pointer">Cancel</button>
              <button onClick={confirmDelete} className="bg-red-500 hover:bg-red-600 px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer">Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

