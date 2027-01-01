"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useMemo, useOptimistic, useRef, useState, useTransition, type CSSProperties, type ReactNode } from "react";
import { accountFlow, dayMonth, daysInMonth, formatMoney, formatSigned, getCategory, heldForOthers, MAIN_ACCOUNT, monthName, monthOf, monthShortName, passingDelta, shiftMonth, signedAmount, type AccountNames, type Categories, type Cents, type DebtBalance, type Entry } from "../../money";
import { isTyping } from "@/components/console/sound";
import { addRecurringToMonth, chooseCounted, showMonth } from "../../server/actions";
import { EntryDialog } from "../EntryDialog";
import { EntryEditor, useEditEntry } from "../EntryEditor";
import { ValuationForm } from "../forms";
import { Icon } from "../icons";
import { ActionButton, AnimatedMoney, useBusy } from "../motion";
import { ValuationChart } from "../ValuationChart";
import { averageAt, BUCKET_LABELS, bucketOf, isIn, monthFlow, partsOf, previousMonths, type Bucket, type Counted, type Flow } from "./flow";
import { MonthChart } from "./MonthChart";
import { Search } from "./Search";
import { ThemeButton } from "./theme";

const BASE = "/apps/monnaie";
const PAGES = [
  { label: "Année", href: `${BASE}/annee` },
  { label: "Épargne", href: `${BASE}/epargne` },
  { label: "Lignes", href: `${BASE}/lignes` },
  { label: "Objectifs", href: `${BASE}/objectifs` },
  { label: "Réglages", href: `${BASE}/reglages` },
  { label: "Importer un relevé", href: `${BASE}/reglages/import` },
];
const whole = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const round = (cents: Cents) => whole.format(Math.abs(cents) / 100);
/** The balance is green or red; what is on the accounts or came in has no colour of its own. */
const hue = (bucket: Bucket, minus = false) => {
  const ink = bucket === "total" ? "reste" : bucket === "caution" ? "dette" : bucket === "reste" || bucket === "entre" || bucket === "autres" || bucket === "passage" ? "neutre" : bucket;
  return { "--hue": bucket === "total" && minus ? "var(--mn-red)" : `var(--b-${ink})`, "--tile": bucket === "total" && minus ? "var(--t-moins)" : `var(--t-${ink})` } as CSSProperties;
};
/** The views that take every line in. */
const isWhole = (bucket: Bucket) => bucket === "total" || bucket === "reste";
const isSameMonth = (month: string, date: string) => date.startsWith(month);
const spentAt = (f: Flow, d: number) => f.totals[d].plaisir + f.totals[d].charges;

type Account = { id: string; name: string; emoji: string; type: "courant" | "livret" | "caution"; /** Can be counted in the month. */ countable: boolean; tracked?: boolean; /** End of the month before the first one shown, then of each month. */ values: (Cents | null)[]; /** The same without the money that is not mine, each payment on the day I paid: what the changes come from. */ mine: Cents[]; /** Paid but not debited yet at those dates (negative). */ late: Cents[] };
type Tracked = { id: string; name: string; emoji: string; points: { date: string; value: Cents; change: Cents }[] };

