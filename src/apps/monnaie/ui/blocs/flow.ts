// One month as running totals per day: what came in, what is left, and each use. Pure functions.

import { daysInMonth, getCategory, interestDelta, monthOf, shiftMonth, signedAmount, transferDelta, type Categories, type Category, type Cents, type Entry } from "../../money";

export type Theme = "sombre" | "clair";
export const THEME_COOKIE = "monnaie-theme";

/**
 * total = cote (livrets) + reste (current accounts) = entre - charges - plaisir + dette.
 * passage is on the accounts and livrets but in none of them: it is not mine.
 * All signed but charges and plaisir, which are what was spent.
 */
export type Bucket = "total" | "cote" | "reste" | "entre" | "charges" | "plaisir" | "dette" | "passage";
const BUCKETS: Bucket[] = ["total", "cote", "reste", "entre", "dette", "plaisir", "charges", "passage"];
export const BUCKET_LABELS: Record<Bucket, string> = { total: "Bilan", cote: "Livrets", reste: "Comptes courants", entre: "Entré", dette: "Dettes et avances", plaisir: "Plaisir", charges: "Charges", passage: "De passage" };

export const bucketOf = (e: Pick<Entry, "kind" | "passing">): Bucket => (e.passing ? "passage" : e.kind === "expense" ? "plaisir" : e.kind === "charge" ? "charges" : e.kind === "savings" ? "cote" : e.kind === "debt" ? "dette" : e.kind === "passage" ? "passage" : "entre");

/** Totals at the end of a day. */
export type Totals = Record<Bucket, Cents>;
export type CategorySlot = { bucket: "plaisir" | "charges"; category: Category; /** Running total, index 0 = before the 1st. */ cum: Cents[] };
export type Flow = { month: string; days: number; /** Index 0 = before the 1st, then the end of each day. */ totals: Totals[]; slots: CategorySlot[]; entries: Entry[] };

/** `entries` are personal lines, any month. */
export function monthFlow(entries: Entry[], month: string, categories: Categories): Flow {
  const days = daysInMonth(month);
  const mine = entries.filter((e) => monthOf(e.date) === month && e.kind !== "transfer");
  const zero = () => Array.from({ length: days + 1 }, () => 0);
  const income = zero();
  const saved = zero();
  const interest = zero();
  const debt = zero();
  const passing = zero();
  const slots = new Map<string, CategorySlot>();
  for (const e of mine) {
    const day = Number(e.date.slice(8));
    if (e.kind === "income") income[day] += e.amount;
    if (e.kind === "savings") {
      saved[day] += transferDelta(e);
      interest[day] += interestDelta(e);
    }
    if (e.kind === "debt") debt[day] += signedAmount(e);
    if (e.kind === "passage") passing[day] += signedAmount(e);
    if (e.kind !== "expense" && e.kind !== "charge") continue;
    const bucket = e.kind === "expense" ? "plaisir" : "charges";
    const category = getCategory(e.kind, e.category, categories);
    const key = `${bucket}/${category.id}`;
    const slot = slots.get(key) ?? { bucket, category, cum: zero() };
    slot.cum[day] += e.amount;
    slots.set(key, slot);
  }
  for (const list of [income, saved, interest, debt, passing, ...[...slots.values()].map((s) => s.cum)]) for (let d = 1; d <= days; d++) list[d] += list[d - 1];

  const sorted = [...slots.values()].sort((a, b) => BUCKETS.indexOf(a.bucket) - BUCKETS.indexOf(b.bucket) || b.cum[days] - a.cum[days]);
  const of = (bucket: Bucket, d: number) => sorted.reduce((n, s) => (s.bucket === bucket ? n + s.cum[d] : n), 0);
  const totals = income.map((_, d) => {
    const plaisir = of("plaisir", d);
    const charges = of("charges", d);
    return {
      total: income[d] + interest[d] + debt[d] - plaisir - charges,
      entre: income[d] + interest[d],
      cote: saved[d] + interest[d],
      dette: debt[d],
      passage: passing[d],
      plaisir,
      charges,
      reste: income[d] + debt[d] - saved[d] - plaisir - charges,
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
