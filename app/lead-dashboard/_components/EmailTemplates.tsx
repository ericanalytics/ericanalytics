'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Card, Field, inputCls, selectCls, type Submission } from './shared';

type Template = { id: string; title: string; subject: string; body: string; builtin?: boolean };

const SIGN = 'Regards,\nEric Analytics';

const BUILTIN: Template[] = [
  {
    id: 'b-thanks',
    title: 'Thanks for your enquiry',
    subject: 'Re: {{subject}}',
    body: `Hi {{first_name}},\n\nThanks for reaching out to Eric Analytics about {{service}}. We have received your message and will review the details today.\n\nWe will get back to you within 24 hours with the next steps.\n\n${SIGN}`,
    builtin: true,
  },
  {
    id: 'b-details',
    title: 'Ask for more details',
    subject: 'A few quick questions about {{service}}',
    body: `Hi {{first_name}},\n\nThanks for your enquiry about {{service}}. To give you an accurate plan and quote, could you share a few details?\n\n1. Your website URL and platform (Shopify, WordPress, custom, etc.)\n2. Which ad platforms you run (Google Ads, Meta, others)\n3. What you track today, and what is not working\n4. Read-only access to GTM / GA4 if you are comfortable sharing it\n\nOnce I have these, I can come back with a clear scope.\n\n${SIGN}`,
    builtin: true,
  },
  {
    id: 'b-call',
    title: 'Schedule a call',
    subject: "Let's schedule a quick call",
    body: `Hi {{first_name}},\n\nThanks for your interest in {{service}}. I would like to understand your setup and goals on a short 20 minute call.\n\nPlease share 2 or 3 time slots that suit you this week, along with your time zone, and I will confirm one.\n\n${SIGN}`,
    builtin: true,
  },
  {
    id: 'b-proposal',
    title: 'Proposal sent',
    subject: 'Proposal for {{service}}',
    body: `Hi {{first_name}},\n\nAs discussed, I have attached the proposal for {{service}}. It covers the scope, timeline and pricing.\n\nPlease go through it and let me know if you have any questions or want to change anything. Happy to jump on a call to walk through it.\n\n${SIGN}`,
    builtin: true,
  },
  {
    id: 'b-followup',
    title: 'Follow-up (no reply)',
    subject: 'Following up: {{service}}',
    body: `Hi {{first_name}},\n\nJust following up on my earlier message about {{service}}. I know things get busy, so no pressure.\n\nIf you are still interested, reply here and we can pick up from where we left off. If the timing is not right, just let me know and I will check back later.\n\n${SIGN}`,
    builtin: true,
  },
  {
    id: 'b-notfit',
    title: 'Not a fit right now',
    subject: 'Re: {{subject}}',
    body: `Hi {{first_name}},\n\nThank you for thinking of Eric Analytics. After going through your request, I do not think we are the right fit for this project at the moment.\n\nI wish you the best with it, and feel free to get in touch again if your needs change.\n\n${SIGN}`,
    builtin: true,
  },
];

const VARS = ['first_name', 'last_name', 'email', 'service', 'subject'] as const;

function fill(text: string, lead: Submission | null) {
  const map: Record<string, string> = {
    first_name: lead?.first_name || '[Name]',
    last_name: lead?.last_name || '',
    email: lead?.email || '[Email]',
    service: lead?.service || '[Service]',
    subject: lead?.subject || lead?.service || '[Subject]',
  };
  return text
    .replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k: string) => (k in map ? map[k] : `{{${k}}}`))
    .replace(/[ \t]+\n/g, '\n');
}

