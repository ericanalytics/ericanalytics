'use client';

import { useCallback, useEffect, useState } from 'react';

export type SettingsKey =
  | 'meta_title'
  | 'meta_description'
  | 'og_title'
  | 'og_description'
  | 'og_image'
  | 'gtm_id'
  | 'head_code'
  | 'body_start_code'
  | 'body_end_code';

type Values<K extends SettingsKey> = Record<K, string>;

export function useSiteSettings<K extends SettingsKey>(
  keys: readonly K[],
  showToast: (msg: string) => void
) {
  const [values, setValues] = useState<Values<K> | null>(null);
  const [saved, setSaved] = useState<Values<K> | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/settings');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not load settings');

      const picked = Object.fromEntries(
        keys.map((k) => [k, String(json.data?.[k] ?? '')])
      ) as Values<K>;
      setValues(picked);
      setSaved(picked);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load settings');
    } finally {
      setLoading(false);
    }
  }, [keys]);

  useEffect(() => {
    load();
  }, [load]);

  const setField = (key: K, value: string) =>
    setValues((v) => (v ? { ...v, [key]: value } : v));

  const dirty =
    !!values && !!saved && keys.some((k) => values[k] !== saved[k]);

  const save = async () => {
    if (!values) return;
    setSaving(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(json.error || 'Could not save changes');
        return;
      }
      setSaved(values);
      showToast('Saved. Live site updated');
    } finally {
      setSaving(false);
    }
  };

  const reset = () => saved && setValues(saved);

  return { values, setField, loading, saving, error, dirty, save, reset, reload: load };
}
