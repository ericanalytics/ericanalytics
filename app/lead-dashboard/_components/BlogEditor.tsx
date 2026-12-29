'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import type { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import TextAlign from '@tiptap/extension-text-align';
import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight';
import { Table, TableRow, TableCell, TableHeader } from '@tiptap/extension-table';
import Youtube from '@tiptap/extension-youtube';
import Highlight from '@tiptap/extension-highlight';
import { Placeholder, CharacterCount } from '@tiptap/extensions';
import { common, createLowlight } from 'lowlight';
import type { BlogPost } from '../../../lib/blog';
import { Card, Field, inputCls, selectCls } from './shared';
import MediaLibrary, { uploadImage, type MediaMode } from './MediaLibrary';
import '../../blog/blog-prose.css';
import '../blog.css';

const lowlight = createLowlight(common);

const LANGS: [string, string][] = [
  ['', 'Plain text'], ['html', 'HTML'], ['css', 'CSS'], ['javascript', 'JavaScript'], ['typescript', 'TypeScript'],
  ['json', 'JSON'], ['bash', 'Bash'], ['python', 'Python'], ['php', 'PHP'], ['sql', 'SQL'],
  ['xml', 'XML'], ['yaml', 'YAML'], ['markdown', 'Markdown'], ['diff', 'Diff'],
];

type Form = {
  id: string;
  title: string;
  slug: string;
  content: string;
  excerpt: string;
  featured_image: string;
  featured_image_alt: string;
  category: string;
  tags: string[];
  author_name: string;
  status: 'draft' | 'published';
  published_at: string; // datetime-local value, '' = not set
  meta_title: string;
  meta_description: string;
  og_image: string;
  canonical_url: string;
  noindex: boolean;
  cta_title: string;
  cta_text: string;
  cta_label: string;
  cta_link: string;
  faqs: { question: string; answer: string }[];
  faq_heading: string;
};

const toLocalInput = (iso: string | null | undefined) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : null);

const clientSlug = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 90);

function formFromPost(p: BlogPost | null, defaultAuthor = 'Eric Case'): Form {
  if (!p) {
    return {
      id: '', title: '', slug: '', content: '', excerpt: '', featured_image: '', featured_image_alt: '',
      category: 'General', tags: [], author_name: defaultAuthor, status: 'draft', published_at: '',
      meta_title: '', meta_description: '', og_image: '', canonical_url: '', noindex: false,
      cta_title: '', cta_text: '', cta_label: '', cta_link: '',
      faqs: [],
      faq_heading: '',
    };
  }
  return {
    id: p.id,
    title: p.title,
    slug: p.slug,
    content: p.content,
    excerpt: p.excerpt_auto ? '' : p.excerpt,
    featured_image: p.featured_image,
    featured_image_alt: p.featured_image_alt,
    category: p.category,
    tags: p.tags || [],
    author_name: p.author_name,
    status: p.status,
    published_at: toLocalInput(p.published_at),
    meta_title: p.meta_title,
    meta_description: p.meta_description,
    og_image: p.og_image,
    canonical_url: p.canonical_url,
    noindex: p.noindex,
    cta_title: p.cta_title || '',
    cta_text: p.cta_text || '',
    cta_label: p.cta_label || '',
    cta_link: p.cta_link || '',
    faqs: p.faqs || [],
    faq_heading: p.faq_heading || '',
  };
}

const payloadOf = (f: Form) => ({ ...f, published_at: fromLocalInput(f.published_at) });

const prettyHtml = (html: string) =>
  html.replace(/(<\/(p|h[1-6]|ul|ol|li|blockquote|pre|table|tr|div|figure|colgroup)>|<hr\s*\/?>|<img[^>]*>)/g, '$1\n').trim();

function normalizeUrl(u: string) {
  const v = u.trim();
  if (!v) return '';
  if (/^(https?:|mailto:|tel:|\/|#)/i.test(v)) return v;
  return `https://${v}`;
}

function Tb({ on, disabled, title, onClick, children }: { on?: boolean; disabled?: boolean; title: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" title={title} aria-label={title} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={onClick} className={`be-tb-btn ${on ? 'on' : ''}`}>
      {children}
    </button>
  );
}

const Sep = () => <span className="be-tb-sep" />;

function Modal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center px-4">
      <div className="absolute inset-0 bg-black/80" onClick={onClose} />
      <div className="relative w-full max-w-md bg-[#0a0a0a] border border-white/10 rounded-2xl p-6 space-y-4">
        <h3 className="font-semibold text-lg">{title}</h3>
        {children}
      </div>
    </div>
  );
}

