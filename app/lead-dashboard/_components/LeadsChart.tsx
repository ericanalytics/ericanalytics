'use client';

import { useMemo, useRef, useState } from 'react';
import { type Submission } from './shared';

const RANGE_OPTIONS = [7, 14, 30] as const;

const W = 800;
const H = 260;
const PL = 34;
const PR = 14;
const PT = 16;
const PB = 28;

export default function LeadsChart({ rows }: { rows: Submission[] }) {
  const [days, setDays] = useState<(typeof RANGE_OPTIONS)[number]>(14);
  const [hover, setHover] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const series = useMemo(() => {
    const list: { date: Date; key: string; count: number }[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      list.push({ date: d, key: d.toDateString(), count: 0 });
    }
    rows.forEach((r) => {
      const k = new Date(r.created_at).toDateString();
      const item = list.find((x) => x.key === k);
      if (item) item.count += 1;
    });
    return list;
  }, [rows, days]);

  const total = series.reduce((a, d) => a + d.count, 0);
  const avg = total / days;
  const peak = series.reduce((a, d) => (d.count > a.count ? d : a), series[0]);

  const step = Math.max(1, Math.ceil(Math.max(...series.map((d) => d.count), 1) / 4));
  const maxY = step * 4;
  const iw = W - PL - PR;
  const ih = H - PT - PB;

  const x = (i: number) => PL + (series.length === 1 ? iw / 2 : (i * iw) / (series.length - 1));
  const y = (v: number) => PT + ih - (v / maxY) * ih;

  const pts = series.map((d, i) => [x(i), y(d.count)] as const);
  let line = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const cx = (x0 + x1) / 2;
    line += ` C${cx},${y0} ${cx},${y1} ${x1},${y1}`;
  }
  const area = `${line} L${pts[pts.length - 1][0]},${PT + ih} L${pts[0][0]},${PT + ih} Z`;

  const labelEvery = days === 7 ? 1 : days === 14 ? 2 : 5;

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const idx = Math.round(((px - PL) / iw) * (series.length - 1));
    setHover(Math.min(series.length - 1, Math.max(0, idx)));
  };

  const hovered = hover !== null ? series[hover] : null;
  const fmt = (d: Date) => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <p className="text-sm font-semibold">Lead trend</p>
          <p className="text-xs text-white/40 mt-0.5">New enquiries per day</p>
        </div>
        <div className="flex gap-1 bg-white/[0.04] border border-white/10 rounded-lg p-1">
          {RANGE_OPTIONS.map((n) => (
            <button
              key={n}
              onClick={() => setDays(n)}
              className={`px-3 py-1 rounded-md text-xs transition cursor-pointer ${
                days === n ? 'bg-white text-[#080808] font-semibold' : 'text-white/60 hover:text-white'
              }`}
            >
              {n}D
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 mb-4">
        {[
          { label: `Total (${days}d)`, value: String(total) },
          { label: 'Daily average', value: avg.toFixed(1) },
          { label: 'Best day', value: peak.count ? `${fmt(peak.date)} (${peak.count})` : '-' },
        ].map((s) => (
          <div key={s.label} className="bg-white/[0.03] border border-white/[0.06] rounded-xl px-3 py-2.5">
            <p className="text-[11px] text-white/40">{s.label}</p>
            <p className="text-sm font-semibold mt-0.5 truncate">{s.value}</p>
          </div>
        ))}
      </div>

      <div className="relative">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-auto"
          onMouseMove={onMove}
          onMouseLeave={() => setHover(null)}
          role="img"
          aria-label={`Leads per day, last ${days} days`}
        >
          <defs>
            <linearGradient id="lc-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3372f1" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#3372f1" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="lc-line" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#60ccf1" />
              <stop offset="100%" stopColor="#3372f1" />
            </linearGradient>
          </defs>

          {[0, 1, 2, 3, 4].map((t) => (
            <g key={t}>
              <line x1={PL} x2={W - PR} y1={y(t * step)} y2={y(t * step)} stroke="currentColor" strokeOpacity={t === 0 ? 0.15 : 0.06} strokeDasharray={t === 0 ? undefined : '4 4'} />
              <text x={PL - 8} y={y(t * step) + 4} textAnchor="end" fontSize="11" fill="currentColor" fillOpacity="0.4">
                {t * step}
              </text>
            </g>
          ))}

          <path d={area} fill="url(#lc-area)" />
          <path d={line} fill="none" stroke="url(#lc-line)" strokeWidth="2.5" strokeLinecap="round" />

          {series.map((d, i) =>
            i % labelEvery === 0 || i === series.length - 1 ? (
              <text key={d.key} x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="currentColor" fillOpacity="0.4">
                {fmt(d.date)}
              </text>
            ) : null
          )}

          {days <= 14 &&
            series.map((d, i) => (
              <circle key={d.key} cx={x(i)} cy={y(d.count)} r="3" style={{ fill: 'var(--ld-dot, #0a0a0a)' }} stroke="#60ccf1" strokeWidth="2" opacity={d.count ? 1 : 0.35} />
            ))}

          {hover !== null && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={PT} y2={PT + ih} stroke="currentColor" strokeOpacity="0.2" />
              <circle cx={x(hover)} cy={y(series[hover].count)} r="5" fill="#60ccf1" style={{ stroke: 'var(--ld-dot, #0a0a0a)' }} strokeWidth="2" />
            </g>
          )}
        </svg>

        {hovered && hover !== null && (
          <div
            className="pointer-events-none absolute -top-1 -translate-x-1/2 bg-white text-[#080808] rounded-lg px-3 py-1.5 text-xs font-medium shadow-lg whitespace-nowrap"
            style={{ left: `${Math.min(90, Math.max(10, (x(hover) / W) * 100))}%` }}
          >
            {fmt(hovered.date)}: {hovered.count} {hovered.count === 1 ? 'lead' : 'leads'}
          </div>
        )}
      </div>
    </div>
  );
}
