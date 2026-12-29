// Fills source / medium for visits that have no UTM tags, and names the channel (paid, organic, ...)
type Data = Record<string, string>;

const SEARCH: [RegExp, string][] = [
  [/^(www\.)?google\.[a-z.]+$|googlequicksearchbox/, 'google'],
  [/(^|\.)bing\.com$/, 'bing'],
  [/(^|\.)search\.yahoo\.com$/, 'yahoo'],
  [/(^|\.)duckduckgo\.com$/, 'duckduckgo'],
  [/(^|\.)yandex\.[a-z.]+$/, 'yandex'],
  [/(^|\.)baidu\.com$/, 'baidu'],
  [/(^|\.)ecosia\.org$/, 'ecosia'],
];

const SOCIAL: [RegExp, string][] = [
  [/(^|\.)(facebook\.com|fb\.com)$/, 'facebook'],
  [/(^|\.)instagram\.com$/, 'instagram'],
  [/(^|\.)(linkedin\.com|lnkd\.in)$|com\.linkedin/, 'linkedin'],
  [/(^|\.)(twitter\.com|x\.com|t\.co)$/, 'twitter'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube'],
  [/(^|\.)reddit\.com$/, 'reddit'],
  [/(^|\.)pinterest\.[a-z.]+$/, 'pinterest'],
];

function hostOf(url: string) {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return '';
  }
}

function guess(t: Data): [string, string] {
  const landing = t.landing_page || '';
  // Ad click ids = paid visit
  if (t.gclid || /[?&](gbraid|wbraid)=/.test(landing)) return ['google', 'cpc'];
  if (/[?&]msclkid=/.test(landing)) return ['bing', 'cpc'];

  const host = hostOf(t.referrer || '');
  const search = SEARCH.find(([re]) => re.test(host));
  if (search) return [search[1], 'organic'];
  const social = SOCIAL.find(([re]) => re.test(host));
  if (social) return [social[1], 'social'];
  // Facebook adds fbclid to normal (unpaid) links too, so it does not prove an ad click
  if (t.fbclid) return ['facebook', 'social'];
  if (host) return [host.replace(/^www\./, ''), 'referral'];
  return ['direct', 'none'];
}

export function withDefaults(t: Data): Data {
  // UTM tags from the link always win
  if (t.utm_source || t.utm_medium) return t;
  const [utm_source, utm_medium] = guess(t);
  return { ...t, utm_source, utm_medium };
}

export function channelOf(source?: string | null, medium?: string | null): string {
  const s = (source || '').toLowerCase();
  const m = (medium || '').toLowerCase();
  const social = /facebook|instagram|linkedin|twitter|youtube|reddit|pinterest|meta|^(fb|ig|x)$/.test(s);
  if (/^(cpc|ppc|paid.*|cpm|display|banner|retargeting)$/.test(m)) {
    if (/display|banner|cpm/.test(m)) return 'Display';
    return social || m === 'paid_social' || m === 'paidsocial' ? 'Paid Social' : 'Paid Search';
  }
  if (m === 'organic') return 'Organic Search';
  if (/^social/.test(m)) return 'Organic Social';
  if (m === 'email') return 'Email';
  if (m === 'referral') return 'Referral';
  if (s === 'direct' && m === 'none') return 'Direct';
  return 'Other';
}

export function trafficType(source?: string | null, medium?: string | null): string {
  const channel = channelOf(source, medium);
  if (/^(Paid|Display)/.test(channel)) return 'Paid';
  if (channel.startsWith('Organic')) return 'Organic';
  return channel;
}
