'use client';

import { Card, Field, inputCls } from './shared';
import { useSiteSettings } from './useSettings';

const KEYS = ['gtm_id', 'head_code', 'body_start_code', 'body_end_code'] as const;

const codeCls = `${inputCls} font-mono text-[13px] leading-relaxed resize-y min-h-[140px]`;

export default function SettingsTracking({ showToast }: { showToast: (m: string) => void }) {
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

  const gtmInvalid = values.gtm_id.trim() !== '' && !/^GTM-[A-Z0-9]{4,12}$/i.test(values.gtm_id.trim());

  return (
    <div className="max-w-4xl space-y-4">
      <Card className="p-6 space-y-5">
        <div>
          <h2 className="font-semibold">Google Tag Manager</h2>
          <p className="text-sm text-white/50 mt-1">
            Add your container ID and the head and body snippets are added to every page for you. Clear it to turn GTM off.
          </p>
        </div>

        <Field label="Container ID" hint="Looks like GTM-XXXXXXX">
          <input
            value={values.gtm_id}
            onChange={(e) => setField('gtm_id', e.target.value)}
            placeholder="GTM-XXXXXXX"
            className={`${inputCls} font-mono max-w-xs ${gtmInvalid ? 'border-red-400/50' : ''}`}
            maxLength={20}
          />
          {gtmInvalid && <p className="text-xs text-red-400 mt-1.5">This doesn&apos;t look like a GTM container ID.</p>}
        </Field>
      </Card>

      <Card className="p-6 space-y-5">
        <div>
          <h2 className="font-semibold">Custom tracking code</h2>
          <p className="text-sm text-white/50 mt-1">
            Paste snippets from Meta Pixel, Google Ads, LinkedIn, Clarity, Hotjar or any other tool. They load on every page of your website.
          </p>
        </div>

        <Field label="Head code" hint="Goes inside <head>. Supports <script>, <meta> and <link> tags (for example site verification tags).">
          <textarea value={values.head_code} onChange={(e) => setField('head_code', e.target.value)} spellCheck={false} placeholder="<script>...</script>" className={codeCls} maxLength={20000} />
        </Field>

        <Field label="Body start code" hint="Goes right after the opening <body> tag. Use this for <noscript> fallbacks.">
          <textarea value={values.body_start_code} onChange={(e) => setField('body_start_code', e.target.value)} spellCheck={false} placeholder="<noscript>...</noscript>" className={codeCls} maxLength={20000} />
        </Field>

        <Field label="Body end code" hint="Goes just before the closing </body> tag.">
          <textarea value={values.body_end_code} onChange={(e) => setField('body_end_code', e.target.value)} spellCheck={false} placeholder="<script>...</script>" className={codeCls} maxLength={20000} />
        </Field>

        <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-200">
          Only paste code from sources you trust. It runs for every visitor, and a broken snippet can slow down or break your site.
        </div>
      </Card>

      <div className="flex items-center gap-3">
        <button onClick={save} disabled={!dirty || saving || gtmInvalid} className="bg-white text-[#080808] px-5 py-2.5 rounded-xl text-sm font-semibold hover:bg-white/90 disabled:opacity-40 cursor-pointer">
          {saving ? 'Saving...' : 'Save changes'}
        </button>
        {dirty && <button onClick={reset} className="text-sm text-white/50 hover:text-white cursor-pointer">Discard changes</button>}
      </div>
    </div>
  );
}
