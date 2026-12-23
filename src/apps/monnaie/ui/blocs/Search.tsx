"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { dayMonth, formatSigned, monthName, signedAmount, type Entry } from "../../money";
import { useEditEntry } from "../EntryEditor";
import { Icon } from "../icons";

type Hit = { key: string; group: string; label: string; aside?: string; run: () => void };
const fold = (text: string) => text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

/** ⌘K: a month, a page or a line, from the keyboard. */
export function Search({ entries, months, pages, onMonth }: { entries: Entry[]; months: string[]; pages: { label: string; href: string }[]; onMonth: (month: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const router = useRouter();
  const edit = useEditEntry();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey)) return;
      event.preventDefault();
      if (!document.querySelector("dialog[open]")) dialog.current?.showModal();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const hits = useMemo<Hit[]>(() => {
    const words = fold(query).split(/\s+/).filter(Boolean);
    const match = (text: string) => words.every((w) => fold(text).includes(w));
    const found = [...entries].sort((a, b) => b.date.localeCompare(a.date)).filter((e) => words.length && match(`${e.label} ${e.person ?? ""} ${e.note ?? ""} ${(e.amount / 100).toFixed(2).replace(".", ",")}`));
    return [
      ...[...months].reverse().filter((m) => match(`${monthName(m)} ${m.slice(0, 4)}`)).slice(0, words.length ? 12 : 4).map((m) => ({ key: m, group: "Mois", label: `${monthName(m)} ${m.slice(0, 4)}`, run: () => onMonth(m) })),
      ...pages.filter((p) => match(p.label)).map((p) => ({ key: p.href, group: "Pages", label: p.label, run: () => router.push(p.href) })),
      ...found.slice(0, 30).map((e) => ({ key: e.id, group: "Lignes", label: e.label, aside: `${dayMonth(e.date)} ${e.date.slice(0, 4)}   ${formatSigned(signedAmount(e))}`, run: () => edit?.(e.id) })),
    ];
  }, [query, entries, months, pages, onMonth, router, edit]);
  const at = Math.min(index, hits.length - 1);
  const pick = (hit?: Hit) => {
    if (!hit) return;
    dialog.current?.close();
    hit.run();
  };

  return (
    <>
      <button type="button" className="bl-search" onClick={() => dialog.current?.showModal()}>
        <Icon name="search" size={18} />
        <span>Chercher</span>
        <kbd>⌘K</kbd>
      </button>
      <dialog
        ref={dialog}
        className="bl-palette"
        aria-label="Chercher"
        onClose={() => {
          setQuery("");
          setIndex(0);
        }}
        onClick={(event) => event.target === event.currentTarget && dialog.current?.close()}
        onKeyDown={(event) => {
          if (event.key === "Escape") event.stopPropagation();
          if (event.key === "Enter") {
            event.preventDefault();
            pick(hits[at]);
          }
          const move = { ArrowDown: 1, ArrowUp: -1 }[event.key];
          if (!move || !hits.length) return;
          event.preventDefault();
          const next = (at + move + hits.length) % hits.length;
          setIndex(next);
          dialog.current?.querySelectorAll("li button")[next]?.scrollIntoView({ block: "nearest" });
        }}
      >
        <input
          autoFocus
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setIndex(0);
          }}
          placeholder="Un mois, une page, monoprix, 12,50…"
          aria-label="Chercher un mois, une page ou une ligne"
        />
        <ul>
          {hits.map((hit, i) => (
            <li key={hit.key}>
              {hit.group !== hits[i - 1]?.group && <p>{hit.group}</p>}
              <button type="button" tabIndex={-1} data-on={i === at ? "" : undefined} onPointerMove={() => i !== at && setIndex(i)} onClick={() => pick(hit)}>
                <span>{hit.label}</span>
                {hit.aside && <small>{hit.aside}</small>}
              </button>
            </li>
          ))}
          {!hits.length && <li className="bl-none">Rien ne correspond.</li>}
        </ul>
      </dialog>
    </>
  );
}