export function Blocs({
  startMonth,
  oldest,
  months,
  today,
  entries,
  categories,
  names,
  accounts,
  counted: saved,
  tracked,
  checkpoint,
  budget,
  budgets,
  pending,
  debts,
}: {
  startMonth: string;
  /** First month with a line. */
  oldest: string;
  months: string[];
  today: string;
  entries: Entry[];
  categories: Categories;
  names: AccountNames;
  accounts: Account[];
  /** Ids of the accounts and livrets the month counts. */
  counted: string[];
  tracked: Tracked[];
  checkpoint: string | null;
  /** Plaisir ceiling of a month, 0 without one. */
  budget: Cents;
  budgets: Record<string, Cents>;
  /** Recurring lines not in the month yet, per month. */
  pending: Record<string, string[]>;
  debts: DebtBalance[];
}) {
  const [month, setMonth] = useState(startMonth);
  const [bucket, setBucket] = useState<Bucket>("total");
  const [category, setCategory] = useState<string | null>(null);
  const [peek, setPeek] = useState<string | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [pin, setPin] = useState<number | null>(null);
  const [onlyWaiting, setOnlyWaiting] = useState(false);
  const [end, setEnd] = useState<Cents | null>(null);
  const page = useRef<HTMLDivElement>(null);
  const [moving, startTransition] = useTransition();
  useBusy(moving);
  const [chosen, setChosen] = useOptimistic(saved);
  const counted = useMemo(() => new Set(chosen), [chosen]);
  const count = (ids: string[]) =>
    startTransition(async () => {
      setChosen(ids);
      await chooseCounted(ids);
    });

  const flows = useMemo(() => {
    const all = entries.map((e) => monthOf(e.date));
    return new Map([...new Set([...all, ...months])].map((m) => [m, monthFlow(entries, m, categories, counted)]));
  }, [entries, months, categories, counted]);
  const { flow, isCurrent, known, past, usualRest } = useMemo(() => {
    const flow = flows.get(month)!;
    const isCurrent = today.startsWith(month);
    // The current month is known up to its last line, not up to today.
    const known = isCurrent ? Math.max(1, ...flow.entries.filter((e) => e.date <= today).map((e) => Number(e.date.slice(8)))) : flow.days;
    const past = previousMonths([...flows.keys()].filter((m) => flows.get(m)!.entries.length), month).map((m) => flows.get(m)!);
    return { flow, isCurrent, known, past, usualRest: Math.max(averageAt(past, flow.days, spentAt) - averageAt(past, known, spentAt), 0) };
  }, [flows, month, today]);

  const day = Math.min(hover ?? pin ?? known, known);
  const now = flow.totals[day];
  const open = isCurrent && known < flow.days;
  const rest = flow.totals[known][bucket];
  const expected = end ?? rest - usualRest;
  const index = months.indexOf(month);
  const shownCategory = peek ?? category;
  const mark = (b: Bucket, id: string) => `${b}/${id}`;

  const curve = useMemo(() => {
    const read = (f: Flow, d: number) => {
      if (!shownCategory) return f.totals[d][bucket];
      return f.slots.find((s) => `${s.bucket}/${s.category.id}` === shownCategory)?.cum[d] ?? 0;
    };
    const list = Array.from({ length: flow.days }, (_, i) => i + 1);
    return { values: list.map((d) => read(flow, Math.min(d, known))), usual: past.length ? list.map((d) => averageAt(past, d, read)) : null };
  }, [flow, past, known, bucket, shownCategory]);

  const choose = (to: Bucket) => {
    setBucket(to);
    setOnlyWaiting(false);
    setEnd(null);
    setCategory(null);
    setPeek(null);
  };
  const goTo = (to: string) => {
    if (to < oldest || to > today.slice(0, 7)) return;
    // Remembered for the other screens; a month out of the 12 at hand comes with its own block.
    startTransition(() => showMonth(isSameMonth(to, today) ? null : to));
    if (!months.includes(to)) return;
    setMonth(to);
    setOnlyWaiting(false);
    setHover(null);
    setPin(null);
    setEnd(null);
    setCategory(null);
    setPeek(null);
    if ((bucket === "caution" || bucket === "dette" || bucket === "autres" || bucket === "passage") && !flows.get(to)!.totals.at(-1)![bucket]) setBucket("total");
  };

  const onArrow = useEffectEvent((event: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step || event.defaultPrevented || isTyping(event) || document.querySelector("dialog[open]")) return;
    goTo(shiftMonth(month, step));
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onArrow(event);
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, []);

  const filtered = category !== null || pin !== null || onlyWaiting || bucket !== "total";
  useEffect(() => {
    if (!filtered) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || document.querySelector("dialog[open]")) return;
      // Escape is also the "back" button of atools: here it clears the filters first.
      event.preventDefault();
      event.stopPropagation();
      setCategory(null);
      setPin(null);
      setOnlyWaiting(false);
      setBucket("total");
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [filtered]);

  // Received for someone and not spent yet, all months together (or paid first, and still to receive).
  const passing = useMemo(() => {
    const until = `${month}-${String(known).padStart(2, "0")}`;
    const list = entries.filter((e) => e.date <= until);
    return { total: heldForOthers(list), onLivrets: list.reduce((n, e) => n + passingDelta(e), 0) };
  }, [entries, month, known]);

  // Seen at the bank, not booked yet, whatever the month.
  const waiting = useMemo(() => {
    const list = entries.filter((e) => e.pending);
    const main = accounts.find((a) => a.id === MAIN_ACCOUNT.id)?.values.at(-1);
    const onMain = list.reduce((n, e) => n + accountFlow(e, MAIN_ACCOUNT.id), 0);
    return { list, onMain, atBank: main == null ? null : main - onMain, old: list.filter((e) => (Date.parse(today) - Date.parse(e.date)) / 86_400_000 > 10).length };
  }, [entries, accounts, today]);

  const label = shownCategory ? flow.slots.find((s) => mark(s.bucket, s.category.id) === shownCategory)?.category.label : null;
  const chartBucket: Bucket = shownCategory ? (shownCategory.split("/")[0] as Bucket) : bucket;
  const forecasting = open && isWhole(bucket) && !shownCategory;
  const daysLeft = flow.days - known;

  return (
      <EntryEditor entries={entries} categories={categories} names={names}>
        <div ref={page}>
          <header className="bl-top">
            <button type="button" className="bl-round" onClick={() => goTo(shiftMonth(month, -1))} disabled={month <= oldest} aria-label="Mois précédent">
              <Icon name="left" />
            </button>
            <button type="button" className="bl-round" onClick={() => goTo(shiftMonth(month, 1))} disabled={isCurrent} aria-label="Mois suivant">
              <Icon name="right" />
            </button>
            <h1>
              {monthName(month)} {month.slice(0, 4)}
            </h1>
            <p className="bl-status">
              {day !== known ? (
                <>
                  Au soir du {day}
                  {pin !== null && hover === null && (
                    <button type="button" className="bl-link" onClick={() => setPin(null)}>
                      Revenir au {known}
                    </button>
                  )}
                </>
              ) : open ? (
                <>
                  À jour au {known}
                  {Number(today.slice(8)) - known >= 4 && <Link href={`${BASE}/reglages/import`}>Importer la suite</Link>}
                </>
              ) : !isCurrent ? (
                <button type="button" className="bl-link" onClick={() => goTo(today.slice(0, 7))}>
                  Revenir à ce mois-ci
                </button>
              ) : null}
            </p>
            <div className="bl-tools">
              <Search entries={entries} months={months} pages={PAGES} onMonth={goTo} />
              <ThemeButton />
              <EntryDialog categories={categories} names={names} defaultDate={isCurrent ? today : `${month}-01`} hotkey people={[...new Set(entries.flatMap((e) => (e.person ? [e.person] : [])))]} />
            </div>
          </header>

          {pending[month]?.length > 0 && (
            <div className="bl-notice">
              <p>
                Pas encore dans ce mois : {pending[month].join(", ")}
              </p>
              <ActionButton action={addRecurringToMonth.bind(null, month)} className="mn-btn mn-btn--dark mn-btn--sm">
                Ajouter au mois
              </ActionButton>
            </div>
          )}

          <Tiles accounts={accounts} counted={counted} onCount={count} at={day === known ? index + 1 : null} budget={budget} flow={flow} past={past} day={day} now={now} open={isCurrent} bucket={bucket} live={hover !== null} onChoose={choose} />

          {isCurrent && waiting.list.length > 0 && (
            <div className="bl-notice">
              <p>
                <b>
                  {waiting.list.length} opération{waiting.list.length > 1 ? "s" : ""} en cours : {formatSigned(waiting.list.reduce((n, e) => n + signedAmount(e), 0))}
                </b>
                , déjà dans ton bilan.
                {waiting.atBank !== null && waiting.onMain !== 0 && ` Ta banque affiche ${formatMoney(waiting.atBank)}, il y aura ${formatMoney(waiting.atBank + waiting.onMain)}.`}
                {waiting.old > 0 && ` ${waiting.old} attend${waiting.old > 1 ? "ent" : ""} depuis plus de 10 jours : à supprimer si l'achat n'est jamais passé.`}
              </p>
              <button type="button" className="mn-btn mn-btn--dark mn-btn--sm" aria-pressed={onlyWaiting} onClick={() => setOnlyWaiting(!onlyWaiting)}>
                {onlyWaiting ? "Toutes les lignes" : "Voir"}
              </button>
            </div>
          )}
          {passing.total !== 0 && (
            <div className="bl-notice">
              <p>
                <b>{formatMoney(Math.abs(passing.total))} de passage</b>{" "}
                {passing.total > 0 ? `sur tes comptes${passing.onLivrets > 0 ? `, dont ${formatMoney(passing.onLivrets)} sur tes livrets` : ""} : pas à toi, donc pas comptés dans ton bilan.` : "avancés : on te les doit, ils ne comptent pas dans ton bilan."}
              </p>
              {flow.entries.some((e) => bucketOf(e) === "passage") && (
                <button type="button" className="mn-btn mn-btn--dark mn-btn--sm" onClick={() => choose(bucket === "passage" ? "total" : "passage")}>
                  {bucket === "passage" ? "Revenir au bilan" : "Voir"}
                </button>
              )}
            </div>
          )}

          <div className="bl-grid">
            <Card
              className="bl-w8 bl-main"
              title={label ?? (bucket === "total" ? "Ton bilan, jour après jour" : `${BUCKET_LABELS[bucket]}, jour après jour`)}
              aside={
                forecasting ? (
                  <span className="bl-forecast">
                    <span>
                      Tu finirais à <b data-tone={expected < 0 ? "bad" : undefined}>{formatSigned(expected)}</b> au {flow.days}
                    </span>
                    <small>
                      en dépensant {round((rest - expected) / daysLeft)} par jour{end === null ? ", comme d'habitude" : ""}
                      {end !== null && (
                        <button type="button" className="bl-link" onClick={() => setEnd(null)}>
                          Annuler
                        </button>
                      )}
                    </small>
                  </span>
                ) : (
                  <span className="bl-key">
                    <i /> mois habituel
                  </span>
                )
              }
              style={hue(chartBucket, now[chartBucket] < 0)}
            >
              <MonthChart month={month} values={curve.values} usual={curve.usual} known={known} day={day} end={forecasting ? expected : null} onDay={setHover} onPin={(d) => setPin(d === known ? null : d)} onEnd={setEnd} />
            </Card>

            <Accounts accounts={accounts} index={index + 1} months={months} checkpoint={checkpoint} isCurrent={isCurrent} />

            <CategoryCard budgets={budgets} flow={flow} past={past} day={day} bucket={bucket} selected={category} onPeek={setPeek} onSelect={(id) => setCategory(id === category ? null : id)} />
            <Calendar flow={flow} known={known} day={day} bucket={chartBucket} category={shownCategory} onDay={setHover} onPin={(d) => setPin(d === pin || d === known ? null : d)} />
            <Lines counted={counted} waiting={onlyWaiting ? waiting.list : null} flow={flow} categories={categories} day={pin} bucket={bucket} category={category} title={label && category ? label : null} onClear={filtered ? () => { choose("total"); setPin(null); } : null} />

            <Months flows={months.map((m) => flows.get(m)!)} month={month} bucket={bucket} wide={tracked.length === 0} onOpen={(m) => { goTo(m); page.current?.scrollIntoView({ behavior: "smooth" }); }} />
            {tracked.map((t) => (
              <TrackedCard key={t.id} account={t} today={today} />
            ))}
            {debts.length > 0 && <Debts debts={debts} />}
          </div>
        </div>
      </EntryEditor>
  );
}

