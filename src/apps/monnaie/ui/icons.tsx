import type { SVGProps } from "react";

// Outline icons of the app, 20 px on a 24 grid.
const PATHS = {
  mois: "M4 5h7v7H4zM13 5h7v4h-7zM13 11h7v8h-7zM4 14h7v5H4z",
  annee: "M4 20V10M10 20V4M16 20v-7M21 20H3",
  epargne: "M4 11a7 5.5 0 0 1 7-5.500h3l3-2v3.500a5 5 0 0 1 1.500 2H20v4h-1.500a6 6 0 0 1-2.500 2.500V19h-3v-1.500h-3V19H7v-3a6 6 0 0 1-3-5zM15 10h.01",
  lignes: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
  objectifs: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.01",
  reglages: "M4 7h9M17 7h3M4 17h3M11 17h9M15 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM9 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  left: "M14.500 6 9 12l5.500 6",
  right: "M9.500 6 15 12l-5.500 6",
  down: "M6 9.500 12 15l6-5.500",
  plus: "M12 5v14M5 12h14",
  close: "M6 6l12 12M18 6 6 18",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4",
  up: "M12 19V5M6 11l6-6 6 6",
  drop: "M12 5v14M6 13l6 6 6-6",
  import: "M12 4v11M7 10.500l5 4.500 5-4.500M4 20h16",
  wallet: "M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 7a2 2 0 0 1 2-2h10v2M16 13.500h.01",
  bot: "M12 4v3M6 7h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zM9 12v1.500M15 12v1.500",
} as const;
export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20, ...props }: { name: IconName; size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0" {...props}>
      <path d={PATHS[name]} />
    </svg>
  );
}
