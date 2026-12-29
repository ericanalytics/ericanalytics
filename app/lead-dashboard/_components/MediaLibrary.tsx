'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { inputCls } from './shared';

type MediaFile = { name: string; url: string; size: number; created_at: string | null };

export type MediaMode = 'insert' | 'featured' | 'og';

const MAX_UPLOAD = 4 * 1024 * 1024;

// Big photos are shrunk in the browser first (max 2400px, WebP). Keeps uploads under the host limit
// and makes the blog load faster.
async function prepareImage(file: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const MAX_W = 2400;
  if (file.size < 900 * 1024 && bitmap.width <= MAX_W) return file;

  const scale = Math.min(1, MAX_W / bitmap.width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob: Blob | null = await new Promise((res) => canvas.toBlob(res, 'image/webp', 0.86));
  if (!blob || blob.size >= file.size) return file;
  return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.webp', { type: 'image/webp' });
}

// Used by the media modal and by paste / drag-drop inside the editor
export async function uploadImage(file: File): Promise<{ url: string; name: string }> {
  const ready = await prepareImage(file);
  if (ready.size > MAX_UPLOAD) throw new Error('Image is still larger than 4 MB. Please use a smaller one.');
  const fd = new FormData();
  fd.append('file', ready);
  const res = await fetch('/api/admin/blog/media', { method: 'POST', body: fd });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || 'Upload failed');
  return json.data;
}

const kb = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export default function MediaLibrary({
  mode,
  initialAlt = '',
  onPick,
  onClose,
  showToast,
}: {
  mode: MediaMode;
  initialAlt?: string;
  onPick: (url: string, alt: string) => void;
  onClose: () => void;
  showToast: (m: string) => void;
}) {
  const [files, setFiles] = useState<MediaFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(0);
  const [selected, setSelected] = useState<MediaFile | null>(null);
  const [manualUrl, setManualUrl] = useState('');
  const [alt, setAlt] = useState(initialAlt);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/blog/media');
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Could not load images');
      setFiles(json.data);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load images');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const upload = async (list: FileList | File[]) => {
    const arr = Array.from(list).filter((f) => f.type.startsWith('image/'));
    if (arr.length === 0) return showToast('Please choose image files');
    setUploading((n) => n + arr.length);
    for (const f of arr) {
      try {
        const up = await uploadImage(f);
        const item: MediaFile = { name: up.name, url: up.url, size: f.size, created_at: new Date().toISOString() };
        setFiles((cur) => [item, ...cur]);
        setSelected(item);
      } catch (e) {
        showToast(e instanceof Error ? e.message : 'Upload failed');
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };

  const remove = async (f: MediaFile) => {
    if (!window.confirm('Delete this image permanently? Posts that use it will show a broken image.')) return;
    const res = await fetch('/api/admin/blog/media', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: f.name }),
    });
    if (res.ok) {
      setFiles((cur) => cur.filter((x) => x.name !== f.name));
      if (selected?.name === f.name) setSelected(null);
      showToast('Image deleted');
    } else showToast('Could not delete image');
  };

  const chosenUrl = selected?.url || (/^https?:\/\//i.test(manualUrl.trim()) ? manualUrl.trim() : '');
  const label = mode === 'insert' ? 'Insert image' : mode === 'featured' ? 'Use as featured image' : 'Use as social image';
  const title = mode === 'insert' ? 'Insert image' : mode === 'featured' ? 'Featured image' : 'Social share image';

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center px-3 py-4">
      <div className="absolute inset-0 bg-black/80" onClick={onClose} />
      <div className="relative w-full max-w-4xl max-h-full flex flex-col bg-[#0a0a0a] border border-white/10 rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
          <h3 className="font-semibold text-lg">{title}</h3>
          <button onClick={onClose} className="text-white/50 hover:text-white text-2xl leading-none cursor-pointer" aria-label="Close">&times;</button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          <div
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); upload(e.dataTransfer.files); }}
            className={`rounded-2xl border-2 border-dashed px-5 py-7 text-center transition ${drag ? 'border-[#60ccf1] bg-[#60ccf1]/10' : 'border-white/15'}`}
          >
            <p className="text-sm text-white/70">Drag images here, or</p>
            <button onClick={() => input.current?.click()} className="mt-3 bg-white text-[#080808] px-5 py-2.5 rounded-xl text-sm font-semibold hover:bg-white/90 cursor-pointer">
              {uploading > 0 ? `Uploading ${uploading}...` : 'Choose files'}
            </button>
            <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple hidden onChange={(e) => { if (e.target.files) upload(e.target.files); e.target.value = ''; }} />
            <p className="text-xs text-white/40 mt-3">JPG, PNG, WebP or GIF. Large photos are resized automatically.</p>
          </div>

          {error && <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-200">{error}</div>}

          {loading ? (
            <div className="h-40 bg-white/[0.03] rounded-xl animate-pulse" />
          ) : files.length === 0 ? (
            !error && <p className="text-sm text-white/40 text-center py-6">No images yet. Upload your first one above.</p>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3">
              {files.map((f) => (
                <div key={f.name} className="group relative">
                  <button
                    onClick={() => { setSelected(f); setManualUrl(''); }}
                    className={`block w-full aspect-square rounded-xl overflow-hidden border-2 cursor-pointer ${selected?.name === f.name ? 'border-[#60ccf1]' : 'border-transparent hover:border-white/30'}`}
                    title={`${f.name} (${kb(f.size)})`}
                  >
                    <img src={f.url} alt="" loading="lazy" className="w-full h-full object-cover" />
                  </button>
                  <button onClick={() => remove(f)} className="absolute top-1.5 right-1.5 hidden group-hover:flex w-6 h-6 items-center justify-center rounded-full bg-black/75 text-red-400 text-sm cursor-pointer" title="Delete image" aria-label="Delete image">&times;</button>
                </div>
              ))}
            </div>
          )}

          <div>
            <label className="text-sm font-medium text-white block mb-2">Or paste an image URL</label>
            <input value={manualUrl} onChange={(e) => { setManualUrl(e.target.value); setSelected(null); }} placeholder="https://..." className={inputCls} />
          </div>
        </div>

        <div className="border-t border-white/[0.08] px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-3">
          {chosenUrl ? (
            <img src={chosenUrl} alt="" className="w-12 h-12 rounded-lg object-cover shrink-0 hidden sm:block" />
          ) : null}
          <input value={alt} onChange={(e) => setAlt(e.target.value)} maxLength={200} placeholder="Alt text: describe the image (good for SEO)" className={`${inputCls} flex-1`} />
          <button
            disabled={!chosenUrl}
            onClick={() => onPick(chosenUrl, alt.trim())}
            className="bg-white text-[#080808] px-5 py-3 rounded-xl text-sm font-semibold hover:bg-white/90 disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            {label}
          </button>
        </div>
      </div>
    </div>
  );
}