function Card({ title, aside, children, className = "", style }: { title: ReactNode; aside?: ReactNode; children: ReactNode; className?: string; style?: CSSProperties }) {
  return (
    <section className={`bl-card ${className}`} style={style}>
      <header>
        <h2>{title}</h2>
        {aside}
      </header>
      {children}
    </section>
  );
}

/**
 * First how the month ends, livrets, current accounts and cautions together, and where that money is; then, smaller, why.
 * The chosen one drives the rest of the page.
 */
function Tiles({ accounts, counted, onCount, at, budget, flow, past, day, now, open, bucket, live, onChoose }: { accounts: Account[]; counted: Counted; onCount: (ids: string[]) => void; /** Index of the balances at the end of what is shown, null for an earlier day. */ at: number | null; budget: Cents; flow: Flow; past: Flow[]; day: number; now: Flow["totals"][number]; open: boolean; bucket: Bucket; live: boolean; onChoose: (bucket: Bucket) => void }) {
  const usual = (b: Bucket) => averageAt(past, day, (f, d) => f.totals[d][b]);
  const money = (value: Cents) => (live ? formatSigned(value) : <AnimatedMoney value={value} duration={450} signed />);
  const tab = (b: Bucket) => ({ type: "button" as const, role: "tab", "aria-selected": b === bucket, onClick: () => onChoose(b) });
  const minus = now.total < 0;
  const why = (["entre", "charges", "plaisir", "dette", "autres"] as const).filter((b) => (b !== "dette" && b !== "autres") || flow.totals.at(-1)![b] !== 0);
  const versus = (b: Bucket) => {
    const gap = Math.abs(now[b]) - Math.abs(usual(b));
    return b === "autres" ? "virements avec ceux que tu ne comptes pas" : !past.length || b === "dette" ? "" : Math.abs(gap) < 500 ? "comme d'habitude" : `${round(gap)} de ${gap > 0 ? "plus" : "moins"} que d'habitude`;
  };
  const side = (type: Account["type"]) => {
    const options = accounts.filter((a) => a.type === type && a.countable);
    const on = options.filter((a) => counted.has(a.id));
    const balance = at === null || !on.length ? null : on.reduce((n, a) => n + (a.values[at] ?? 0), 0);
    return {
      name: on.length === 1 ? on[0].name : BUCKET_LABELS[type === "livret" ? "cote" : "reste"],
      solde: balance !== null && <>, <Solde accounts={on} at={at!} month={flow.month} open={open} /></>,
      choice: <CountChoice options={options} counted={counted} onCount={onCount} label={type === "livret" ? "Livrets comptés" : "Comptes courants comptés"} />,
    };
  };
  const livrets = side("livret");
  const courants = side("courant");
  const cautions = flow.totals.at(-1)!.caution !== 0;
  return (
    <div role="tablist" aria-label="L'argent du mois">
      <div className="bl-sum" data-cautions={cautions ? "" : undefined}>
        <button {...tab("total")} className="bl-tile" data-lead="" style={hue("total", minus)}>
          <span className="bl-tile-name">
            Bilan {/^[ao]/.test(monthName(flow.month)) ? "d'" : "de "}
            {monthName(flow.month)}
            <em className="bl-verdict">{minus ? "En négatif" : "En positif"}</em>
          </span>
          <strong>{money(now.total)}</strong>
          <span className="bl-tile-gap">{past.length > 0 && `D'habitude${open ? " à cette date" : ""} : ${formatSigned(usual("total"))}`}</span>
        </button>
        <span aria-hidden>=</span>
        <div className="bl-counted">
        <button {...tab("cote")} className="bl-tile" style={hue("cote")}>
          <span className="bl-tile-name">{livrets.name}</span>
          <strong>{money(now.cote)}</strong>
          <span className="bl-tile-gap">{now.cote > 0 ? "mis de côté" : now.cote < 0 ? "repris" : "rien versé"}{livrets.solde}</span>
        </button>
        {livrets.choice}
        </div>
        <span aria-hidden>+</span>
        <div className="bl-counted">
        <button {...tab("reste")} className="bl-tile" data-plain="" style={hue("reste")}>
          <span className="bl-tile-name">{courants.name}</span>
          <strong data-tone={now.reste < 0 ? "bad" : undefined}>{money(now.reste)}</strong>
          <span className="bl-tile-gap">{now.reste < 0 ? "en moins" : "en plus"} sur le mois{courants.solde}</span>
        </button>
        {courants.choice}
        </div>
        {cautions && (
          <>
            <span aria-hidden>+</span>
            <button {...tab("caution")} className="bl-tile bl-cautions" style={hue("caution")}>
              <span className="bl-tile-name">{BUCKET_LABELS.caution}</span>
              <strong>{money(now.caution)}</strong>
              <span className="bl-tile-gap">{now.caution > 0 ? "versé, à récupérer" : now.caution < 0 ? "rendu ou retenu" : "pas encore versé"}</span>
            </button>
          </>
        )}
      </div>
      <div className="bl-why">
        {why.map((b) => (
          <button key={b} {...tab(b)} style={hue(b)}>
            <span>
              <i aria-hidden />
              {BUCKET_LABELS[b]}
            </span>
            <b>{money(b === "entre" || b === "dette" || b === "autres" ? now[b] : -now[b])}</b>
            <small>{b === "plaisir" && budget > 0 ? (now.plaisir > budget ? `budget dépassé de ${round(now.plaisir - budget)}` : `encore ${round(budget - now.plaisir)} sur ${round(budget)}`) : versus(b)}</small>
          </button>
        ))}
      </div>
    </div>
  );
}

