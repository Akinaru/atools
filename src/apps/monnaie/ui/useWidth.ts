"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Width of a chart's box, to draw it at its real size: its texts stay readable on a phone, where a scaled drawing
 * would shrink them. `initial` is used until the box is measured.
 */
export function useWidth(initial: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(initial);
  useEffect(() => {
    if (!ref.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(Math.round(entry.contentRect.width), 240)));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}