export default function BlogEditor({
  initial,
  categories,
  defaultAuthor = 'Eric Case',
  showToast,
  onBack,
}: {
  initial: BlogPost | null;
  categories: string[];
  defaultAuthor?: string;
  showToast: (m: string) => void;
  onBack: () => void;
}) {
  const [f, setF] = useState<Form>(() => formFromPost(initial, defaultAuthor));
  const [snapshot, setSnapshot] = useState(() => JSON.stringify(payloadOf(formFromPost(initial, defaultAuthor))));
  const [saving, setSaving] = useState(false);
  const [slugTouched, setSlugTouched] = useState(!!initial);
  const [mode, setMode] = useState<'visual' | 'html'>('visual');
  const [htmlText, setHtmlText] = useState('');
  const [media, setMedia] = useState<MediaMode | null>(null);
  const [linkModal, setLinkModal] = useState<{ url: string; newTab: boolean } | null>(null);
  const [ytModal, setYtModal] = useState<string | null>(null);
  const [leaveModal, setLeaveModal] = useState(false);
  const [tagDraft, setTagDraft] = useState('');
  const [savedStatus, setSavedStatus] = useState<'draft' | 'published'>(initial?.status || 'draft');

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((cur) => ({ ...cur, [k]: v }));

  const toastRef = useRef(showToast);
  toastRef.current = showToast;
  const editorRef = useRef<Editor | null>(null);

  const insertFiles = useCallback(async (files: File[]) => {
    for (const file of files) {
      toastRef.current('Uploading image...');
      try {
        const up = await uploadImage(file);
        editorRef.current?.chain().focus().setImage({ src: up.url, alt: '' }).run();
      } catch (e) {
        toastRef.current(e instanceof Error ? e.message : 'Upload failed');
      }
    }
  }, []);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3, 4] },
        codeBlock: false,
        link: { openOnClick: false, autolink: true, HTMLAttributes: { rel: 'noopener noreferrer' } },
      }),
      Image,
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      CodeBlockLowlight.configure({ lowlight, defaultLanguage: null }),
      Table,
      TableRow,
      TableHeader,
      TableCell,
      Youtube.configure({ nocookie: true, controls: true }),
      Highlight,
      Placeholder.configure({ placeholder: 'Start writing your article. Paste or drag images straight into the editor.' }),
      CharacterCount,
    ],
    content: f.content,
    editorProps: {
      handlePaste: (_view, event) => {
        const imgs = Array.from(event.clipboardData?.files || []).filter((x) => x.type.startsWith('image/'));
        if (imgs.length === 0) return false;
        insertFiles(imgs);
        return true;
      },
      handleDrop: (_view, event) => {
        const imgs = Array.from((event as DragEvent).dataTransfer?.files || []).filter((x) => x.type.startsWith('image/'));
        if (imgs.length === 0) return false;
        event.preventDefault();
        insertFiles(imgs);
        return true;
      },
    },
    onUpdate: ({ editor: e }) => setF((cur) => ({ ...cur, content: e.getHTML() })),
  });
  editorRef.current = editor;

  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      if (!e) return null;
      const heading = [2, 3, 4].find((l) => e.isActive('heading', { level: l }));
      return {
        bold: e.isActive('bold'), italic: e.isActive('italic'), underline: e.isActive('underline'), strike: e.isActive('strike'),
        highlight: e.isActive('highlight'), code: e.isActive('code'),
        bullet: e.isActive('bulletList'), ordered: e.isActive('orderedList'), quote: e.isActive('blockquote'),
        left: e.isActive({ textAlign: 'left' }), center: e.isActive({ textAlign: 'center' }), right: e.isActive({ textAlign: 'right' }),
        link: e.isActive('link'), image: e.isActive('image'), imageAlt: (e.getAttributes('image').alt as string) || '',
        codeBlock: e.isActive('codeBlock'), codeLang: (e.getAttributes('codeBlock').language as string) || '',
        table: e.isActive('table'),
        block: heading ? `h${heading}` : 'p',
        canUndo: e.can().undo(), canRedo: e.can().redo(),
        words: ((e.storage as unknown as { characterCount?: { words: () => number } }).characterCount?.words() ?? 0) as number,
      };
    },
  });

  // ---------- derived ----------
  const dirty = useMemo(() => JSON.stringify(payloadOf(f)) !== snapshot, [f, snapshot]);
  const scheduled = f.status === 'published' && !!f.published_at && new Date(f.published_at).getTime() > Date.now();
  const words = s?.words ?? 0;
  const origin = 'ericanalytics.net';

  // ---------- title / slug ----------
  const onTitle = (v: string) =>
    setF((cur) => ({ ...cur, title: v, slug: slugTouched ? cur.slug : clientSlug(v) }));

  // ---------- save ----------
  const save = useCallback(
    async (override?: Partial<Form>) => {
      const cur = { ...f, ...override };
      if (!cur.title.trim()) return showToast('Add a title first');
      if (cur.faqs.some((q) => !q.question.trim() !== !q.answer.trim())) {
        return showToast('Each FAQ needs both a question and an answer');
      }
      setSaving(true);
      try {
        const res = await fetch('/api/admin/blog', {
          method: cur.id ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payloadOf(cur)),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) return showToast(json.error || 'Could not save the post');
        const p: BlogPost = json.data;
        const next: Form = {
          ...cur,
          id: p.id,
          slug: p.slug,
          status: p.status,
          published_at: toLocalInput(p.published_at),
          excerpt: p.excerpt_auto ? '' : p.excerpt,
          faqs: p.faqs || [],
        };
        setF(next);
        setSlugTouched(true);
        setSavedStatus(p.status);
        setSnapshot(JSON.stringify(payloadOf(next)));
        showToast(
          p.status === 'draft'
            ? 'Draft saved'
            : p.published_at && new Date(p.published_at).getTime() > Date.now()
            ? 'Post scheduled'
            : 'Post published'
        );
      } finally {
        setSaving(false);
      }
    },
    [f, showToast]
  );

  const saveRef = useRef(save);
  saveRef.current = save;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  // ---------- visual <-> html ----------
  const switchMode = (m: 'visual' | 'html') => {
    if (m === mode || !editor) return;
    if (m === 'html') {
      setHtmlText(prettyHtml(editor.getHTML()));
    } else {
      editor.commands.setContent(htmlText, { emitUpdate: false });
      set('content', editor.getHTML());
    }
    setMode(m);
  };

  // ---------- toolbar actions ----------
  const openLink = () => {
    if (!editor) return;
    const a = editor.getAttributes('link');
    setLinkModal({ url: (a.href as string) || '', newTab: a.target === '_blank' || !a.href });
  };

  const applyLink = () => {
    if (!editor || !linkModal) return;
    const url = normalizeUrl(linkModal.url);
    const chain = editor.chain().focus().extendMarkRange('link');
    if (!url) chain.unsetLink().run();
    else chain.setLink({ href: url, target: linkModal.newTab ? '_blank' : null }).run();
    setLinkModal(null);
  };

  const applyYoutube = () => {
    if (!editor || !ytModal) return;
    const ok = editor.chain().focus().setYoutubeVideo({ src: ytModal.trim() }).run();
    if (!ok) showToast('That does not look like a YouTube link');
    setYtModal(null);
  };

  const setBlock = (v: string) => {
    if (!editor) return;
    const c = editor.chain().focus();
    if (v === 'p') c.setParagraph().run();
    else c.setHeading({ level: Number(v.slice(1)) as 2 | 3 | 4 }).run();
  };

  const addTag = (raw: string) => {
    const tag = raw.trim().replace(/^#/, '').slice(0, 40);
    if (!tag) return;
    setF((cur) =>
      cur.tags.length >= 15 || cur.tags.some((t) => t.toLowerCase() === tag.toLowerCase())
        ? cur
        : { ...cur, tags: [...cur.tags, tag] }
    );
  };

  // ---------- FAQ repeater ----------
  const editFaq = (i: number, key: 'question' | 'answer', v: string) =>
    setF((cur) => ({ ...cur, faqs: cur.faqs.map((q, n) => (n === i ? { ...q, [key]: v } : q)) }));

  const moveFaq = (i: number, step: -1 | 1) =>
    setF((cur) => {
      const faqs = [...cur.faqs];
      [faqs[i], faqs[i + step]] = [faqs[i + step], faqs[i]];
      return { ...cur, faqs };
    });

  const back = () => (dirty ? setLeaveModal(true) : onBack());

  const metaTitleLen = (f.meta_title || f.title).length;
  const descText = f.meta_description || f.excerpt || '';
  const primaryLabel =
    f.status === 'draft' ? 'Save draft' : savedStatus === 'published' ? 'Update' : scheduled ? 'Schedule' : 'Publish';
  const previewable = !!f.id;
  const live = f.status === 'published' && !!f.id && !scheduled;

  return (
    <div>
      {/* top bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <button onClick={back} className="text-sm text-white/60 hover:text-white cursor-pointer">&larr; All posts</button>
        <div className="flex items-center gap-3 text-xs text-white/40">
          <span>{words} words</span>
          <span>{dirty ? 'Unsaved changes' : f.id ? 'All changes saved' : 'New post'}</span>
          <span className="hidden sm:inline">Ctrl + S to save</span>
        </div>
      </div>

      <div className="grid xl:grid-cols-[minmax(0,1fr)_340px] gap-6 items-start">
        {/* ============ MAIN COLUMN ============ */}
        <div className="space-y-5 min-w-0">
          <input
            value={f.title}
            onChange={(e) => onTitle(e.target.value)}
            maxLength={200}
            placeholder="Post title"
            className="w-full bg-transparent border-0 border-b border-white/10 focus:border-[#60ccf1]/60 outline-none text-3xl sm:text-4xl font-bold py-3"
          />

          <div className="flex flex-wrap items-center gap-2 text-sm text-white/50">
            <span>{origin}/blog/</span>
            <input
              value={f.slug}
              onChange={(e) => { setSlugTouched(true); set('slug', e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-')); }}
              onBlur={() => set('slug', clientSlug(f.slug || f.title))}
              placeholder="url-slug"
              className="flex-1 min-w-[160px] bg-white/[0.04] border border-white/10 rounded-lg px-3 py-1.5 text-white text-sm outline-none focus:border-[#60ccf1]/50"
            />
          </div>

          <Card className="overflow-hidden">
            {/* mode tabs */}
            <div className="flex items-center justify-between px-3 pt-3">
              <div className="flex gap-1">
                {(['visual', 'html'] as const).map((m) => (
                  <button key={m} onClick={() => switchMode(m)} className={`px-3.5 py-1.5 rounded-lg text-sm cursor-pointer ${mode === m ? 'bg-white/[0.1] text-white font-medium' : 'text-white/50 hover:text-white'}`}>
                    {m === 'visual' ? 'Visual' : 'HTML code'}
                  </button>
                ))}
              </div>
            </div>

            {/* toolbar */}
            {mode === 'visual' && editor && s && (
              <div className="sticky top-16 z-20 bg-[#0a0a0a] border-y border-white/[0.08] mt-3 px-2 py-2 flex flex-wrap items-center gap-0.5">
                <Tb title="Undo" disabled={!s.canUndo} onClick={() => editor.chain().focus().undo().run()}>&#8630;</Tb>
                <Tb title="Redo" disabled={!s.canRedo} onClick={() => editor.chain().focus().redo().run()}>&#8631;</Tb>
                <Sep />
                <select value={s.block} onChange={(e) => setBlock(e.target.value)} className={`${selectCls} !py-1.5 !px-2.5 !rounded-lg !text-[13px] !w-auto`}>
                  <option value="p" className="text-[#111]">Paragraph</option>
                  <option value="h2" className="text-[#111]">Heading 2</option>
                  <option value="h3" className="text-[#111]">Heading 3</option>
                  <option value="h4" className="text-[#111]">Heading 4</option>
                </select>
                <Sep />
                <Tb title="Bold (Ctrl+B)" on={s.bold} onClick={() => editor.chain().focus().toggleBold().run()}><b>B</b></Tb>
                <Tb title="Italic (Ctrl+I)" on={s.italic} onClick={() => editor.chain().focus().toggleItalic().run()}><i>I</i></Tb>
                <Tb title="Underline (Ctrl+U)" on={s.underline} onClick={() => editor.chain().focus().toggleUnderline().run()}><u>U</u></Tb>
                <Tb title="Strikethrough" on={s.strike} onClick={() => editor.chain().focus().toggleStrike().run()}><s>S</s></Tb>
                <Tb title="Highlight" on={s.highlight} onClick={() => editor.chain().focus().toggleHighlight().run()}>&#9998;</Tb>
                <Tb title="Inline code" on={s.code} onClick={() => editor.chain().focus().toggleCode().run()}>{'</>'}</Tb>
                <Sep />
                <Tb title="Bullet list" on={s.bullet} onClick={() => editor.chain().focus().toggleBulletList().run()}>&bull; List</Tb>
                <Tb title="Numbered list" on={s.ordered} onClick={() => editor.chain().focus().toggleOrderedList().run()}>1. List</Tb>
                <Tb title="Quote" on={s.quote} onClick={() => editor.chain().focus().toggleBlockquote().run()}>&ldquo; Quote</Tb>
                <Sep />
                <Tb title="Align left" on={s.left} onClick={() => editor.chain().focus().setTextAlign('left').run()}>&#8676;</Tb>
                <Tb title="Align center" on={s.center} onClick={() => editor.chain().focus().setTextAlign('center').run()}>&#8596;</Tb>
                <Tb title="Align right" on={s.right} onClick={() => editor.chain().focus().setTextAlign('right').run()}>&#8677;</Tb>
                <Sep />
                <Tb title="Add / edit link" on={s.link} onClick={openLink}>Link</Tb>
                <Tb title="Remove link" disabled={!s.link} onClick={() => editor.chain().focus().extendMarkRange('link').unsetLink().run()}>Unlink</Tb>
                <Sep />
                <Tb title="Insert image" onClick={() => setMedia('insert')}>Image</Tb>
                <Tb title="Embed YouTube video" onClick={() => setYtModal('')}>Video</Tb>
                <Tb title="Insert table" onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}>Table</Tb>
                <Tb title="Code block" on={s.codeBlock} onClick={() => editor.chain().focus().toggleCodeBlock().run()}>Code block</Tb>
                <Tb title="Horizontal line" onClick={() => editor.chain().focus().setHorizontalRule().run()}>&mdash;</Tb>
                <Tb title="Clear formatting" onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}>Clear</Tb>
              </div>
            )}

            {/* contextual rows */}
            {mode === 'visual' && editor && s?.codeBlock && (
              <div className="flex items-center gap-3 px-4 py-2 border-b border-white/[0.08] text-sm">
                <span className="text-white/50">Code language</span>
                <select value={s.codeLang} onChange={(e) => editor.chain().focus().updateAttributes('codeBlock', { language: e.target.value || null }).run()} className={`${selectCls} !py-1.5 !text-[13px]`}>
                  {LANGS.map(([v, l]) => <option key={v} value={v} className="text-[#111]">{l}</option>)}
                </select>
              </div>
            )}
            {mode === 'visual' && editor && s?.image && (
              <div className="flex items-center gap-3 px-4 py-2 border-b border-white/[0.08] text-sm">
                <span className="text-white/50 shrink-0">Image alt text</span>
                <input value={s.imageAlt} onChange={(e) => editor.chain().updateAttributes('image', { alt: e.target.value }).run()} placeholder="Describe this image" className={`${inputCls} !py-1.5`} />
              </div>
            )}
            {mode === 'visual' && editor && s?.table && (
              <div className="flex flex-wrap items-center gap-0.5 px-3 py-2 border-b border-white/[0.08]">
                <span className="text-xs text-white/40 mr-2">Table</span>
                <Tb title="Add column before" onClick={() => editor.chain().focus().addColumnBefore().run()}>+ Col left</Tb>
                <Tb title="Add column after" onClick={() => editor.chain().focus().addColumnAfter().run()}>+ Col right</Tb>
                <Tb title="Delete column" onClick={() => editor.chain().focus().deleteColumn().run()}>- Col</Tb>
                <Sep />
                <Tb title="Add row above" onClick={() => editor.chain().focus().addRowBefore().run()}>+ Row above</Tb>
                <Tb title="Add row below" onClick={() => editor.chain().focus().addRowAfter().run()}>+ Row below</Tb>
                <Tb title="Delete row" onClick={() => editor.chain().focus().deleteRow().run()}>- Row</Tb>
                <Sep />
                <Tb title="Toggle header row" onClick={() => editor.chain().focus().toggleHeaderRow().run()}>Header row</Tb>
                <Tb title="Delete table" onClick={() => editor.chain().focus().deleteTable().run()}>Delete table</Tb>
              </div>
            )}

            {/* editing surface */}
            <div className={mode === 'visual' ? 'be-editor blog-prose' : 'hidden'}>
              <EditorContent editor={editor} />
            </div>
            {mode === 'html' && (
              <textarea
                value={htmlText}
                onChange={(e) => setHtmlText(e.target.value)}
                spellCheck={false}
                className="be-html"
                aria-label="Post HTML"
              />
            )}
          </Card>
          {mode === 'html' && (
            <p className="text-xs text-white/40 -mt-2">
              Edit the HTML directly. When you switch back to Visual, unsupported tags are cleaned up. Scripts are never allowed.
            </p>
          )}

          <Card className="p-5">
            <Field label="Excerpt" hint="Shown on blog cards and under the title. Leave empty to generate it from the first lines of the post." right={<span className="text-xs text-white/40">{f.excerpt.length}/400</span>}>
              <textarea value={f.excerpt} onChange={(e) => set('excerpt', e.target.value)} rows={3} maxLength={400} placeholder="A short summary of the post..." className={`${inputCls} resize-y`} />
            </Field>
          </Card>

          <Card className="p-5 space-y-4">
            <div>
              <h3 className="font-semibold text-sm">FAQs</h3>
              <p className="text-xs text-white/40 mt-1">Shown as an accordion after the article. Only one answer is open at a time.</p>
            </div>
            <Field label="FAQ heading" hint="Empty = no heading. Keep it empty if your article already has one.">
              <input value={f.faq_heading} onChange={(e) => set('faq_heading', e.target.value)} maxLength={160} placeholder="Frequently Asked Questions" className={inputCls} />
            </Field>
            {f.faqs.map((q, i) => (
              <div key={i} className="border border-white/10 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-white/50">FAQ {i + 1}</span>
                  <div className="flex gap-3">
                    <button type="button" onClick={() => moveFaq(i, -1)} disabled={i === 0} className="disabled:opacity-30 cursor-pointer">Move up</button>
                    <button type="button" onClick={() => moveFaq(i, 1)} disabled={i === f.faqs.length - 1} className="disabled:opacity-30 cursor-pointer">Move down</button>
                    <button type="button" onClick={() => set('faqs', f.faqs.filter((_, n) => n !== i))} className="text-red-400 hover:text-red-300 cursor-pointer">Remove</button>
                  </div>
                </div>
                <input value={q.question} onChange={(e) => editFaq(i, 'question', e.target.value)} maxLength={250} placeholder="Question" aria-label={`Question ${i + 1}`} className={inputCls} />
                <textarea value={q.answer} onChange={(e) => editFaq(i, 'answer', e.target.value)} rows={3} maxLength={2000} placeholder="Answer" aria-label={`Answer ${i + 1}`} className={`${inputCls} resize-y`} />
              </div>
            ))}
            <button type="button" onClick={() => set('faqs', [...f.faqs, { question: '', answer: '' }])} disabled={f.faqs.length >= 30} className="border border-white/10 px-3.5 py-2 rounded-lg text-sm hover:bg-white/[0.06] disabled:opacity-40 cursor-pointer">
              + Add FAQ
            </button>
          </Card>

          <Card className="p-5 space-y-4">
            <div>
              <h3 className="font-semibold text-sm">End of article section</h3>
              <p className="text-xs text-white/40 mt-1">Only for this post. Leave the heading empty to hide it.</p>
            </div>
            <Field label="Heading">
              <input value={f.cta_title} onChange={(e) => set('cta_title', e.target.value)} maxLength={160} placeholder="Don't have time to figure it all out?" className={inputCls} />
            </Field>
            <Field label="Description">
              <textarea value={f.cta_text} onChange={(e) => set('cta_text', e.target.value)} rows={3} maxLength={500} className={`${inputCls} resize-y`} />
            </Field>
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Button text" hint="Empty = no button.">
                <input value={f.cta_label} onChange={(e) => set('cta_label', e.target.value)} maxLength={60} placeholder="Get Your Tracking Checked" className={inputCls} />
              </Field>
              <Field label="Button link" hint="Empty = /#contact">
                <input value={f.cta_link} onChange={(e) => set('cta_link', e.target.value)} maxLength={300} placeholder="/#contact" className={inputCls} />
              </Field>
            </div>
          </Card>
        </div>

        {/* ============ SIDEBAR ============ */}
        <div className="space-y-5 xl:sticky xl:top-24">
          <Card className="p-5 space-y-4">
            <h3 className="font-semibold text-sm">Publish</h3>
            <Field label="Status">
              <select value={f.status} onChange={(e) => set('status', e.target.value as 'draft' | 'published')} className={`${selectCls} w-full`}>
                <option value="draft" className="text-[#111]">Draft (not visible)</option>
                <option value="published" className="text-[#111]">Published</option>
              </select>
            </Field>
            <Field label="Publish date" hint={scheduled ? 'This post will go live automatically at this time.' : 'Leave empty to publish right now. Pick a future date to schedule.'}>
              <input type="datetime-local" value={f.published_at} onChange={(e) => set('published_at', e.target.value)} className={`${inputCls} [color-scheme:dark]`} />
            </Field>

            <div className="flex flex-wrap gap-2 pt-1">
              <button onClick={() => save()} disabled={saving || !f.title.trim()} className="flex-1 bg-white text-[#080808] px-4 py-2.5 rounded-xl text-sm font-semibold hover:bg-white/90 disabled:opacity-40 cursor-pointer">
                {saving ? 'Saving...' : primaryLabel}
              </button>
              {previewable ? (
                <a href={`/blog/preview/${f.id}`} target="_blank" rel="noopener noreferrer" className="border border-white/10 px-4 py-2.5 rounded-xl text-sm hover:bg-white/[0.06]">Preview</a>
              ) : (
                <span className="border border-white/10 px-4 py-2.5 rounded-xl text-sm opacity-40" title="Save the post once to enable preview">Preview</span>
              )}
            </div>
            {live && (
              <a href={`/blog/${f.slug}`} target="_blank" rel="noopener noreferrer" className="block text-sm text-[#60ccf1] hover:underline">View live post &rarr;</a>
            )}
          </Card>

          <Card className="p-5 space-y-3">
            <h3 className="font-semibold text-sm">Featured image</h3>
            {f.featured_image ? (
              <>
                <img src={f.featured_image} alt="" className="w-full aspect-[16/9] object-cover rounded-xl border border-white/10" />
                <input value={f.featured_image_alt} onChange={(e) => set('featured_image_alt', e.target.value)} maxLength={200} placeholder="Alt text (describe the image)" className={inputCls} />
                <div className="flex gap-3 text-sm">
                  <button onClick={() => setMedia('featured')} className="text-[#60ccf1] hover:underline cursor-pointer">Replace</button>
                  <button onClick={() => { set('featured_image', ''); set('featured_image_alt', ''); }} className="text-red-400 hover:text-red-300 cursor-pointer">Remove</button>
                </div>
              </>
            ) : (
              <button onClick={() => setMedia('featured')} className="w-full aspect-[16/9] rounded-xl border-2 border-dashed border-white/15 text-sm text-white/60 hover:bg-white/[0.04] cursor-pointer">
                + Set featured image
              </button>
            )}
          </Card>

          <Card className="p-5 space-y-4">
            <Field label="Category">
              <input list="blog-categories" value={f.category} onChange={(e) => set('category', e.target.value)} maxLength={60} className={inputCls} />
              <datalist id="blog-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
            </Field>
            <Field label="Tags" hint="Press Enter or comma to add. Up to 15.">
              <div className="flex flex-wrap gap-1.5 mb-2">
                {f.tags.map((t) => (
                  <span key={t} className="inline-flex items-center gap-1.5 text-xs bg-white/[0.06] border border-white/10 rounded-full pl-3 pr-1.5 py-1">
                    {t}
                    <button onClick={() => set('tags', f.tags.filter((x) => x !== t))} className="w-4 h-4 rounded-full hover:bg-white/10 text-white/60 leading-none cursor-pointer" aria-label={`Remove ${t}`}>&times;</button>
                  </span>
                ))}
              </div>
              <input
                value={tagDraft}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v.includes(',')) { v.split(',').forEach(addTag); setTagDraft(''); } else setTagDraft(v);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') { e.preventDefault(); addTag(tagDraft); setTagDraft(''); }
                  else if (e.key === 'Backspace' && !tagDraft && f.tags.length) set('tags', f.tags.slice(0, -1));
                }}
                onBlur={() => { if (tagDraft.trim()) { addTag(tagDraft); setTagDraft(''); } }}
                placeholder="e.g. GA4"
                className={inputCls}
              />
            </Field>
            <Field label="Author">
              <input value={f.author_name} onChange={(e) => set('author_name', e.target.value)} maxLength={80} className={inputCls} />
            </Field>
          </Card>

          <Card className="p-5 space-y-4">
            <h3 className="font-semibold text-sm">SEO</h3>
            <div className="rounded-xl bg-white p-3.5 text-left">
              <p className="text-[12px] text-[#4d5156] truncate">{origin} &rsaquo; blog &rsaquo; {f.slug || 'url-slug'}</p>
              <p className="text-[18px] leading-snug text-[#1a0dab] truncate">{f.meta_title || f.title || 'Post title'}</p>
              <p className="text-[13px] text-[#4d5156] line-clamp-2">{descText || 'The meta description will be generated from the start of your post.'}</p>
            </div>
            <Field label="SEO title" right={<span className={`text-xs ${metaTitleLen > 60 ? 'text-amber-300' : 'text-white/40'}`}>{metaTitleLen}/60</span>} hint="Leave empty to use the post title.">
              <input value={f.meta_title} onChange={(e) => set('meta_title', e.target.value)} maxLength={120} className={inputCls} />
            </Field>
            <Field label="Meta description" right={<span className={`text-xs ${f.meta_description.length > 160 ? 'text-amber-300' : 'text-white/40'}`}>{f.meta_description.length}/160</span>}>
              <textarea value={f.meta_description} onChange={(e) => set('meta_description', e.target.value)} rows={3} maxLength={320} className={`${inputCls} resize-y`} />
            </Field>
            <Field label="Social share image" hint="Optional. The featured image is used if empty.">
              {f.og_image ? (
                <div className="flex items-center gap-3">
                  <img src={f.og_image} alt="" className="w-20 h-12 rounded-lg object-cover border border-white/10" />
                  <button onClick={() => setMedia('og')} className="text-sm text-[#60ccf1] hover:underline cursor-pointer">Replace</button>
                  <button onClick={() => set('og_image', '')} className="text-sm text-red-400 hover:text-red-300 cursor-pointer">Remove</button>
                </div>
              ) : (
                <button onClick={() => setMedia('og')} className="border border-white/10 px-3.5 py-2 rounded-lg text-sm hover:bg-white/[0.06] cursor-pointer">Choose image</button>
              )}
            </Field>
            <Field label="Canonical URL" hint="Only if this article was first published elsewhere.">
              <input value={f.canonical_url} onChange={(e) => set('canonical_url', e.target.value)} placeholder="https://..." className={inputCls} />
            </Field>
            <label className="flex items-center gap-2.5 text-sm cursor-pointer">
              <input type="checkbox" checked={f.noindex} onChange={(e) => set('noindex', e.target.checked)} className="accent-[#3372f1] w-4 h-4" />
              Hide this post from search engines (noindex)
            </label>
          </Card>
        </div>
      </div>

      {/* ============ MODALS ============ */}
      {media && (
        <MediaLibrary
          mode={media}
          initialAlt={media === 'featured' ? f.featured_image_alt : ''}
          showToast={showToast}
          onClose={() => setMedia(null)}
          onPick={(url, alt) => {
            if (media === 'insert') editor?.chain().focus().setImage({ src: url, alt }).run();
            else if (media === 'featured') setF((cur) => ({ ...cur, featured_image: url, featured_image_alt: alt || cur.featured_image_alt }));
            else set('og_image', url);
            setMedia(null);
          }}
        />
      )}

      {linkModal && (
        <Modal title="Link" onClose={() => setLinkModal(null)}>
          <input autoFocus value={linkModal.url} onChange={(e) => setLinkModal({ ...linkModal, url: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && applyLink()} placeholder="https://example.com or /blog/another-post" className={inputCls} />
          <label className="flex items-center gap-2.5 text-sm cursor-pointer">
            <input type="checkbox" checked={linkModal.newTab} onChange={(e) => setLinkModal({ ...linkModal, newTab: e.target.checked })} className="accent-[#3372f1] w-4 h-4" />
            Open in a new tab
          </label>
          <div className="flex justify-end gap-3 pt-1">
            <button onClick={() => setLinkModal(null)} className="border border-white/10 px-4 py-2 rounded-lg text-sm hover:bg-white/[0.06] cursor-pointer">Cancel</button>
            <button onClick={applyLink} className="bg-white text-[#080808] px-5 py-2 rounded-lg text-sm font-semibold hover:bg-white/90 cursor-pointer">Apply</button>
          </div>
        </Modal>
      )}

      {ytModal !== null && (
        <Modal title="Embed YouTube video" onClose={() => setYtModal(null)}>
          <input autoFocus value={ytModal} onChange={(e) => setYtModal(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && applyYoutube()} placeholder="https://www.youtube.com/watch?v=..." className={inputCls} />
          <div className="flex justify-end gap-3 pt-1">
            <button onClick={() => setYtModal(null)} className="border border-white/10 px-4 py-2 rounded-lg text-sm hover:bg-white/[0.06] cursor-pointer">Cancel</button>
            <button onClick={applyYoutube} disabled={!ytModal.trim()} className="bg-white text-[#080808] px-5 py-2 rounded-lg text-sm font-semibold hover:bg-white/90 disabled:opacity-40 cursor-pointer">Embed</button>
          </div>
        </Modal>
      )}

      {leaveModal && (
        <Modal title="Leave without saving?" onClose={() => setLeaveModal(false)}>
          <p className="text-sm text-white/60">You have unsaved changes in this post. They will be lost.</p>
          <div className="flex justify-end gap-3 pt-1">
            <button onClick={() => setLeaveModal(false)} className="border border-white/10 px-4 py-2 rounded-lg text-sm hover:bg-white/[0.06] cursor-pointer">Keep editing</button>
            <button onClick={onBack} className="bg-red-500 hover:bg-red-600 px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer">Discard changes</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