/** The balance of a tile; hovered, how it got there since the end of the month before. */
function Solde({ accounts, at, month, open }: { accounts: Account[]; at: number; month: string; open: boolean }) {
  const sum = (read: (a: Account) => Cents) => accounts.reduce((n, a) => n + read(a), 0);
  const bank = (i: number) => sum((a) => a.values[i] ?? 0);
  const late = (i: number) => sum((a) => a.late[i]);
  const before = bank(at - 1) + late(at - 1);
  const change = sum((a) => a.mine[at] - a.mine[at - 1]);
  const passing = bank(at) + late(at) - before - change;
  const previous = monthName(shiftMonth(month, -1));
  const money = (value: Cents) => <b data-tone={value < 0 ? "bad" : undefined}>{formatMoney(value)}</b>;
  return (
    <span className="bl-solde">
      solde : {money(bank(at))}
      <span className="bl-origin mn-popover">
        <span>Fin {previous} {money(before)}</span>
        <span>En {monthName(month)} <b>{formatSigned(change)}</b></span>
        {passing !== 0 && <span>De passage, pas à toi <b>{formatSigned(passing)}</b></span>}
        {late(at) !== 0 && <span>Payé, débité le mois d&apos;après <b>{formatSigned(-late(at))}</b></span>}
        <span>{open ? "Aujourd'hui" : `Fin ${monthName(month)}`} {money(bank(at))}</span>
        {late(at - 1) !== 0 && <small>Fin {previous}, ta banque affichait {formatMoney(bank(at - 1))} : {formatMoney(Math.abs(late(at - 1)))} d&apos;achats n&apos;étaient pas encore débités.</small>}
      </span>
    </span>
  );
}

