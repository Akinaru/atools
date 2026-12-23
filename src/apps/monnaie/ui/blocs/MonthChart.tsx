"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { formatDay, formatMoney, type Cents } from "../../money";
import { formatTick, moneyAxis } from "../axis";

const HEIGHT = 300;
const LEFT = 62;
const TOP = 16;
const BOTTOM = 30;

/** Running total of the chosen figure, day by day, against a usual month; its end can be dragged when it is a forecast. */
export function MonthChart({
  month,
  values,
  usual,
  known,
  day,
  end,
  onDay,
  onPin,
  onEnd,
}: {
  month: string;
  /** Index 0 = the 1st. */
  values: Cents[];
  usual: Cents[] | null;
  known: number;
  day: number;
  /** Expected on the last day, null when there is nothing to forecast. */
  end: Cents | null;
  onDay: (day: number | null) => void;
  onPin: (day: number) => void;
  onEnd: (value: Cents) => void;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [dragging, setDragging] = useState<{ bottom: Cents; top: Cents } | null>(null);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(frame.current!);
    return () => observer.disconnect();
  }, []);

  const days = values.length;
  const own = useMemo(() => moneyAxis([...values.slice(0, known), ...(usual ?? []), ...(end === null ? [] : [end])]), [values, known, usual, end]);
  // The scale holds still while the end is dragged.
  const { top, bottom } = dragging ?? own;
  const ticks = own.ticks.filter((t) => t >= bottom && t <= top);
  const right = end === null ? 14 : 26;
  const x = (d: number) => LEFT + ((d - 1) / (days - 1)) * (width - LEFT - right);
  const y = (v: Cents) => TOP + (1 - (v - bottom) / (top - bottom)) * (HEIGHT - TOP - BOTTOM);
  const path = (list: Cents[]) => list.map((v, i) => `${i ? "L" : "M"}${x(i + 1).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const line = path(values.slice(0, known));
  const now = values[day - 1];
  const habit = usual?.[day - 1];

  const dayAt = (event: PointerEvent) => {
    const px = event.clientX - frame.current!.getBoundingClientRect().left;
    return Math.min(Math.max(Math.round(((px - LEFT) / (width - LEFT - right)) * (days - 1)) + 1, 1), known);
  };
  const drag = (event: PointerEvent) => {
    if (!dragging) return;
    const py = event.clientY - frame.current!.getBoundingClientRect().top;
    const value = dragging.bottom + (1 - (py - TOP) / (HEIGHT - TOP - BOTTOM)) * (dragging.top - dragging.bottom);
    onEnd(Math.min(Math.round(value / 1000) * 1000, values[known - 1]));
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const move = { ArrowLeft: -1, ArrowRight: 1, Home: -99, End: 99 }[event.key];
    if (move === undefined) return;
    event.preventDefault();
    onPin(Math.min(Math.max(day + move, 1), known));
  };
  const tipLeft = x(day);

  return (
    <div ref={frame} className="bl-chart" style={{ height: HEIGHT }}>
      {width > 0 && (
        <>
          <svg
            width={width}
            height={HEIGHT}
            role="slider"
            tabIndex={0}
            aria-label="Jour du mois"
            aria-valuemin={1}
            aria-valuemax={known}
            aria-valuenow={day}
            aria-valuetext={`${formatDay(`${month}-${String(day).padStart(2, "0")}`)} : ${formatMoney(now)}`}
            onKeyDown={onKeyDown}
            onPointerMove={(event) => !dragging && onDay(dayAt(event))}
            onPointerLeave={() => onDay(null)}
            onClick={(event) => onPin(dayAt(event as unknown as PointerEvent))}
          >
            <defs>
              <linearGradient id="bl-fill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="var(--hue)" stopOpacity="0.28" />
                <stop offset="1" stopColor="var(--hue)" stopOpacity="0" />
              </linearGradient>
            </defs>
            <rect width={width} height={HEIGHT} fill="transparent" />
            {ticks.map((t) => (
              <g key={t}>
                <line x1={LEFT} x2={width - right} y1={y(t)} y2={y(t)} stroke={t === 0 && bottom < 0 ? "var(--mn-line-strong)" : "var(--mn-line)"} />
                <text x={LEFT - 12} y={y(t) + 4} textAnchor="end">
                  {formatTick(t)}
                </text>
              </g>
            ))}
            {Array.from({ length: days }, (_, i) => i + 1)
              .filter((d) => d === 1 || (d % 5 === 0 && days - d > 2) || d === days)
              .map((d) => (
                <text key={d} x={x(d)} y={HEIGHT - 6} textAnchor="middle" opacity={Math.abs(d - day) < 2 ? 0 : 1}>
                  {d}
                </text>
              ))}
            {usual && <path d={path(usual)} fill="none" stroke="var(--mn-muted)" strokeWidth="1.5" strokeDasharray="2 5" strokeLinecap="round" />}
            <path d={`${line}L${x(known)},${y(Math.max(bottom, 0))}L${x(1)},${y(Math.max(bottom, 0))}Z`} fill="url(#bl-fill)" />
            <path key={`${month}${values[known - 1]}`} d={line} pathLength={1} className="bl-draw" fill="none" stroke="var(--hue)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
            {end !== null && <line x1={x(known)} y1={y(values[known - 1])} x2={x(days)} y2={y(end)} stroke="var(--hue)" strokeWidth="2.5" strokeDasharray="1 7" strokeLinecap="round" />}
            <line x1={x(day)} x2={x(day)} y1={TOP} y2={HEIGHT - BOTTOM} stroke="var(--mn-line-strong)" />
            {habit !== undefined && <circle cx={x(day)} cy={y(habit)} r="4" fill="var(--mn-panel)" stroke="var(--mn-muted)" strokeWidth="2" />}
            <circle cx={x(day)} cy={y(now)} r="6" fill="var(--hue)" stroke="var(--mn-panel)" strokeWidth="3" />
            <text className="bl-day" x={x(day)} y={HEIGHT - 6} textAnchor="middle">
              {day}
            </text>
          </svg>
          <div className="bl-tip" style={{ left: tipLeft, transform: `translateX(${tipLeft > width * 0.6 ? "calc(-100% - 14px)" : "14px"})` } as CSSProperties}>
            <b>{formatMoney(now)}</b>
            {habit !== undefined && <span>d&apos;habitude {formatMoney(habit)}</span>}
          </div>
          {end !== null && (
            <button
              type="button"
              className="bl-end"
              role="slider"
              aria-label="Reste prévu en fin de mois"
              aria-valuemin={Math.round(bottom / 100)}
              aria-valuemax={Math.round(values[known - 1] / 100)}
              aria-valuenow={Math.round(end / 100)}
              aria-valuetext={formatMoney(end)}
              title="Glisse pour tester une autre fin de mois"
              style={{ left: x(days), top: y(end) }}
              onPointerDown={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
                setDragging({ top: own.top, bottom: Math.min(own.bottom, -own.ticks[1] + own.ticks[0]) });
              }}
              onPointerMove={drag}
              onPointerUp={() => setDragging(null)}
              onPointerCancel={() => setDragging(null)}
              onKeyDown={(event) => {
                const move = { ArrowUp: 1000, ArrowDown: -1000, PageUp: 5000, PageDown: -5000 }[event.key];
                if (!move) return;
                event.preventDefault();
                onEnd(Math.min(end + move, values[known - 1]));
              }}
            />
          )}
        </>
      )}
    </div>
  );
}
