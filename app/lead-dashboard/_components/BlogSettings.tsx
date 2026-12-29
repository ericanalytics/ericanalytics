'use client';

import { useEffect, useMemo, useState } from 'react';
import type { BlogSettings as Settings } from '../../../lib/blogSettings';
import { Card, Field, inputCls, selectCls } from './shared';
import MediaLibrary from './MediaLibrary';

function Counter({ value, max }: { value: number; max: number }) {
  return <span className={`text-xs ${value > max ? 'text-amber-300' : 'text-white/40'}`}>{value}/{max}</span>;
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-start justify-between gap-4 cursor-pointer py-1">
      <span>
        <span className="text-sm font-medium block">{label}</span>
        {hint && <span className="text-xs text-white/45 block mt-0.5">{hint}</span>}
      </span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1 w-4 h-4 accent-[#3372f1] shrink-0" />
    </label>
  );
}

export default function BlogSettings({ showToast }: { showToast: (m: string) => void }) {
  const [saved, setSaved] = useState<Settings | null>(null);
  const [v, setV] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [pickImage, setPickImage] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/admin/blog/settings');
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.error || 'Could not load settings');
        setSaved(json.data);
        setV(json.data);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not load settings');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const dirty = useMemo(() => !!v && !!saved && JSON.stringify(v) !== JSON.stringify(saved), [v, saved]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  if (loading) return <div className="h-64 bg-white/[0.03] rounded-2xl animate-pulse" />;

  if (error || !v || !saved) {
    return (
      <Card className="p-6">
        <p className="text-red-400 text-sm">{error || 'Could not load settings'}</p>
        <p className="text-xs text-white/50 mt-2">
          Run <code className="text-white/80">supabase-blog-settings.sql</code> in the Supabase SQL Editor, then refresh this page.
        </p>
      </Card>
    );
  }

  const set = <K extends keyof Settings>(k: K, val: Settings[K]) => setV({ ...v, [k]: val });

  const save = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/admin/blog/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(v),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) return showToast(json.error || 'Could not save');
      setSaved(v);
      showToast('Blog page settings saved');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid xl:grid-cols-5 gap-4 items-start">
      <div className="xl:col-span-3 space-y-4">
        <Card className="p-6 space-y-5">
          <div>
            <h2 className="font-semibold">Blog page content</h2>
            <p className="text-sm text-white/50 mt-1">The text at the top of <span className="text-white/80">/blog</span>.</p>
          </div>
          <Field label="Small label above the heading" hint="Leave empty to hide it.">
            <input value={v.hero_eyebrow} onChange={(e) => set('hero_eyebrow', e.target.value)} maxLength={80} className={inputCls} />
          </Field>
          <Field label="Heading">
            <input value={v.hero_heading} onChange={(e) => set('hero_heading', e.target.value)} maxLength={160} className={inputCls} />
          </Field>
          <Field label="Sub heading" hint="Leave empty to hide it.">
            <textarea value={v.hero_subheading} onChange={(e) => set('hero_subheading', e.target.value)} rows={2} maxLength={400} className={`${inputCls} resize-none`} />
          </Field>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Empty state title" hint="Shown when there are no posts yet.">
              <input value={v.empty_title} onChange={(e) => set('empty_title', e.target.value)} maxLength={120} className={inputCls} />
            </Field>
            <Field label="Empty state text">
              <input value={v.empty_text} onChange={(e) => set('empty_text', e.target.value)} maxLength={300} className={inputCls} />
            </Field>
          </div>
        </Card>

        <Card className="p-6 space-y-5">
          <div>
            <h2 className="font-semibold">Search results (SEO)</h2>
            <p className="text-sm text-white/50 mt-1">The title and description Google shows for the blog page.</p>
          </div>
          <Field label="SEO title" hint="Aim for 50 to 60 characters." right={<Counter value={v.meta_title.length} max={60} />}>
            <input value={v.meta_title} onChange={(e) => set('meta_title', e.target.value)} maxLength={200} className={inputCls} />
          </Field>
          <Field label="Meta description" hint="Aim for 120 to 160 characters." right={<Counter value={v.meta_description.length} max={160} />}>
            <textarea value={v.meta_description} onChange={(e) => set('meta_description', e.target.value)} rows={3} maxLength={500} className={`${inputCls} resize-none`} />
          </Field>
          <Field label="Social share image" hint="Used when /blog is shared on LinkedIn, Facebook, WhatsApp or X. Empty = site default image.">
            {v.og_image ? (
              <div className="flex items-center gap-3">
                <img src={v.og_image} alt="" className="w-24 h-14 rounded-lg object-cover border border-white/10" />
                <button onClick={() => setPickImage(true)} className="text-sm text-[#60ccf1] hover:underline cursor-pointer">Replace</button>
                <button onClick={() => set('og_image', '')} className="text-sm text-red-400 hover:text-red-300 cursor-pointer">Remove</button>
              </div>
            ) : (
              <button onClick={() => setPickImage(true)} className="border border-white/10 px-3.5 py-2 rounded-lg text-sm hover:bg-white/[0.06] cursor-pointer">Choose image</button>
            )}
          </Field>
          <Toggle label="Hide the blog page from search engines (noindex)" checked={v.noindex} onChange={(x) => set('noindex', x)} />
        </Card>

      </div>

      <div className="xl:col-span-2 space-y-4 xl:sticky xl:top-24">
        <Card className="p-6 space-y-4">
          <h2 className="font-semibold">Google preview</h2>
          <div className="rounded-xl bg-white p-4">
            <p className="text-[12px] text-[#4d5156] truncate">ericanalytics.net &rsaquo; blog</p>
            <p className="text-[19px] leading-snug text-[#1a0dab] truncate">{v.meta_title || 'SEO title'}</p>
            <p className="text-[13px] text-[#4d5156] line-clamp-2">{v.meta_description || 'Meta description'}</p>
          </div>
        </Card>

        <Card className="p-6 space-y-5">
          <h2 className="font-semibold">Listing options</h2>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Posts per page">
              <select value={v.posts_per_page} onChange={(e) => set('posts_per_page', Number(e.target.value))} className={`${selectCls} w-full`}>
                {[6, 9, 12, 15, 18, 24].map((n) => <option key={n} value={n} className="text-[#111]">{n}</option>)}
              </select>
            </Field>
            <Field label="Default layout">
              <select value={v.default_layout} onChange={(e) => set('default_layout', e.target.value as Settings['default_layout'])} className={`${selectCls} w-full`}>
                <option value="grid" className="text-[#111]">Grid</option>
                <option value="list" className="text-[#111]">List</option>
              </select>
            </Field>
          </div>
          <Field label="Default order">
            <select value={v.default_sort} onChange={(e) => set('default_sort', e.target.value as Settings['default_sort'])} className={`${selectCls} w-full`}>
              <option value="newest" className="text-[#111]">Newest first</option>
              <option value="oldest" className="text-[#111]">Oldest first</option>
              <option value="title" className="text-[#111]">Title A to Z</option>
            </select>
          </Field>
          <div className="space-y-1.5 border-t border-white/[0.08] pt-4">
            <Toggle label="Featured post on top" hint="Shows the newest post as a large card on page 1." checked={v.show_featured} onChange={(x) => set('show_featured', x)} />
            <Toggle label="Search box" checked={v.show_search} onChange={(x) => set('show_search', x)} />
            <Toggle label="Category filter" checked={v.show_categories} onChange={(x) => set('show_categories', x)} />
            <Toggle label="Sort menu" checked={v.show_sort} onChange={(x) => set('show_sort', x)} />
            <Toggle label="Grid / list switch" checked={v.show_layout_switch} onChange={(x) => set('show_layout_switch', x)} />
          </div>
        </Card>

        <Card className="p-6 space-y-4">
          <h2 className="font-semibold">Defaults for new posts</h2>
          <Field label="Author name">
            <input value={v.default_author} onChange={(e) => set('default_author', e.target.value)} maxLength={80} className={inputCls} />
          </Field>
        </Card>

        <div className="flex items-center gap-3">
          <button onClick={save} disabled={!dirty || saving} className="flex-1 bg-white text-[#080808] px-5 py-3 rounded-xl text-sm font-semibold hover:bg-white/90 disabled:opacity-40 cursor-pointer">
            {saving ? 'Saving...' : dirty ? 'Save changes' : 'Saved'}
          </button>
          {dirty && (
            <button onClick={() => setV(saved)} className="border border-white/10 px-4 py-3 rounded-xl text-sm hover:bg-white/[0.06] cursor-pointer">Discard</button>
          )}
          <a href="/blog" target="_blank" rel="noopener noreferrer" className="border border-white/10 px-4 py-3 rounded-xl text-sm hover:bg-white/[0.06]">View</a>
        </div>
      </div>

      {pickImage && (
        <MediaLibrary
          mode="og"
          showToast={showToast}
          onClose={() => setPickImage(false)}
          onPick={(url) => { set('og_image', url); setPickImage(false); }}
        />
      )}
    </div>
  );
}