/** The button on a tile that chooses which accounts it adds up. At least one account stays counted overall. */
function CountChoice({ options, counted, onCount, label }: { options: Account[]; counted: Counted; onCount: (ids: string[]) => void; label: string }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // Before the page's own Escape (filters, back).
      event.preventDefault();
      event.stopImmediatePropagation();
      setOpen(false);
      root.current?.querySelector("button")?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [open]);
  return (
    <div ref={root} className="bl-choice">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={label} title={label}>
        <Icon name="reglages" size={18} />
      </button>
      {open && (
        <fieldset className="mn-popover">
          <legend className="sr-only">{label}</legend>
          {options.map((a) => (
            <label key={a.id}>
              <input
                type="checkbox"
                checked={counted.has(a.id)}
                disabled={counted.size === 1 && counted.has(a.id)}
                onChange={(event) => onCount(event.target.checked ? [...counted, a.id] : [...counted].filter((id) => id !== a.id))}
              />
              <span aria-hidden>{a.emoji}</span>
              {a.name}
            </label>
          ))}
        </fieldset>
      )}
    </div>
  );
}

function Accounts({ accounts, index, months, checkpoint, isCurrent }: { accounts: Account[]; index: number; months: string[]; checkpoint: string | null; isCurrent: boolean }) {
  const [on, setOn] = useState<string | null>(null);
  // Balances are the real ones; their changes leave out the money that is not mine.
  const rows = accounts.map((a) => ({ ...a, value: a.values[index] ?? 0, change: a.mine[index] - a.mine[index - 1] })).sort((a, b) => Number(!!a.tracked) - Number(!!b.tracked) || b.value - a.value);
  const totals = accounts[0]?.values.map((_, i) => accounts.reduce((n, a) => n + (a.values[i] ?? 0), 0)) ?? [];
  const shown = rows.find((a) => a.id === on);
  const line = shown ? shown.values.map((v) => v ?? 0) : totals;
  const change = shown ? shown.change : rows.reduce((n, a) => n + a.change, 0);
  const top = Math.max(...line, 1);
  const bottom = Math.min(...line, 0);
  const x = (i: number) => (i / Math.max(line.length - 1, 1)) * 292 + 4;
  const y = (v: Cents) => 4 + (1 - (v - bottom) / (top - bottom)) * 56;
  return (
    <Card className="bl-w4 bl-accounts" title={shown ? shown.name : "Tous tes comptes"} aside={<span className="bl-soft">{isCurrent ? "aujourd'hui" : `fin ${monthName(months[index - 1])}`}</span>}>
      <p className="bl-total">
        <strong>{shown ? formatMoney(shown.value) : <AnimatedMoney value={line[index] ?? 0} />}</strong>
        <span data-tone={change >= 0 ? "good" : "bad"}>{formatSigned(change)}</span>
      </p>
      <svg viewBox="0 0 300 64" className="bl-spark" aria-hidden preserveAspectRatio="none">
        <path d={line.map((v, i) => `${i ? "L" : "M"}${x(i)},${y(v)}`).join("")} fill="none" stroke="var(--mn-text)" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <ul onPointerLeave={() => setOn(null)}>
        {rows.map((a) => (
          <li key={a.id} onPointerEnter={() => setOn(a.id)} data-on={on === a.id ? "" : undefined}>
            <span aria-hidden>{a.emoji}</span>
            <span>
              {a.name}
              {a.id === "courant" && checkpoint && isCurrent && <Link href={`${BASE}/reglages/pointages`}>pointé le {dayMonth(checkpoint)}</Link>}
            </span>
            <b data-tone={a.value < 0 ? "bad" : undefined}>{formatMoney(a.value)}</b>
            <small>{a.change ? formatSigned(a.change) : ""}</small>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function CategoryCard({ budgets, flow, past, day, bucket, selected, onPeek, onSelect }: { budgets: Record<string, Cents>; flow: Flow; past: Flow[]; day: number; bucket: Bucket; selected: string | null; onPeek: (id: string | null) => void; onSelect: (id: string) => void }) {
  const [all, setAll] = useState(false);
  const only = bucket === "plaisir" || bucket === "charges" ? bucket : null;
  const rows = flow.slots
    .filter((s) => (!only || s.bucket === only) && s.cum[flow.days] > 0)
    .map((s) => {
      const id = `${s.bucket}/${s.category.id}`;
      return { id, bucket: s.bucket, category: s.category, value: s.cum[day], ceiling: s.bucket === "plaisir" ? budgets[s.category.id] : undefined, usual: averageAt(past, day, (f, d) => f.slots.find((o) => `${o.bucket}/${o.category.id}` === id)?.cum[d] ?? 0) };
    })
    .sort((a, b) => b.value - a.value);
  const most = Math.max(...rows.map((r) => Math.max(r.value, r.usual, r.ceiling ?? 0)), 1);
  const shown = all ? rows : rows.slice(0, 7);
  return (
    <Card className="bl-w4" title={only ? `${BUCKET_LABELS[only]} par poste` : "Où ça part"} aside={past.length > 0 && <span className="bl-key bl-key-tick"><i /> d&apos;habitude</span>}>
      <ul className="bl-cats" onPointerLeave={() => onPeek(null)}>
        {shown.map((r) => {
          const gap = r.value - r.usual;
          return (
            <li key={r.id}>
              <button type="button" aria-pressed={selected === r.id} style={hue(r.bucket)} onPointerEnter={(event) => event.pointerType === "mouse" && onPeek(r.id)} onClick={() => onSelect(r.id)}>
                <span aria-hidden>{r.category.emoji}</span>
                <span className="bl-cat-name">{r.category.label}</span>
                {r.ceiling ? (
                  <small data-tone={r.value > r.ceiling ? "bad" : undefined}>sur {round(r.ceiling)}</small>
                ) : (
                  past.length > 0 && Math.abs(gap) >= 500 && <small data-tone={gap > 0 ? "bad" : "good"}>{gap > 0 ? "+" : "−"}{round(gap)}</small>
                )}
                <b>{formatMoney(r.value)}</b>
                <span className="bl-bar" aria-hidden>
                  <i style={{ width: `${(r.value / most) * 100}%` }} />
                  {r.ceiling && <u style={{ left: `${(r.ceiling / most) * 100}%` }} />}
                  {past.length > 0 && r.usual > 0 && <em style={{ left: `${(r.usual / most) * 100}%` }} />}
                </span>
              </button>
            </li>
          );
        })}
        {!rows.length && <li className="bl-none">Aucune dépense ce mois-ci.</li>}
      </ul>
      {rows.length > 7 && (
        <button type="button" className="bl-link" onClick={() => setAll(!all)}>
          {all ? "Voir moins" : `Voir les ${rows.length - 7} autres`}
        </button>
      )}
    </Card>
  );
}

/** The month as a calendar: the more a day weighs, the fuller its cell. */
function Calendar({ flow, known, day, bucket, category, onDay, onPin }: { flow: Flow; known: number; day: number; bucket: Bucket; category: string | null; onDay: (day: number | null) => void; onPin: (day: number) => void }) {
  const read = (d: number) => {
    if (category) return flow.slots.find((s) => `${s.bucket}/${s.category.id}` === category)?.cum[d] ?? 0;
    return isWhole(bucket) ? spentAt(flow, d) : flow.totals[d][bucket];
  };
  const amounts = Array.from({ length: flow.days }, (_, i) => read(i + 1) - read(i));
  const most = Math.sqrt(Math.max(...amounts.map(Math.abs), 1));
  const first = (new Date(Number(flow.month.slice(0, 4)), Number(flow.month.slice(5)) - 1, 1).getDay() + 6) % 7;
  const empty = amounts.slice(0, known).filter((a) => !a).length;
  return (
    <Card className="bl-w4" title="Jour par jour" aside={<span className="bl-soft">{empty} jour{empty > 1 ? "s" : ""} sans rien</span>} style={hue(isWhole(bucket) ? "charges" : bucket)}>
      <div className="bl-cal" data-neutral={isWhole(bucket) && !category ? "" : undefined} onPointerLeave={() => onDay(null)}>
        {["L", "M", "M", "J", "V", "S", "D"].map((d, i) => (
          <span key={i} aria-hidden>
            {d}
          </span>
        ))}
        {amounts.map((amount, i) => (
          <button
            key={i}
            type="button"
            disabled={i + 1 > known}
            aria-pressed={i + 1 === day}
            aria-label={`Le ${i + 1} : ${formatMoney(amount)}`}
            style={{ gridColumnStart: i === 0 ? first + 1 : undefined, "--part": `${amount ? 14 + (Math.sqrt(Math.abs(amount)) / most) * 86 : 0}%` } as CSSProperties}
            onPointerEnter={(event) => event.pointerType === "mouse" && onDay(i + 1)}
            onClick={() => onPin(i + 1)}
          >
            <span>{i + 1}</span>
            {amount !== 0 && <b>{Math.abs(amount) < 100 ? "<1" : new Intl.NumberFormat("fr-FR").format(Math.round(amount / 100))}</b>}
          </button>
        ))}
      </div>
    </Card>
  );
}

function Lines({ counted, waiting, flow, categories, day, bucket, category, title, onClear }: { counted: Counted; /** Shown instead of the month's lines. */ waiting: Entry[] | null; flow: Flow; categories: Categories; day: number | null; bucket: Bucket; category: string | null; title: string | null; onClear: (() => void) | null }) {
  const edit = useEditEntry();
  const list = (waiting ?? flow.entries)
    .filter((e) => waiting || ((day === null || Number(e.date.slice(8)) === day) && isIn(e, bucket, counted) && (!category || `${bucketOf(e)}/${getCategory(e.kind, e.category, categories).id}` === category)))
    .sort((a, b) => b.date.localeCompare(a.date) || b.amount - a.amount);
  const what = waiting ? "En cours à la banque" : title ?? (bucket === "total" ? "Les lignes" : BUCKET_LABELS[bucket]);
  return (
    <Card
      className="bl-w4 bl-lines"
      title={day === null || waiting ? what : `${what} du ${day}`}
      aside={
        onClear ? (
          <button type="button" className="bl-link" onClick={onClear}>
            Tout voir
          </button>
        ) : (
          <span className="bl-soft">{list.length}</span>
        )
      }
    >
      <ul>
        {list.map((e) => {
          const c = getCategory(e.kind, e.category, categories);
          // Between two accounts counted, nothing is won nor lost; nor with money that is not mine, wherever it goes.
          const parts = partsOf(e, counted);
          const amount = waiting || e.kind === "passage" ? signedAmount(e) : bucket === "cote" ? parts.livret : bucket === "reste" ? parts.compte : bucket === "autres" ? parts.autres : bucket === "caution" ? parts.caution : parts.compte + parts.livret + parts.caution;
          const moved = amount === 0 || (isWhole(bucket) && !waiting && e.kind === "passage");
          return (
            <li key={e.id}>
              <button type="button" onClick={() => edit?.(e.id)} style={hue(bucketOf(e))}>
                <span className="bl-emoji" aria-hidden>
                  {c.emoji}
                </span>
                <span>
                  <b>{e.label}</b>
                  <small>
                    {dayMonth(e.date)}, {c.label.toLowerCase()}
                    {e.pending && ", en cours"}
                  </small>
                </span>
                <strong data-tone={amount > 0 && !moved ? "good" : undefined} className={moved ? "bl-moved" : undefined}>{moved ? formatMoney(e.amount) : formatSigned(amount)}</strong>
              </button>
            </li>
          );
        })}
        {!list.length && <li className="bl-none">Aucune ligne {day === null ? "ici" : "ce jour-là"}.</li>}
      </ul>
    </Card>
  );
}

/** 12 months of the chosen figure, above or below zero. */
function Months({ flows, month, bucket, wide, onOpen }: { flows: Flow[]; month: string; bucket: Bucket; wide: boolean; onOpen: (month: string) => void }) {
  const [on, setOn] = useState<string | null>(null);
  const rows = flows.map((f) => ({ month: f.month, totals: f.totals[daysInMonth(f.month)] }));
  const top = Math.max(...rows.map((r) => r.totals[bucket]), 0);
  const bottom = Math.min(...rows.map((r) => r.totals[bucket]), 0);
  const span = top - bottom || 1;
  const zero = (-bottom / span) * 100;
  const { month: shownMonth, totals: shown } = rows.find((r) => r.month === (on ?? month)) ?? rows.at(-1)!;
  const sum = rows.reduce((n, r) => n + r.totals[bucket], 0);
  return (
    <Card
      className={wide ? "bl-w12" : "bl-w7"}
      title={bucket === "total" ? "Ton bilan, mois par mois" : `${BUCKET_LABELS[bucket]}, mois par mois`}
      aside={
        <span className="bl-soft">
          {bucket === "total" && on ? `${monthName(shownMonth)} : livrets ${formatSigned(shown.cote)}, courants ${formatSigned(shown.reste)}${shown.caution ? `, cautions ${formatSigned(shown.caution)}` : ""}` : `${formatSigned(sum)} sur ${rows.length} mois`}
        </span>
      }
    >
      <div className="bl-months" onPointerLeave={() => setOn(null)}>
        {rows.map((r) => {
          const value = r.totals[bucket];
          const height = (Math.abs(value) / span) * 100;
          return (
            <button key={r.month} type="button" aria-current={r.month === month ? "true" : undefined} aria-label={`Ouvrir ${monthName(r.month)} : ${formatSigned(value)}`} onPointerEnter={() => setOn(r.month)} onClick={() => onOpen(r.month)}>
              <span style={{ ...hue(bucket, value < 0), "--zero": `${zero}%` } as CSSProperties}>
                <i data-minus={value < 0 ? "" : undefined} style={{ bottom: `${value < 0 ? zero - height : zero}%`, height: `${height}%` }} />
                <b style={value < 0 ? { top: `${100 - zero + height}%` } : { bottom: `${zero + height}%` }}>
                  {value < 0 ? "−" : ""}
                  {new Intl.NumberFormat("fr-FR").format(Math.round(Math.abs(value) / 100))}
                </b>
              </span>
              {monthShortName(r.month).replace(".", "")}
            </button>
          );
        })}
      </div>
    </Card>
  );
}

/** Who owes what, whatever the month. */
const Debts = ({ debts }: { debts: DebtBalance[] }) => (
  <Card className="bl-w12" title="Dettes en cours" aside={<span className="bl-soft">toutes périodes</span>}>
    <ul className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
      {debts.map((d) => (
        <li key={d.person} className="mn-inset flex items-center justify-between gap-3 px-4 py-3">
          <span className="min-w-0">
            <b className="block truncate text-[var(--mn-text)]">{d.person}</b>
            <span className="bl-soft">{d.iOwe > 0 && d.owesMe > 0 ? "dans les deux sens" : d.iOwe > 0 ? "tu lui dois" : "te doit"}</span>
          </span>
          <span className="mn-display text-right">
            {d.iOwe > 0 && <span className="block">{formatSigned(-d.iOwe)}</span>}
            {d.owesMe > 0 && <span className="block">{formatSigned(d.owesMe)}</span>}
          </span>
        </li>
      ))}
    </ul>
  </Card>
);

function TrackedCard({ account, today }: { account: Tracked; today: string }) {
  const last = account.points.at(-1);
  return (
    <Card className="bl-w5 bl-tracked" title={`${account.emoji} ${account.name}`} aside={last && <span className="bl-soft">valeur du {dayMonth(last.date)}</span>}>
      {last ? (
        <>
          <p className="bl-total">
            <strong>{formatMoney(last.value)}</strong>
            {account.points.length > 1 && <span>{formatSigned(last.change)} depuis le {dayMonth(account.points.at(-2)!.date)}</span>}
          </p>
          <ValuationChart points={account.points} today={today} />
        </>
      ) : (
        <p className="bl-none">Note la première valeur qu&apos;on t&apos;a donnée.</p>
      )}
      <ValuationForm livret={account.id} today={today} />
    </Card>
  );
}