export default function EmailTemplates({
  rows,
  initialLeadId,
  showToast,
  onChanged,
}: {
  rows: Submission[];
  initialLeadId?: string | null;
  showToast: (m: string) => void;
  onChanged?: () => void;
}) {
  const [custom, setCustom] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [leadId, setLeadId] = useState(initialLeadId || '');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Template | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteTpl, setDeleteTpl] = useState<Template | null>(null);

  useEffect(() => {
    if (initialLeadId) setLeadId(initialLeadId);
  }, [initialLeadId]);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/templates');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not load templates');
      setCustom(json.data);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load templates');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const lead = useMemo(() => rows.find((r) => r.id === leadId) || null, [rows, leadId]);
  const recentLeads = useMemo(() => rows.slice(0, 100), [rows]);

  const all = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = [...custom, ...BUILTIN];
    return q ? list.filter((t) => `${t.title} ${t.subject} ${t.body}`.toLowerCase().includes(q)) : list;
  }, [custom, search]);

  const copy = async (text: string, msg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(msg);
    } catch {
      showToast('Could not copy');
    }
  };

  // mailto: only works when a default mail app is set, so we use Gmail and Outlook web links instead
  const gmailUrl = (t: Template) =>
    `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(lead?.email || '')}&su=${encodeURIComponent(fill(t.subject, lead))}&body=${encodeURIComponent(fill(t.body, lead))}`;

  const outlookUrl = (t: Template) =>
    `https://outlook.office.com/mail/deeplink/compose?to=${encodeURIComponent(lead?.email || '')}&subject=${encodeURIComponent(fill(t.subject, lead))}&body=${encodeURIComponent(fill(t.body, lead))}`;

  // Reply history: when a lead is selected, every copy / Gmail / Outlook click is logged in that lead's history
  const logReply = async (t: Template, kind: 'reply' | 'template', via: string) => {
    if (!lead) return;
    const res = await fetch('/api/admin/activity', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        leadId: lead.id,
        kind,
        detail: kind === 'reply' ? `Replied via ${via}: ${t.title}` : `Template copied: ${t.title}`,
      }),
    }).catch(() => null);
    if (res?.ok) {
      const j = await res.json().catch(() => ({}));
      if (j.statusChanged) showToast('Lead marked as Contacted');
      onChanged?.();
    }
  };

  // ---------- AI email summary ----------
  const [aiOpen, setAiOpen] = useState(false);
  const [aiText, setAiText] = useState('');
  const [aiLang, setAiLang] = useState<'hinglish' | 'english'>('hinglish');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiResult, setAiResult] = useState('');
  const [aiError, setAiError] = useState('');

  const summarize = async () => {
    setAiBusy(true);
    setAiError('');
    setAiResult('');
    try {
      const res = await fetch('/api/admin/summarize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: aiText, language: aiLang }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) setAiError(j.error || 'Could not summarize');
      else setAiResult(j.summary);
    } finally {
      setAiBusy(false);
    }
  };

  const saveSummaryToNotes = async () => {
    if (!lead || !aiResult) return;
    const notes = `${lead.notes ? lead.notes + '\n\n' : ''}[AI summary]\n${aiResult}`.slice(0, 2000);
    const res = await fetch('/api/admin/submissions', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: lead.id, notes }),
    });
    if (res.ok) {
      showToast('Summary saved to lead notes');
      onChanged?.();
    } else showToast('Could not save to notes');
  };

  const startNew = () => {
    setIsNew(true);
    setEditing({ id: '', title: '', subject: '', body: `Hi {{first_name}},\n\n\n\n${SIGN}` });
  };

  const startEdit = (t: Template) => {
    // Editing a built-in template creates a copy of it
    setIsNew(!!t.builtin);
    setEditing(t.builtin ? { ...t, id: '', title: `${t.title} (copy)`, builtin: false } : t);
  };

  const save = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      const res = await fetch('/api/admin/templates', {
        method: isNew ? 'POST' : 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editing),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) return showToast(json.error || 'Could not save template');
      showToast('Template saved');
      setEditing(null);
      load();
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!deleteTpl) return;
    const res = await fetch('/api/admin/templates', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: deleteTpl.id }),
    });
    if (res.ok) {
      setCustom((c) => c.filter((x) => x.id !== deleteTpl.id));
      showToast('Template deleted');
    } else showToast('Could not delete template');
    setDeleteTpl(null);
  };

  return (
    <div>
      <Card className="mb-5">
        <button onClick={() => setAiOpen((o) => !o)} className="w-full flex items-center justify-between px-5 py-4 text-left cursor-pointer">
          <span>
            <span className="text-sm font-semibold">AI email summary</span>
            <span className="block text-xs text-white/40 mt-0.5">Paste a long email and get the short version, key points and next step.</span>
          </span>
          <span className="text-white/50 text-lg">{aiOpen ? '−' : '+'}</span>
        </button>

        {aiOpen && (
          <div className="px-5 pb-5 space-y-3 border-t border-white/[0.06] pt-4">
            <textarea
              value={aiText}
              onChange={(e) => setAiText(e.target.value)}
              rows={7}
              placeholder="Paste the full email here..."
              className={`${inputCls} resize-y`}
            />
            <div className="flex flex-wrap items-center gap-3">
              <select value={aiLang} onChange={(e) => setAiLang(e.target.value as 'hinglish' | 'english')} className={selectCls}>
                <option value="hinglish" className="text-[#111]">Hinglish</option>
                <option value="english" className="text-[#111]">English</option>
              </select>
              <button onClick={summarize} disabled={aiBusy || aiText.trim().length < 20} className="bg-white text-[#080808] px-5 py-2.5 rounded-xl text-sm font-semibold hover:bg-white/90 disabled:opacity-40 cursor-pointer">
                {aiBusy ? 'Summarizing...' : 'Summarize'}
              </button>
              {aiText && !aiBusy && (
                <button onClick={() => { setAiText(''); setAiResult(''); setAiError(''); }} className="text-sm text-white/50 hover:text-white cursor-pointer">Clear</button>
              )}
            </div>
            {aiError && <p className="text-sm text-red-400">{aiError}</p>}
            {aiResult && (
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4">
                <p className="text-sm whitespace-pre-wrap leading-relaxed text-white/85">{aiResult}</p>
                <div className="flex flex-wrap gap-2 mt-4">
                  <button onClick={() => copy(aiResult, 'Summary copied')} className="border border-white/10 px-3.5 py-2 rounded-lg text-sm hover:bg-white/[0.06] cursor-pointer">Copy summary</button>
                  {lead && (
                    <button onClick={saveSummaryToNotes} className="border border-white/10 px-3.5 py-2 rounded-lg text-sm hover:bg-white/[0.06] cursor-pointer">
                      Save to {lead.first_name}&apos;s notes
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </Card>

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4">
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search templates..."
            className="bg-white/[0.04] border border-white/10 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-[#60ccf1]/50 w-full sm:w-64"
          />
          <select value={leadId} onChange={(e) => setLeadId(e.target.value)} className={`${selectCls} max-w-full sm:max-w-xs`}>
            <option value="" className="text-[#111]">Fill for lead: none</option>
            {recentLeads.map((r) => (
              <option key={r.id} value={r.id} className="text-[#111]">
                {r.first_name} {r.last_name} - {r.service}
              </option>
            ))}
          </select>
        </div>
        <button onClick={startNew} className="bg-white text-[#080808] px-4 py-2.5 rounded-xl text-sm font-semibold hover:bg-white/90 transition cursor-pointer self-start lg:self-auto">
          + New template
        </button>
      </div>

      <p className="text-xs text-white/40 mb-4">
        Pick a lead to auto-fill name and service. Variables you can use: {VARS.map((v) => `{{${v}}}`).join('  ')}
      </p>

      {error && (
        <div className="mb-4 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-200">
          {error} Built-in templates below still work.
        </div>
      )}

      {loading ? (
        <div className="h-48 bg-white/[0.03] rounded-2xl animate-pulse" />
      ) : (
        <div className="grid md:grid-cols-2 2xl:grid-cols-3 gap-4">
          {all.length === 0 && <p className="text-sm text-white/40 col-span-full py-10 text-center">No templates match your search.</p>}
          {all.map((t) => (
            <Card key={t.id} className="p-5 flex flex-col">
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-semibold leading-snug">{t.title}</h3>
                <span className={`shrink-0 text-[10px] px-2 py-0.5 rounded-full border ${t.builtin ? 'border-white/10 text-white/40' : 'border-[#60ccf1]/30 text-[#60ccf1] bg-[#60ccf1]/10'}`}>
                  {t.builtin ? 'Built-in' : 'Custom'}
                </span>
              </div>
              {t.subject && <p className="text-xs text-white/50 mt-1.5 truncate">Subject: {fill(t.subject, lead)}</p>}
              <p className="text-sm text-white/70 mt-3 whitespace-pre-wrap leading-relaxed line-clamp-6 flex-1">{fill(t.body, lead)}</p>

              <div className="flex flex-wrap items-center gap-2 mt-5">
                <button onClick={() => { copy(fill(t.body, lead), 'Message copied'); logReply(t, 'template', 'copy'); }} className="bg-white text-[#080808] px-4 py-2 rounded-lg text-sm font-semibold hover:bg-white/90 cursor-pointer">
                  Copy message
                </button>
                {t.subject && (
                  <button onClick={() => copy(fill(t.subject, lead), 'Subject copied')} className="border border-white/10 px-3.5 py-2 rounded-lg text-sm hover:bg-white/[0.06] cursor-pointer">
                    Copy subject
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 mt-2">
                {lead ? (
                  <>
                    <a href={gmailUrl(t)} target="_blank" rel="noopener noreferrer" onClick={() => logReply(t, 'reply', 'Gmail')} className="border border-white/10 px-3.5 py-2 rounded-lg text-sm hover:bg-white/[0.06]">
                      Reply in Gmail
                    </a>
                    <a href={outlookUrl(t)} target="_blank" rel="noopener noreferrer" onClick={() => logReply(t, 'reply', 'Outlook')} className="border border-white/10 px-3.5 py-2 rounded-lg text-sm hover:bg-white/[0.06]">
                      Reply in Outlook
                    </a>
                  </>
                ) : (
                  <span className="text-xs text-white/40">Select a lead above to reply in Gmail or Outlook</span>
                )}
                <span className="ml-auto flex items-center gap-3">
                  <button onClick={() => startEdit(t)} className="text-xs text-[#60ccf1] hover:underline cursor-pointer">{t.builtin ? 'Duplicate' : 'Edit'}</button>
                  {!t.builtin && <button onClick={() => setDeleteTpl(t)} className="text-xs text-red-400 hover:text-red-300 cursor-pointer">Delete</button>}
                </span>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Editor */}
      {editing && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center px-4 py-6">
          <div className="absolute inset-0 bg-black/80" onClick={() => !saving && setEditing(null)} />
          <div className="relative w-full max-w-xl max-h-full overflow-y-auto bg-[#0a0a0a] border border-white/10 rounded-2xl p-6 space-y-4">
            <h3 className="font-semibold text-lg">{isNew ? 'New template' : 'Edit template'}</h3>
            <Field label="Title">
              <input value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} maxLength={100} placeholder="e.g. Pricing reply" className={inputCls} />
            </Field>
            <Field label="Subject" hint="Optional">
              <input value={editing.subject} onChange={(e) => setEditing({ ...editing, subject: e.target.value })} maxLength={200} className={inputCls} />
            </Field>
            <Field label="Message" hint={`Use ${VARS.map((v) => `{{${v}}}`).join(', ')}`}>
              <textarea value={editing.body} onChange={(e) => setEditing({ ...editing, body: e.target.value })} rows={10} maxLength={5000} className={`${inputCls} resize-y`} />
            </Field>
            <div className="flex justify-end gap-3 pt-2">
              <button onClick={() => setEditing(null)} disabled={saving} className="border border-white/10 px-4 py-2 rounded-lg text-sm hover:bg-white/[0.06] cursor-pointer">Cancel</button>
              <button onClick={save} disabled={saving || !editing.title.trim() || !editing.body.trim()} className="bg-white text-[#080808] px-5 py-2 rounded-lg text-sm font-semibold hover:bg-white/90 disabled:opacity-40 cursor-pointer">
                {saving ? 'Saving...' : 'Save template'}
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteTpl && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center px-4">
          <div className="absolute inset-0 bg-black/80" onClick={() => setDeleteTpl(null)} />
          <div className="relative w-full max-w-sm bg-[#0a0a0a] border border-white/10 rounded-2xl p-6">
            <h3 className="font-semibold text-lg">Delete &quot;{deleteTpl.title}&quot;?</h3>
            <p className="text-sm text-white/60 mt-2">This can&apos;t be undone.</p>
            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setDeleteTpl(null)} className="border border-white/10 px-4 py-2 rounded-lg text-sm hover:bg-white/[0.06] cursor-pointer">Cancel</button>
              <button onClick={remove} className="bg-red-500 hover:bg-red-600 px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer">Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
