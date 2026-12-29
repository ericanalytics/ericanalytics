'use client';

import { useEffect } from 'react';

const KEY = 'ea_attr';
const MAX_AGE = 30 * 864e5;
const PARAMS = ['utm_id', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'fbclid'] as const;

export type Attribution = Partial<Record<(typeof PARAMS)[number] | 'landing_page' | 'referrer', string>>;

// This data is sent with the lead when the contact form is submitted
export function getAttribution(): Attribution {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return {};
    const { ts, data } = JSON.parse(raw);
    if (!ts || Date.now() - ts > MAX_AGE) return {};
    return data || {};
  } catch {
    return {};
  }
}

export default function UtmCapture() {
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      const found: Attribution = {};
      PARAMS.forEach((p) => {
        const v = url.searchParams.get(p);
        if (v) found[p] = v.slice(0, 200);
      });

      const hasParams = Object.keys(found).length > 0;
      const existing = getAttribution();
      const hasExisting = Object.keys(existing).length > 0;

      let referrer = '';
      if (document.referrer) {
        const ref = new URL(document.referrer);
        if (ref.host !== window.location.host) referrer = document.referrer.slice(0, 300);
      }

      // A new campaign link or a visit from another site replaces the stored data;
      // a direct visit keeps the earlier source (30 days)
      if (hasParams || referrer || !hasExisting) {
        const data: Attribution = {
          ...found,
          landing_page: (url.pathname + url.search).slice(0, 300),
          ...(referrer ? { referrer } : {}),
        };
        localStorage.setItem(KEY, JSON.stringify({ ts: Date.now(), data }));
      }
    } catch {
      /* private mode / blocked storage: nothing to do */
    }
  }, []);

  return null;
}
