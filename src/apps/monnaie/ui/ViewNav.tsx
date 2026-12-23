"use client";

import { useEffect, useTransition } from "react";
import { isTyping, playSound } from "@/components/console/sound";
import { Icon } from "./icons";
import { useBusy } from "./motion";

/**
 * Previous / next and "Aujourd'hui" for the month or the year shown, without touching the URL: each one calls a server
 * action that remembers the period and re-renders the page in place. ← / → (or the d-pad) do the same.
 */
export function ViewNav({
  prev,
  next,
  today,
  isToday,
  prevLabel,
  nextLabel,
  todayLabel,
}: {
  prev: () => Promise<void>;
  next: () => Promise<void>;
  today: () => Promise<void>;
  isToday: boolean;
  prevLabel: string;
  nextLabel: string;
  todayLabel: string;
}) {
  const [pending, startTransition] = useTransition();
  useBusy(pending);
  const go = (action: () => Promise<void>) => {
    playSound("tab");
    startTransition(action);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (isTyping(event) || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
      go(event.key === "ArrowLeft" ? prev : next);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className={`flex items-center gap-2 ${pending ? "mn-pending" : ""}`} aria-busy={pending}>
      <button type="button" onClick={() => go(prev)} className="bl-round" aria-label={prevLabel} title={`${prevLabel} (←)`}>
        <Icon name="left" />
      </button>
      <button type="button" onClick={() => go(next)} className="bl-round" aria-label={nextLabel} title={`${nextLabel} (→)`}>
        <Icon name="right" />
      </button>
      {!isToday && (
        <button type="button" onClick={() => go(today)} className="mn-btn mn-btn--dark mn-btn--sm">
          {todayLabel}
        </button>
      )}
    </div>
  );
}
