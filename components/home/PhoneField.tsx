'use client';

import { useEffect, useRef, useState } from 'react';
import { AsYouType, getCountries, getCountryCallingCode, type CountryCode } from 'libphonenumber-js/max';

type Props = {
  country: CountryCode;
  onCountryChange: (c: CountryCode) => void;
  onType: () => void;
  error: string;
};

// Country names are built only when the list is opened (in the browser). Server and browser
// name some countries differently, which causes a hydration error if rendered on both.
function getList() {
  const names = new Intl.DisplayNames(['en'], { type: 'region' });
  return getCountries()
    .map((c) => ({ code: c, name: names.of(c) || c, dial: `+${getCountryCallingCode(c)}` }))
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));
}

export default function PhoneField({ country, onCountryChange, onType, error }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);

  const q = query.trim().toLowerCase();
  const list = open
    ? getList().filter((c) => c.name.toLowerCase().includes(q) || c.dial.includes(q))
    : [];

  const pick = (c: CountryCode) => {
    onCountryChange(c);
    setOpen(false);
    inputRef.current?.focus();
  };

  return (
    <div ref={boxRef} className="relative" onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
      <div className="flex items-center bg-white/[0.04] border border-white/[0.1] rounded-xl transition-all duration-300 focus-within:border-[#60ccf1]/50 focus-within:bg-white/[0.06]">
        <button
          type="button"
          aria-label="Select country code"
          aria-expanded={open}
          onClick={() => {
            setQuery('');
            setOpen(!open);
          }}
          className="shrink-0 pl-4 pr-3 py-3 text-white text-sm border-r border-white/[0.1] cursor-pointer"
        >
          +{getCountryCallingCode(country)} <span className="text-white/40">▾</span>
        </button>
        <input
          ref={inputRef}
          id="phone"
          type="tel"
          name="phone"
          autoComplete="tel-national"
          placeholder="Phone Number"
          maxLength={25}
          required
          aria-invalid={!!error}
          onChange={(e) => {
            onType();
            // A number typed with +countrycode switches the dropdown to that country
            // and the code is removed from the box, so it is not shown twice
            const v = e.target.value.trim();
            if (v.startsWith('+')) {
              const typed = new AsYouType();
              typed.input(v);
              const detected = typed.getCountry();
              if (detected) {
                const national = v.replace(/\D/g, '').slice(getCountryCallingCode(detected).length);
                // Spaces only, no brackets or dashes: (415) 555-2671 -> 415 555 2671
                e.target.value = new AsYouType(detected)
                  .input(national)
                  .replace(/[()-]/g, ' ')
                  .replace(/\s+/g, ' ')
                  .trim();
                if (detected !== country) onCountryChange(detected);
              }
            }
          }}
          className="flex-1 min-w-0 bg-transparent px-3 py-3 text-white text-sm placeholder:text-white/20 outline-none"
        />
      </div>

      {open && (
        <div className="absolute left-0 top-full z-30 mt-2 w-full max-w-sm rounded-xl border border-white/[0.12] bg-[#0d0d0d] shadow-2xl">
          <input
            autoFocus
            type="text"
            aria-label="Search country"
            placeholder="Search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              e.preventDefault(); // do not submit the form from the search box
              if (list[0]) pick(list[0].code);
            }}
            className="w-full bg-transparent border-b border-white/[0.1] px-4 py-3 text-white text-sm placeholder:text-white/30 outline-none"
          />
          <ul className="max-h-60 overflow-y-auto py-1">
            {list.map((c) => (
              <li key={c.code}>
                <button
                  type="button"
                  onClick={() => pick(c.code)}
                  className={`flex w-full justify-between gap-3 px-4 py-2 text-left text-sm text-white hover:bg-white/[0.08] cursor-pointer ${c.code === country ? 'bg-white/[0.06]' : ''}`}
                >
                  <span>{c.name}</span>
                  <span className="text-white/50">{c.dial}</span>
                </button>
              </li>
            ))}
            {!list.length && <li className="px-4 py-2 text-sm text-white/40">No country found</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
