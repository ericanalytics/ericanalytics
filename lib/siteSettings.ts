import { unstable_cache } from 'next/cache';
import { getSupabaseAdmin } from './supabaseAdmin';

export type SiteSettings = {
  meta_title: string;
  meta_description: string;
  og_title: string;
  og_description: string;
  og_image: string;
  gtm_id: string;
  head_code: string;
  body_start_code: string;
  body_end_code: string;
};

export const DEFAULT_SETTINGS: SiteSettings = {
  meta_title: 'Web Analytics Consulting & Conversion Tracking Services',
  meta_description:
    'Expert web analytics consulting services, including Google Analytics, Google Ads, Google Tag Manager, Meta Ads, and web and server-side conversion tracking.',
  og_title: '',
  og_description: '',
  og_image: 'https://ericanalytics.net/images/eric-analytics/og-image.png',
  gtm_id: 'GTM-MDF6XWG7',
  head_code: '',
  body_start_code: '',
  body_end_code: '',
};

export const SETTING_KEYS = Object.keys(DEFAULT_SETTINGS) as (keyof SiteSettings)[];

// Empty fields fall back to the default value
const FALLBACK_IF_EMPTY: (keyof SiteSettings)[] = [
  'meta_title',
  'meta_description',
  'og_image',
];

export function mergeSettings(row: Record<string, unknown> | null): SiteSettings {
  const out: SiteSettings = { ...DEFAULT_SETTINGS };
  if (!row) return out;

  for (const key of SETTING_KEYS) {
    const value = row[key];
    if (typeof value !== 'string') continue;
    if (FALLBACK_IF_EMPTY.includes(key) && !value.trim()) continue;
    out[key] = value;
  }
  return out;
}

const fetchSettings = unstable_cache(
  async () => {
    const { data, error } = await getSupabaseAdmin()
      .from('site_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle();
    if (error) throw error;
    return mergeSettings(data);
  },
  ['site-settings'],
  { tags: ['site-settings'], revalidate: 3600 }
);

// If the table is missing or the DB errors, the site keeps running with default settings
export async function getSiteSettings(): Promise<SiteSettings> {
  try {
    return await fetchSettings();
  } catch (err) {
    console.error('site_settings load failed, using defaults:', err);
    return DEFAULT_SETTINGS;
  }
}
