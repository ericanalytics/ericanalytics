'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BlogListItem, BlogPost } from '../../../lib/blog';
import { Card, Field, inputCls, selectCls, timeAgo } from './shared';
import BlogEditor from './BlogEditor';
import BlogSettings from './BlogSettings';

type Tab = 'all' | 'published' | 'scheduled' | 'draft' | 'trash';
type State = 'published' | 'scheduled' | 'draft' | 'trash';

const stateOf = (p: BlogListItem): State => {
  if (p.deleted_at) return 'trash';
  if (p.status === 'draft') return 'draft';
  return p.published_at && new Date(p.published_at).getTime() > Date.now() ? 'scheduled' : 'published';
};

const BADGE: Record<State, string> = {
  published: 'bg-emerald-400/15 text-emerald-300 border-emerald-400/30',
  scheduled: 'bg-violet-400/15 text-violet-300 border-violet-400/30',
  draft: 'bg-amber-400/15 text-amber-300 border-amber-400/30',
  trash: 'bg-red-400/15 text-red-400 border-red-400/30',
};

const fmt = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '-';

export default function BlogManager({ showToast }: { showToast: (m: string) => void }) {
  const [posts, setPosts] = useState<BlogListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('all');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<{ post: BlogPost | null; key: string } | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ ids: string[]; title: string } | null>(null);
  const [section, setSection] = useState<'posts' | 'page'>('posts');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const lastClicked = useRef<number>(-1);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkForm, setBulkForm] = useState({ status: '', category: '', author_name: '', tags: '', noindex: '' });
  const [bulkSaving, setBulkSaving] = useState(false);
  const [defaultAuthor, setDefaultAuthor] = useState('Eric Case');

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/blog');
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Could not load posts');
      setPosts(json.data);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load posts');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // author name used for new posts (set in Blog page settings)
  useEffect(() => {
    fetch('/api/admin/blog/settings')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j?.data?.default_author && setDefaultAuthor(j.data.default_author))
      .catch(() => {});
  }, []);

  const counts = useMemo(() => {
    const c: Record<Tab, number> = { all: 0, published: 0, scheduled: 0, draft: 0, trash: 0 };
    posts.forEach((p) => {
      const st = stateOf(p);
      c[st] += 1;
      if (st !== 'trash') c.all += 1;
    });
    return c;
  }, [posts]);

  const categories = useMemo(
    () => Array.from(new Set(['General', ...posts.map((p) => p.category).filter(Boolean)])).sort(),
    [posts]
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return posts.filter((p) => {
      const st = stateOf(p);
      if (tab === 'all' ? st === 'trash' : st !== tab) return false;
      if (!q) return true;
      return `${p.title} ${p.category} ${p.tags.join(' ')} ${p.slug}`.toLowerCase().includes(q);
    });
  }, [posts, tab, search]);

  useEffect(() => {
    setSelected(new Set());
    lastClicked.current = -1;
  }, [tab, search]);

  const toggleRow = (id: string, index: number, shift: boolean) => {
    const last = lastClicked.current; // read now: the state updater below runs later
    setSelected((cur) => {
      const next = new Set(cur);
      if (shift && last >= 0) {
        const [a, b] = [Math.min(last, index), Math.max(last, index)];
        const turnOn = !cur.has(id);
        visible.slice(a, b + 1).forEach((p) => (turnOn ? next.add(p.id) : next.delete(p.id)));
      } else if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    lastClicked.current = index;
  };

  const allSelected = visible.length > 0 && visible.every((p) => selected.has(p.id));
  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(visible.map((p) => p.id)));

  const bulkAction = async (action: 'trash' | 'restore' | 'update', changes?: Record<string, unknown>) => {
    const ids = Array.from(selected);
    const res = await fetch('/api/admin/blog', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids, action, changes }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast(json.error || 'Action failed');
      return false;
    }
    showToast(`${ids.length} ${ids.length === 1 ? 'post' : 'posts'} updated`);
    setSelected(new Set());
    load();
    return true;
  };

  const applyBulkEdit = async () => {
    const changes: Record<string, unknown> = {};
    if (bulkForm.status) changes.status = bulkForm.status;
    if (bulkForm.category.trim()) changes.category = bulkForm.category.trim();
    if (bulkForm.author_name.trim()) changes.author_name = bulkForm.author_name.trim();
    if (bulkForm.tags.trim()) changes.add_tags = bulkForm.tags;
    if (bulkForm.noindex) changes.noindex = bulkForm.noindex === 'on';
    if (Object.keys(changes).length === 0) return showToast('Choose at least one change');
    setBulkSaving(true);
    const ok = await bulkAction('update', changes);
    setBulkSaving(false);
    if (ok) {
      setBulkOpen(false);
      setBulkForm({ status: '', category: '', author_name: '', tags: '', noindex: '' });
    }
  };

  const edit = async (id: string) => {
    setOpening(id);
    try {
      const res = await fetch(`/api/admin/blog?id=${id}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) return showToast(json.error || 'Could not open post');
      setEditing({ post: json.data, key: id });
    } finally {
      setOpening(null);
    }
  };

  const duplicate = async (id: string) => {
    const res = await fetch(`/api/admin/blog?id=${id}`);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return showToast('Could not duplicate');
    const p: BlogPost = json.data;
    const copy = await fetch('/api/admin/blog', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...p, id: undefined, title: `${p.title} (copy)`, slug: '', status: 'draft', published_at: null, excerpt: p.excerpt_auto ? '' : p.excerpt }),
    });
    if (copy.ok) {
      showToast('Duplicated as a draft');
      load();
    } else showToast('Could not duplicate');
  };

  const trashOrRestore = async (ids: string[], action: 'trash' | 'restore') => {
    const res = await fetch('/api/admin/blog', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids, action }),
    });
    if (res.ok) {
      showToast(action === 'trash' ? 'Moved to trash' : 'Post restored');
      load();
    } else showToast('Action failed');
  };

  const deleteForever = async () => {
    if (!confirm) return;
    const res = await fetch('/api/admin/blog', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: confirm.ids }),
    });
    if (res.ok) {
      showToast('Deleted permanently');
      setSelected(new Set());
      load();
    } else showToast('Could not delete');
    setConfirm(null);
  };

  // ---------- editor view ----------
  if (editing) {
    return (
      <BlogEditor
        key={editing.key}
        initial={editing.post}
        categories={categories}
        defaultAuthor={defaultAuthor}
        showToast={showToast}
        onBack={() => {
          setEditing(null);
          load();
        }}
      />
    );
  }

  // ---------- list view ----------
  const tabs: { v: Tab; l: string }[] = [
    { v: 'all', l: 'All' },
    { v: 'published', l: 'Published' },
    { v: 'scheduled', l: 'Scheduled' },
    { v: 'draft', l: 'Drafts' },
    { v: 'trash', l: 'Trash' },
  ];

  const sectionTabs = (
    <div className="inline-flex gap-1 p-1 mb-5 rounded-xl border border-white/10 bg-white/[0.03]">
      {([['posts', 'Posts'], ['page', 'Blog page settings']] as const).map(([v, l]) => (
        <button
          key={v}
          onClick={() => setSection(v)}
          className={`px-4 py-2 rounded-lg text-sm cursor-pointer ${section === v ? 'bg-white/[0.12] text-white font-medium' : 'text-white/55 hover:text-white'}`}
        >
          {l}
        </button>
      ))}
    </div>
  );

  if (section === 'page') {
    return (
      <div>
        {sectionTabs}
        <BlogSettings showToast={showToast} />
      </div>
    );
  }

  return (
    <div>
      {sectionTabs}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-5">
        <div className="flex flex-wrap gap-2">
          {tabs.map((t) => (
            <button
              key={t.v}
              onClick={() => setTab(t.v)}
              className={`px-4 py-2 rounded-xl text-sm border transition cursor-pointer ${tab === t.v ? 'bg-white text-[#080808] border-white font-semibold' : 'border-white/10 text-white/70 hover:bg-white/[0.06]'}`}
            >
              {t.l}
              <span className={`ml-2 text-xs ${tab === t.v ? 'text-black/50' : 'text-white/40'}`}>{counts[t.v]}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search posts..." className="bg-white/[0.04] border border-white/10 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-[#60ccf1]/50 w-full sm:w-60" />
          <a href="/api/admin/blog?export=1" className="border border-white/10 px-3.5 py-2.5 rounded-xl text-sm hover:bg-white/[0.06]">Export JSON</a>
          <a href="/blog" target="_blank" rel="noopener noreferrer" className="border border-white/10 px-3.5 py-2.5 rounded-xl text-sm hover:bg-white/[0.06]">View blog</a>
          <button onClick={() => setEditing({ post: null, key: `new-${Date.now()}` })} className="bg-white text-[#080808] px-4 py-2.5 rounded-xl text-sm font-semibold hover:bg-white/90 transition cursor-pointer">
            + New post
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-200">{error}</div>
      )}

      {selected.size > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-[#3372f1]/40 bg-[#3372f1]/10 px-4 py-3 text-sm">
          <span className="font-medium">{selected.size} selected</span>
          <span className="hidden sm:block h-5 w-px bg-white/15" />
          {tab === 'trash' ? (
            <>
              <button onClick={() => bulkAction('restore')} className="px-3.5 py-1.5 rounded-lg border border-white/15 hover:bg-white/[0.08] cursor-pointer">Restore</button>
              <button onClick={() => setConfirm({ ids: Array.from(selected), title: `${selected.size} selected posts` })} className="px-3.5 py-1.5 rounded-lg border border-red-400/40 text-red-400 hover:bg-red-400/10 cursor-pointer">Delete forever</button>
            </>
          ) : (
            <>
              <button onClick={() => bulkAction('update', { status: 'published' })} className="px-3.5 py-1.5 rounded-lg border border-white/15 hover:bg-white/[0.08] cursor-pointer">Publish</button>
              <button onClick={() => bulkAction('update', { status: 'draft' })} className="px-3.5 py-1.5 rounded-lg border border-white/15 hover:bg-white/[0.08] cursor-pointer">Set to draft</button>
              <button onClick={() => setBulkOpen(true)} className="px-3.5 py-1.5 rounded-lg bg-white text-[#080808] font-semibold hover:bg-white/90 cursor-pointer">Bulk edit</button>
              <button onClick={() => bulkAction('trash')} className="px-3.5 py-1.5 rounded-lg border border-red-400/40 text-red-400 hover:bg-red-400/10 cursor-pointer">Move to trash</button>
            </>
          )}
          <button onClick={() => setSelected(new Set())} className="ml-auto text-white/60 hover:text-white cursor-pointer">Clear</button>
        </div>
      )}

      {loading ? (
        <div className="h-64 bg-white/[0.03] rounded-2xl animate-pulse" />
      ) : visible.length === 0 ? (
        <Card className="py-16 text-center">
          <p className="font-semibold">{search ? 'No posts match your search' : tab === 'trash' ? 'Trash is empty' : 'No posts here yet'}</p>
          {!search && tab !== 'trash' && !error && (
            <>
              <p className="text-sm text-white/50 mt-1">Write your first article and it will appear on /blog.</p>
              <button onClick={() => setEditing({ post: null, key: `new-${Date.now()}` })} className="mt-5 bg-white text-[#080808] px-5 py-2.5 rounded-xl text-sm font-semibold hover:bg-white/90 cursor-pointer">
                Write a post
              </button>
            </>
          )}
        </Card>
      ) : (
        <div className="overflow-x-auto border border-white/[0.08] rounded-2xl">
          <table className="w-full text-sm text-left">
            <thead className="bg-white/[0.03] text-white/50 text-xs uppercase tracking-wider">
              <tr>
                <th className="pl-5 pr-2 py-3.5 w-10">
                  <input type="checkbox" checked={allSelected} onChange={toggleAll} aria-label="Select all posts" className="w-4 h-4 accent-[#3372f1] cursor-pointer" />
                </th>
                <th className="px-3 py-3.5 font-medium">Post</th>
                <th className="px-4 py-3.5 font-medium">Category</th>
                <th className="px-4 py-3.5 font-medium">Status</th>
                <th className="px-4 py-3.5 font-medium">Date</th>
                <th className="px-4 py-3.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((p, idx) => {
                const st = stateOf(p);
                const isSel = selected.has(p.id);
                return (
                  <tr key={p.id} className={`border-t border-white/[0.06] transition-colors ${isSel ? 'bg-[#3372f1]/10' : 'hover:bg-white/[0.03]'}`}>
                    <td className="pl-5 pr-2 py-4 w-10">
                      <input
                        type="checkbox"
                        checked={isSel}
                        onChange={() => {}}
                        onClick={(e) => toggleRow(p.id, idx, e.shiftKey)}
                        aria-label={`Select ${p.title}`}
                        className="w-4 h-4 accent-[#3372f1] cursor-pointer"
                      />
                    </td>
                    <td className="px-3 py-4">
                      <div className="flex items-center gap-3 min-w-[260px]">
                        <div className="w-16 h-11 shrink-0 rounded-lg overflow-hidden bg-white/[0.06] border border-white/10">
                          {p.featured_image && <img src={p.featured_image} alt="" loading="lazy" className="w-full h-full object-cover" />}
                        </div>
                        <div className="min-w-0">
                          <button onClick={() => st !== 'trash' && edit(p.id)} className={`font-medium text-left truncate max-w-[340px] block ${st === 'trash' ? 'cursor-default' : 'hover:text-[#60ccf1] cursor-pointer'}`}>
                            {p.title}
                          </button>
                          <p className="text-xs text-white/40 truncate">/blog/{p.slug} · {p.reading_minutes} min</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-white/70">{p.category}</td>
                    <td className="px-4 py-4">
                      <span className={`inline-block rounded-full px-3 py-1 text-xs border capitalize ${BADGE[st]}`}>{st}</span>
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      <p className="text-white/70">{st === 'draft' ? 'Edited ' + timeAgo(p.updated_at) : fmt(p.published_at)}</p>
                    </td>
                    <td className="px-4 py-4 text-right whitespace-nowrap">
                      {st === 'trash' ? (
                        <>
                          <button onClick={() => trashOrRestore([p.id], 'restore')} className="text-[#60ccf1] hover:underline text-xs mr-4 cursor-pointer">Restore</button>
                          <button onClick={() => setConfirm({ ids: [p.id], title: p.title })} className="text-red-400 hover:text-red-300 text-xs cursor-pointer">Delete forever</button>
                        </>
                      ) : (
                        <>
                          <button onClick={() => edit(p.id)} className="text-[#60ccf1] hover:underline text-xs mr-4 cursor-pointer">{opening === p.id ? 'Opening...' : 'Edit'}</button>
                          {st === 'published' ? (
                            <a href={`/blog/${p.slug}`} target="_blank" rel="noopener noreferrer" className="text-white/60 hover:text-white text-xs mr-4">View</a>
                          ) : (
                            <a href={`/blog/preview/${p.id}`} target="_blank" rel="noopener noreferrer" className="text-white/60 hover:text-white text-xs mr-4">Preview</a>
                          )}
                          <button onClick={() => duplicate(p.id)} className="text-white/60 hover:text-white text-xs mr-4 cursor-pointer">Duplicate</button>
                          <button onClick={() => trashOrRestore([p.id], 'trash')} className="text-red-400 hover:text-red-300 text-xs cursor-pointer">Trash</button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'trash' && visible.length > 0 && <p className="text-xs text-white/40 mt-3">Posts in trash are deleted automatically after 30 days.</p>}

      {bulkOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center px-4">
          <div className="absolute inset-0 bg-black/80" onClick={() => setBulkOpen(false)} />
          <div className="relative w-full max-w-lg bg-[#0a0a0a] border border-white/10 rounded-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div>
              <h3 className="font-semibold text-lg">Bulk edit {selected.size} {selected.size === 1 ? 'post' : 'posts'}</h3>
              <p className="text-sm text-white/50 mt-1">Only the fields you fill in are changed. Everything else stays as it is.</p>
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Status">
                <select value={bulkForm.status} onChange={(e) => setBulkForm({ ...bulkForm, status: e.target.value })} className={`${selectCls} w-full`}>
                  <option value="" className="text-[#111]">No change</option>
                  <option value="published" className="text-[#111]">Published</option>
                  <option value="draft" className="text-[#111]">Draft</option>
                </select>
              </Field>
              <Field label="Search engines">
                <select value={bulkForm.noindex} onChange={(e) => setBulkForm({ ...bulkForm, noindex: e.target.value })} className={`${selectCls} w-full`}>
                  <option value="" className="text-[#111]">No change</option>
                  <option value="off" className="text-[#111]">Allow indexing</option>
                  <option value="on" className="text-[#111]">Hide (noindex)</option>
                </select>
              </Field>
            </div>
            <Field label="Category" hint="Leave empty for no change.">
              <input list="bulk-categories" value={bulkForm.category} onChange={(e) => setBulkForm({ ...bulkForm, category: e.target.value })} maxLength={60} className={inputCls} />
              <datalist id="bulk-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
            </Field>
            <Field label="Add tags" hint="Comma separated. Added to the tags each post already has.">
              <input value={bulkForm.tags} onChange={(e) => setBulkForm({ ...bulkForm, tags: e.target.value })} placeholder="ga4, tracking" className={inputCls} />
            </Field>
            <Field label="Author" hint="Leave empty for no change.">
              <input value={bulkForm.author_name} onChange={(e) => setBulkForm({ ...bulkForm, author_name: e.target.value })} maxLength={80} className={inputCls} />
            </Field>
            <div className="flex justify-end gap-3 pt-1">
              <button onClick={() => setBulkOpen(false)} className="border border-white/10 px-4 py-2 rounded-lg text-sm hover:bg-white/[0.06] cursor-pointer">Cancel</button>
              <button onClick={applyBulkEdit} disabled={bulkSaving} className="bg-white text-[#080808] px-5 py-2 rounded-lg text-sm font-semibold hover:bg-white/90 disabled:opacity-40 cursor-pointer">
                {bulkSaving ? 'Applying...' : 'Apply changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {confirm && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center px-4">
          <div className="absolute inset-0 bg-black/80" onClick={() => setConfirm(null)} />
          <div className="relative w-full max-w-sm bg-[#0a0a0a] border border-white/10 rounded-2xl p-6">
            <h3 className="font-semibold text-lg">Delete permanently?</h3>
            <p className="text-sm text-white/60 mt-2">&ldquo;{confirm.title}&rdquo; will be removed for good and cannot be restored.</p>
            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setConfirm(null)} className="border border-white/10 px-4 py-2 rounded-lg text-sm hover:bg-white/[0.06] cursor-pointer">Cancel</button>
              <button onClick={deleteForever} className="bg-red-500 hover:bg-red-600 px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer">Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
