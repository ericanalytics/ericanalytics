import React from 'react';

const ATTR_MAP: Record<string, string> = {
  class: 'className',
  crossorigin: 'crossOrigin',
  nomodule: 'noModule',
  charset: 'charSet',
  'http-equiv': 'httpEquiv',
  referrerpolicy: 'referrerPolicy',
  fetchpriority: 'fetchPriority',
};

const BOOLEAN_ATTRS = new Set(['async', 'defer', 'nomodule']);

function parseAttrs(src: string): Record<string, string | boolean> {
  const props: Record<string, string | boolean> = {};
  const re = /([^\s=<>"'/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  let m: RegExpExecArray | null;

  while ((m = re.exec(src))) {
    const name = m[1].toLowerCase();
    if (name.startsWith('on') || name === 'style') continue;

    const value = m[2] ?? m[3] ?? m[4];
    const key = ATTR_MAP[name] ?? name;
    props[key] = value === undefined || BOOLEAN_ATTRS.has(name) ? true : value;
  }
  return props;
}

/**
 * Renders the tracking code saved from the admin panel on the server.
 * - <script> (inline or src), <meta> and <link> work in both head and body
 * - Other HTML (e.g. <noscript><iframe/></noscript>) is rendered only with mode="body"
 */
export function renderSnippet(
  html: string | undefined,
  id: string,
  mode: 'head' | 'body'
) {
  const code = (html ?? '').trim();
  if (!code) return null;

  const nodes: React.ReactNode[] = [];
  const re =
    /<script\b([^>]*)>([\s\S]*?)<\/script\s*>|<(meta|link)\b([^>]*?)\/?>/gi;
  let last = 0;
  let i = 0;
  let m: RegExpExecArray | null;

  const pushRest = (chunk: string) => {
    if (mode !== 'body' || !chunk.trim()) return;
    nodes.push(
      <div
        key={`${id}-html-${i++}`}
        style={{ display: 'contents' }}
        dangerouslySetInnerHTML={{ __html: chunk }}
      />
    );
  };

  while ((m = re.exec(code))) {
    pushRest(code.slice(last, m.index));

    if (m[3]) {
      const tag = m[3].toLowerCase() as 'meta' | 'link';
      nodes.push(
        React.createElement(tag, { key: `${id}-${i++}`, ...parseAttrs(m[4]) })
      );
    } else {
      const props = parseAttrs(m[1]);
      const inline = m[2];
      nodes.push(
        inline.trim() ? (
          <script
            key={`${id}-${i++}`}
            {...props}
            dangerouslySetInnerHTML={{ __html: inline }}
          />
        ) : (
          <script key={`${id}-${i++}`} {...props} />
        )
      );
    }
    last = re.lastIndex;
  }

  pushRest(code.slice(last));
  return <>{nodes}</>;
}
