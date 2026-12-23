"use client";

import { useState } from "react";
import { dayMonth, formatDay, formatMoney, formatSigned, type Cents } from "../money";
import { formatTick, moneyAxis } from "./axis";
import { useWidth } from "./useWidth";

const H = 230;
const PAD = 60;
const time = (date: string) => Date.parse(date);

/** Value of a tracked livret at each date reported, on a real time axis; unchanged (dashed) since the last one. */
export function ValuationChart({ points, today }: { points: { date: string; value: Cents; change: Cents }[]; today: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const [box, W] = useWidth(720);
  const first = time(points[0].date);
  const last = points[points.length - 1];
  const span = Math.max(time(today > last.date ? today : last.date) - first, 1);
  const { top, ticks } = moneyAxis(points.map((p) => p.value));
  const x = (date: string) => PAD + ((time(date) - first) / span) * (W - PAD - 14);
  const y = (v: Cents) => 12 + (1 - v / top) * (H - 24);
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(p.date).toFixed(1)},${y(p.value).toFixed(1)}`).join("");
  const shown = hover === null ? null : points[hover];

  const onMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const px = event.clientX - event.currentTarget.getBoundingClientRect().left;
    setHover(points.reduce((best, p, i) => (Math.abs(x(p.date) - px) < Math.abs(x(points[best].date) - px) ? i : best), 0));
  };

  return (
    <div ref={box} className="relative">
      <svg viewBox={`0 0 ${W} ${H + 24}`} className="w-full overflow-visible" role="img" aria-label={points.map((p) => `${dayMonth(p.date)} : ${formatMoney(p.value)}`).join(", ")} onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
        <rect width={W} height={H} fill="transparent" />
        {ticks.map((v) => (
          <g key={v}>
            <line x1={PAD} x2={W - 14} y1={y(v)} y2={y(v)} stroke="var(--mn-line)" />
            <text x={PAD - 10} y={y(v) + 4} textAnchor="end" fontSize="12" fill="var(--mn-muted)">
              {formatTick(v)}
            </text>
          </g>
        ))}
        <path d={`${line}L${x(last.date)},${y(0)}L${x(points[0].date)},${y(0)}Z`} fill="var(--k-savings)" opacity="0.12" />
        <path d={line} pathLength={1} fill="none" stroke="var(--k-savings)" strokeWidth="2" strokeLinejoin="round" className="mn-draw" />
        {today > last.date && <line x1={x(last.date)} x2={x(today)} y1={y(last.value)} y2={y(last.value)} stroke="var(--k-savings)" strokeWidth="2" strokeDasharray="4 4" />}
        {points.map((p, i) => {
          // Dates too close to the next one would overlap: the later one wins.
          const next = points[i + 1];
          return (
            <g key={p.date}>
              <circle cx={x(p.date)} cy={y(p.value)} r={hover === i ? 6 : 4.5} fill="var(--k-savings)" stroke="var(--mn-panel)" strokeWidth="2" />
              {(!next || x(next.date) - x(p.date) > 56) && (
                <text x={x(p.date)} y={H + 18} textAnchor={i === 0 ? "start" : x(p.date) > W - 50 ? "end" : "middle"} fontSize="12" fill="var(--mn-muted)">
                  {dayMonth(p.date)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {shown && (
        <div
          className="mn-popover pointer-events-none absolute top-0 z-10 px-3 py-2 text-sm"
          style={{ left: `${(x(shown.date) / W) * 100}%`, transform: x(shown.date) > W * 0.6 ? "translateX(calc(-100% - 12px))" : "translateX(12px)" }}
        >
          <p className="mn-label">{formatDay(shown.date)}</p>
          <p className="mn-display text-base">{formatMoney(shown.value)}</p>
          {hover !== 0 && <p className="text-xs text-[var(--mn-muted)]">{formatSigned(shown.change)} depuis la valeur d&apos;avant</p>}
        </div>
      )}
    </div>
  );
}
