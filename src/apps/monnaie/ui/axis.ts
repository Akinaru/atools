import type { Cents } from "../money";

const whole = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
/** Axis label: "2 500 €". */
export const formatTick = (cents: Cents) => whole.format(cents / 100);

/** A money axis on round steps (1, 2 or 5 × 10ⁿ €) holding every value and 0, with about 4 intervals. */
export function moneyAxis(values: Cents[]): { bottom: Cents; top: Cents; ticks: Cents[] } {
  const max = Math.max(100, ...values);
  const min = Math.min(0, ...values);
  const raw = (max - min) / 4;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(100, [1, 2, 5, 10].map((n) => n * power).find((n) => n >= raw)!);
  const first = Math.floor(min / step);
  const last = Math.ceil(max / step);
  const ticks = Array.from({ length: last - first + 1 }, (_, i) => (first + i) * step);
  return { bottom: first * step, top: last * step, ticks };
}
