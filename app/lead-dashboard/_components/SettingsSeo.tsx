'use client';

import { Card, Field, inputCls } from './shared';
import { useSiteSettings } from './useSettings';

const KEYS = ['meta_title', 'meta_description', 'og_title', 'og_description', 'og_image'] as const;

function Counter({ value, max }: { value: number; max: number }) {
  return (
    <span className={`text-xs ${value > max ? 'text-amber-300' : 'text-white/40'}`}>
      {value}/{max}
    </span>
  );
}

export default function SettingsSeo({ showToast }: { showToast: (m: string) => void }) {
  const { values, setField, loading, saving, error, dirty, save, reset } = useSiteSettings(KEYS, showToast);

  if (loading) return <div className="h-64 bg-white/[0.03] rounded-2xl animate-pulse" />;

  if (error || !values) {
    return (
      <Card className="p-6">
        <p className="text-red-400 text-sm">{error || 'Could not load settings'}</p>
        <p className="text-xs text-white/50 mt-2">
          Run <code className="text-white/80">supabase-site-settings.sql</code> in the Supabase SQL Editor, then refresh this page.
        </p>
      </Card>
    );
  }

  const title = values.meta_title || 'Page title';
  const desc = values.meta_description || 'Page description';

  return (
    <div className="grid xl:grid-cols-5 gap-4">
      <div className="xl:col-span-3 space-y-4">
        <Card className="p-6 space-y-5">
          <div>
            <h2 className="font-semibold">Search results</h2>
            <p className="text-sm text-white/50 mt-1">The title and description Google shows for your homepage.</p>
          </div>

          <Field label="Meta title" hint="Aim for 50 to 60 characters." right={<Counter value={values.meta_title.length} max={60} />}>
            <input value={values.meta_title} onChange={(e) => setField('meta_title', e.target.value)} className={inputCls} maxLength={200} />
          </Field>

          <Field label="Meta description" hint="Aim for 120 to 160 characters." right={<Counter value={values.meta_description.length} max={160} />}>
            <textarea value={values.meta_description} onChange={(e) => setField('meta_description', e.target.value)} rows={3} maxLength={500} className={`${inputCls} resize-none`} />
          </Field>
        </Card>

        <Card className="p-6 space-y-5">
          <div>
            <h2 className="font-semibold">Social sharing</h2>
            <p className="text-sm text-white/50 mt-1">Used when your link is shared on LinkedIn, Facebook, WhatsApp or X. Leave blank to reuse the meta title and description.</p>
          </div>

          <Field label="Social title">
            <input value={values.og_title} onChange={(e) => setField('og_title', e.target.value)} placeholder={values.meta_title} className={inputCls} maxLength={200} />
          </Field>

          <Field label="Social description">
            <textarea value={values.og_description} onChange={(e) => setField('og_description', e.target.value)} placeholder={values.meta_description} rows={3} maxLength={500} className={`${inputCls} resize-none`} />
          </Field>

          <Field label="Social image URL" hint="Recommended size 1200 x 630 px.">
            <input value={values.og_image} onChange={(e) => setField('og_image', e.target.value)} className={inputCls} maxLength={500} />
          </Field>
        </Card>

        <div className="flex items-center gap-3">
          <button onClick={save} disabled={!dirty || saving} className="bg-white text-[#080808] px-5 py-2.5 rounded-xl text-sm font-semibold hover:bg-white/90 disabled:opacity-40 cursor-pointer">
            {saving ? 'Saving...' : 'Save changes'}
          </button>
          {dirty && (
            <button onClick={reset} className="text-sm text-white/50 hover:text-white cursor-pointer">Discard changes</button>
          )}
        </div>
      </div>

      <div className="xl:col-span-2">
        <div className="xl:sticky xl:top-24 space-y-4">
          <Card className="p-6">
            <p className="text-sm font-semibold mb-4">Google preview</p>
            <div className="bg-white rounded-xl p-4">
              <p className="text-xs text-[#4d5156] truncate">ericanalytics.net</p>
              <p className="text-[18px] leading-snug text-[#1a0dab] mt-1 line-clamp-2">{title.length > 60 ? `${title.slice(0, 60)}...` : title}</p>
              <p className="text-sm text-[#4d5156] mt-1 line-clamp-3">{desc.length > 160 ? `${desc.slice(0, 160)}...` : desc}</p>
            </div>
          </Card>

          <Card className="p-6">
            <p className="text-sm font-semibold mb-4">Social card preview</p>
            <div className="rounded-xl overflow-hidden border border-white/10 bg-white/[0.03]">
              {values.og_image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={values.og_image} alt="" className="w-full aspect-[1200/630] object-cover bg-white/[0.05]" />
              ) : (
                <div className="w-full aspect-[1200/630] bg-white/[0.05]" />
              )}
              <div className="p-3">
                <p className="text-[11px] text-white/40">ericanalytics.net</p>
                <p className="text-sm font-semibold truncate">{values.og_title || title}</p>
                <p className="text-xs text-white/50 line-clamp-2">{values.og_description || desc}</p>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
