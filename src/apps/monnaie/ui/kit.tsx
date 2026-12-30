import type { CSSProperties, ReactNode } from "react";
import { formatMoney, type Cents } from "../money";
import { Icon } from "./icons";

export const BASE = "/apps/monnaie";

/** Small muted text beside a title. */
export function Tag({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <span className={`mn-label ${className}`}>{children}</span>;
}

/** The app's card. */
export function Panel({ children, className = "", id }: { children: ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={`mn-card min-w-0 p-5 sm:px-[1.375rem] ${className}`}>
      {children}
    </section>
  );
}

export function PanelTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <h2 className="text-[1.0625rem] font-[620] tracking-[-0.01em] text-[var(--mn-text)] first-letter:uppercase">{children}</h2>
      {aside}
    </div>
  );
}

/** A block of money, as wide as what it weighs among its neighbours (put them in <Tiles>). */
export function Tile({ use, label, aside, value, children, weight, lead = false, onClick }: { /** Its colour; none for an account. */ use?: "reste" | "cote" | "plaisir" | "charges"; label: ReactNode; aside?: ReactNode; value: ReactNode; children?: ReactNode; weight: number; lead?: boolean; /** Makes it a button. */ onClick?: () => void }) {
  const Box = onClick ? "button" : "div";
  return (
    <Box type={onClick && "button"} onClick={onClick} className="bl-tile" data-lead={lead ? "" : undefined} data-plain={use ? undefined : ""} style={{ "--tile": `var(--t-${use})`, flexGrow: Math.max(weight, 1) } as CSSProperties}>
      <span className="bl-tile-name">
        {label}
        {aside && <em>{aside}</em>}
      </span>
      <strong>{value}</strong>
      <span className="bl-tile-gap">{children}</span>
    </Box>
  );
}

export const Tiles = ({ children }: { children: ReactNode }) => <div className="bl-tiles bl-tiles--wrap">{children}</div>;

/** A gap with a reference, green or red depending on which way is good. */
export function Delta({ value, goodWhen = "up" }: { value: Cents; goodWhen?: "up" | "down" | "none" }) {
  const tone = goodWhen === "none" || value === 0 ? "" : value > 0 === (goodWhen === "up") ? "mn-badge--good" : "mn-badge--bad";
  return (
    <span className={`mn-badge ${tone}`}>
      {value !== 0 && <Icon name={value > 0 ? "up" : "drop"} size={12} strokeWidth={2.4} />}
      {formatMoney(Math.abs(value))}
    </span>
  );
}

export const buttonClass = (variant: "accent" | "dark" = "accent", size: "md" | "sm" = "md") =>
  `mn-btn ${size === "sm" ? "mn-btn--sm" : ""} ${variant === "dark" ? "mn-btn--dark" : ""}`;

/** Round icon button (arrows, close). */
export const squareClass = () => "mn-square";
