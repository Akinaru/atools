// One month as running totals per day: what came in, what is left, and each use. Pure functions.

import { accountFlow, accountOf, daysInMonth, depositDelta, getCategory, interestDelta, monthOf, shiftMonth, transferDelta, type Categories, type Category, type Cents, type Entry } from "../../money";

export type Theme = "sombre" | "clair";
export const THEME_COOKIE = "monnaie-theme";

/**
 * Of the accounts chosen (`Counted`): total = cote (livrets) + reste (current accounts) + caution (still mine,
 * held by others) = entre - charges - plaisir + dette + autres, "autres" being what came from or went to the accounts left out.
 * passage is on the accounts and livrets but in none of them: it is not mine.
 * All signed but charges and plaisir, which are what was spent.
 */
export type Bucket = "total" | "cote" | "reste" | "caution" | "entre" | "charges" | "plaisir" | "dette" | "autres" | "passage";
const BUCKETS: Bucket[] = ["total", "cote", "reste", "caution", "entre", "dette", "autres", "plaisir", "charges", "passage"];
export const BUCKET_LABELS: Record<Bucket, string> = { total: "Bilan", cote: "Livrets", reste: "Comptes courants", caution: "Cautions", entre: "Entré", dette: "Dettes et avances", autres: "Tes autres comptes", plaisir: "Plaisir", charges: "Charges", passage: "De passage" };

export const bucketOf = (e: Pick<Entry, "kind" | "passing">): Bucket => (e.passing ? "passage" : e.kind === "expense" ? "plaisir" : e.kind === "charge" ? "charges" : e.kind === "savings" ? "cote" : e.kind === "debt" ? "dette" : e.kind === "transfer" ? "autres" : e.kind === "passage" ? "passage" : e.kind === "deposit" ? "caution" : "entre");

/** Ids of the current accounts and livrets counted. */
export type Counted = ReadonlySet<string>;

/** What a line changes on the current accounts counted, on the livrets counted, in the cautions, and between them and the others. */
export function partsOf(e: Entry, counted: Counted): { compte: Cents; livret: Cents; caution: Cents; autres: Cents } {
  if (e.kind === "passage" || e.passing) return { compte: 0, livret: 0, caution: 0, autres: 0 };
  const ends = new Set([accountOf(e), ...(e.to ? [e.to] : [])]);
  const compte = [...ends].reduce((n, id) => (counted.has(id) ? n + accountFlow(e, id) : n), 0);
  const interest = counted.has(e.livret ?? "") ? interestDelta(e) : 0;
  const livret = counted.has(e.livret ?? "") ? transferDelta(e) + interest : 0;
  // A caution follows the account that paid it, or that gets it back.
  const caution = counted.has(accountOf(e)) ? depositDelta(e) : 0;
  return { compte, livret, caution, autres: e.kind === "transfer" || e.kind === "savings" ? compte + livret - interest : 0 };
}

/** Whether a line belongs to a view. One transfer can be in several: a livret counted, fed by an account that is not. */
export function isIn(e: Entry, bucket: Bucket, counted: Counted): boolean {
  if (bucket === "total" || bucket === "reste") return true;
  if (bucket === "autres") return partsOf(e, counted).autres !== 0;
  if (bucket === "cote") return partsOf(e, counted).livret !== 0;
  if (bucket === "caution") return partsOf(e, counted).caution !== 0;
  return e.kind !== "transfer" && bucketOf(e) === bucket;
}

/** Whether a line touches an account counted; a transfer between two of them changes nothing and is left out. */
const touches = (e: Entry, counted: Counted) =>
  e.kind === "transfer" ? partsOf(e, counted).compte !== 0 : (counted.has(accountOf(e)) && !(e.kind === "savings" && e.category === "interets")) || counted.has(e.livret ?? "");

/** Totals at the end of a day. */
export type Totals = Record<Bucket, Cents>;
export type CategorySlot = { bucket: "plaisir" | "charges"; category: Category; /** Running total, index 0 = before the 1st. */ cum: Cents[] };
export type Flow = { month: string; days: number; /** Index 0 = before the 1st, then the end of each day. */ totals: Totals[]; slots: CategorySlot[]; entries: Entry[] };

/** The lines of `entries` (any month) that touch the accounts counted. */
export function monthFlow(entries: Entry[], month: string, categories: Categories, counted: Counted): Flow {
  const days = daysInMonth(month);
  const mine = entries.filter((e) => monthOf(e.date) === month && touches(e, counted));
  const zero = () => Array.from({ length: days + 1 }, () => 0);
  const income = zero();
  const cote = zero();
  const reste = zero();
  const caution = zero();
  const autres = zero();
  const debt = zero();
  const passing = zero();
  const slots = new Map<string, CategorySlot>();
  for (const e of mine) {
    const day = Number(e.date.slice(8));
    const parts = partsOf(e, counted);
    cote[day] += parts.livret;
    reste[day] += parts.compte;
    caution[day] += parts.caution;
    autres[day] += parts.autres;
    if (e.kind === "income") income[day] += e.amount;
    if (e.kind === "savings") income[day] += parts.livret + parts.compte - parts.autres;
    if (e.kind === "debt") debt[day] += parts.compte;
    if (e.kind === "passage") passing[day] += accountFlow(e, accountOf(e));
    if (e.kind !== "expense" && e.kind !== "charge") continue;
    const bucket = e.kind === "expense" ? "plaisir" : "charges";
    const category = getCategory(e.kind, e.category, categories);
    const key = `${bucket}/${category.id}`;
    const slot = slots.get(key) ?? { bucket, category, cum: zero() };
    slot.cum[day] += e.amount;
    slots.set(key, slot);
  }
  for (const list of [income, cote, reste, caution, autres, debt, passing, ...[...slots.values()].map((s) => s.cum)]) for (let d = 1; d <= days; d++) list[d] += list[d - 1];

  const sorted = [...slots.values()].sort((a, b) => BUCKETS.indexOf(a.bucket) - BUCKETS.indexOf(b.bucket) || b.cum[days] - a.cum[days]);
  const of = (bucket: Bucket, d: number) => sorted.reduce((n, s) => (s.bucket === bucket ? n + s.cum[d] : n), 0);
  const totals = income.map((_, d) => {
    const plaisir = of("plaisir", d);
    const charges = of("charges", d);
    return {
      total: cote[d] + reste[d] + caution[d],
      entre: income[d],
      cote: cote[d],
      caution: caution[d],
      dette: debt[d],
      autres: autres[d],
      passage: passing[d],
      plaisir,
      charges,
      reste: reste[d],
    };
  });
  return { month, days, totals, slots: sorted, entries: mine };
}

/** Average of several months at the end of `day` (short months stop at their last day). */
export const averageAt = (flows: Flow[], day: number, read: (flow: Flow, day: number) => Cents): Cents =>
  flows.length ? Math.round(flows.reduce((n, f) => n + read(f, Math.min(day, f.days)), 0) / flows.length) : 0;

/** The 3 months with lines before `month`. */
export const previousMonths = (known: string[], month: string) =>
  Array.from({ length: 12 }, (_, i) => shiftMonth(month, -(i + 1)))
    .filter((m) => known.includes(m))
    .slice(0, 3);
