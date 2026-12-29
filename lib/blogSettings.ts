import { unstable_cache } from 'next/cache';
import { getSupabaseAdmin } from './supabaseAdmin';

export type BlogLayout = 'grid' | 'list';
export type BlogSort = 'newest' | 'oldest' | 'title';

export type BlogSettings = {
  hero_eyebrow: string;
  hero_heading: string;
  hero_subheading: string;
  empty_title: string;
  empty_text: string;

  meta_title: string;
  meta_description: string;
  og_image: string;
  noindex: boolean;

  posts_per_page: number;
  default_layout: BlogLayout;
  default_sort: BlogSort;
  show_featured: boolean;
  show_search: boolean;
  show_categories: boolean;
  show_sort: boolean;
  show_layout_switch: boolean;

  cta_enabled: boolean;
  cta_title: string;
  cta_text: string;
  cta_label: string;
  cta_link: string;

  default_author: string;
};

export const DEFAULT_BLOG_SETTINGS: BlogSettings = {
  hero_eyebrow: 'The Eric Analytics Blog',
  hero_heading: 'Tracking, analytics & ads insights',
  hero_subheading: 'Practical guides on GA4, GTM, Google Ads and Meta tracking, so your numbers can be trusted.',
  empty_title: 'No articles yet',
  empty_text: 'New posts are on the way. Check back soon.',

  meta_title: 'Web Analytics & Conversion Tracking Blog | Eric Analytics',
  meta_description:
    'Guides and insights on Google Analytics 4, Google Tag Manager, Google Ads and Meta conversion tracking, server-side tracking and marketing analytics.',
  og_image: '',
  noindex: false,

  posts_per_page: 9,
  default_layout: 'grid',
  default_sort: 'newest',
  show_featured: true,
  show_search: true,
  show_categories: true,
  show_sort: true,
  show_layout_switch: true,

  cta_enabled: true,
  cta_title: 'Is your tracking telling you the truth?',
  cta_text:
    "Wrong conversion data means wasted ad spend. Let's audit your GA4, GTM and ad-platform tracking and fix what is leaking.",
  cta_label: 'Get a free consultation',
  cta_link: '/#contact',

  default_author: 'Eric Case',
};

export const BLOG_SETTING_KEYS = Object.keys(DEFAULT_BLOG_SETTINGS) as (keyof BlogSettings)[];

// text fields that fall back to the default when left empty
const TEXT_FALLBACK: (keyof BlogSettings)[] = [
  'hero_heading', 'meta_title', 'meta_description', 'cta_title', 'cta_label', 'cta_link', 'default_author', 'empty_title',
];

export function mergeBlogSettings(row: Record<string, unknown> | null): BlogSettings {
  const out: BlogSettings = { ...DEFAULT_BLOG_SETTINGS };
  if (!row) return out;

  for (const key of BLOG_SETTING_KEYS) {
    const def = DEFAULT_BLOG_SETTINGS[key];
    const v = row[key];
    if (typeof def === 'boolean') {
      if (typeof v === 'boolean') (out[key] as boolean) = v;
    } else if (typeof def === 'number') {
      if (typeof v === 'number' && Number.isFinite(v)) (out[key] as number) = v;
    } else if (typeof v === 'string') {
      if (TEXT_FALLBACK.includes(key) && !v.trim()) continue;
      (out[key] as string) = v;
    }
  }
  if (out.default_layout !== 'grid' && out.default_layout !== 'list') out.default_layout = 'grid';
  if (!['newest', 'oldest', 'title'].includes(out.default_sort)) out.default_sort = 'newest';
  out.posts_per_page = Math.min(48, Math.max(3, Math.round(out.posts_per_page)));
  return out;
}

const fetchBlogSettings = unstable_cache(
  async () => {
    const { data, error } = await getSupabaseAdmin().from('blog_settings').select('*').eq('id', 1).maybeSingle();
    if (error) throw error;
    return mergeBlogSettings(data);
  },
  ['blog-settings'],
  { tags: ['blog'], revalidate: 300 }
);

// If the table is missing, the blog still works with the default texts and options
export async function getBlogSettings(): Promise<BlogSettings> {
  try {
    return await fetchBlogSettings();
  } catch (err) {
    console.error('blog_settings load failed, using defaults:', err);
    return DEFAULT_BLOG_SETTINGS;
  }
}
