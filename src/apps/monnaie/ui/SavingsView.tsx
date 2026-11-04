import type { CSSProperties } from "react";
import {
  accountFlow,
  daysInMonth,
  formatDay,
  formatMoney,
  formatSigned,
  isSavingsAccount,
  levelsAt,
  monthName,
  monthShortName,
  savingsDelta,
  shiftMonth,
  transferDelta,
  type Cents,
  type Entry,
  type Ledger,
} from "../money";
import { showMonth } from "../server/actions";
import { Panel, PanelTitle, Paper, Screen, Tag } from "./kit";
import { AnimatedMoney } from "./motion";
import { BarFigure, ViewNav } from "./ViewNav";
import { AccountLevelsChart } from "./YearCharts";

const pad = (n: number) => String(n).padStart(2, "0");
const lastDay = (month: string) => `${month}-${pad(daysInMonth(month))}`;
const sum = (values: (Cents | null)[]) => values.reduce<Cents>((n, v) => n + (v ?? 0), 0);

/**
 * The money put aside, one month at a time: the livrets and the business accounts (isSavingsAccount), day by day,
 * what went in and out, and the year around it. `month` is the one shown (◀ ▶), `today` is YYYY-MM-DD.
 */
export function SavingsView({ ledger, month, today }: { ledger: Ledger; month: string; today: string }) {
  const days = Array.from({ length: daysInMonth(month) }, (_, i) => `${month}-${pad(i + 1)}`);
  // The level the day before the month starts, then each day up to today.
  const daily = levelsAt(ledger, [lastDay(shiftMonth(month, -1)), ...days.map((d) => (d <= today ? d : null))], today).filter(isSavingsAccount);
  const ids = new Set(daily.map((l) => l.id));
  const year = month.slice(0, 4);
  const yearMonths = [`${Number(year) - 1}-12`, ...Array.from({ length: 12 }, (_, i) => `${year}-${pad(i + 1)}`)];
  const monthly = levelsAt(
    ledger,
    yearMonths.map((m) => (m > today.slice(0, 7) ? null : lastDay(m) > today ? today : lastDay(m))),
    today,
  ).filter((l) => ids.has(l.id));

  const start = sum(daily.map((l) => l.values[0]));
  const last = daily[0]?.values.findLastIndex((v) => v !== null) ?? -1;
  const end = last > 0 ? sum(daily.map((l) => l.values[last])) : start;
  const isCurrent = today.startsWith(month);

  // What moved the savings this month, line by line, from the savings' side.
  const names = new Map(daily.map((l) => [l.id, l]));
  const moves = ledger.entries
    .filter((e) => e.date.startsWith(month))
    .flatMap((e) => movesOf(e, ids).map((m) => ({ ...m, entry: e, account: names.get(m.id)! })))
    .filter((m) => m.amount !== 0)
    .sort((a, b) => b.entry.date.localeCompare(a.entry.date) || b.entry.createdAt.localeCompare(a.entry.createdAt));
  const put = moves.filter((m) => m.kind === "transfer" && m.amount > 0).reduce((n, m) => n + m.amount, 0);
  const taken = moves.filter((m) => m.kind === "transfer" && m.amount < 0).reduce((n, m) => n + m.amount, 0);
  const interest = moves.filter((m) => m.kind === "interest").reduce((n, m) => n + m.amount, 0);
  const business = moves.filter((m) => m.kind === "business").reduce((n, m) => n + m.amount, 0);

  const title = `${monthName(month)} ${year}`;
  return (
    <Screen
      section="epargne"
      title="Épargne"
      subtitle={<p className="mn-punch text-2xl capitalize text-white">{title}</p>}
      hints={["← → changer de mois"]}
      actions={
        <ViewNav
          prev={showMonth.bind(null, shiftMonth(month, -1))}
          next={showMonth.bind(null, shiftMonth(month, 1))}
          today={showMonth.bind(null, null)}
          isToday={isCurrent}
          prevLabel="Mois précédent"
          nextLabel="Mois suivant"
          todayLabel="Ce mois-ci"
          title={<span className="capitalize">{title}</span>}
          summary={
            <>
              <BarFigure label="Épargne" value={formatMoney(end)} tone="var(--mn-yellow)" />
              <BarFigure label="Ce mois" value={formatSigned(end - start)} tone={end < start ? "var(--mn-red)" : "#5ee08a"} />
            </>
          }
        />
      }
    >
      {daily.length === 0 ? (
        <Panel>
          <p className="text-[var(--mn-muted)]">Aucun livret ni compte pro : ajoute-les dans Réglages &gt; Comptes.</p>
        </Panel>
      ) : (
        <>
          <div className="grid items-start gap-8 xl:grid-cols-[1.2fr_1fr]">
            <Paper tilt={-1}>
              <Tag className="!text-zinc-500">{isCurrent ? "Épargne aujourd'hui" : `Épargne fin ${monthName(month)}`}</Tag>
              <p className="mn-punch mt-2 text-7xl sm:text-8xl">
                <AnimatedMoney value={end} />
              </p>
              <p className="mt-2 font-semibold text-zinc-600">
                <b className={end >= start ? "text-emerald-600" : "text-[var(--mn-red)]"}>{formatSigned(end - start)}</b> depuis le 1er (
                {formatMoney(start)} au départ).
              </p>
              <div className="mt-7 grid grid-cols-2 gap-4 border-t-2 border-dashed border-zinc-200 pt-5 sm:grid-cols-4">
                <Figure label="Versé" value={formatSigned(put)} />
                <Figure label="Retiré" value={formatSigned(taken)} red={taken < 0} />
                <Figure label="Intérêts" value={formatSigned(interest)} />
                <Figure label="Comptes pro" value={formatSigned(business)} red={business < 0} />
              </div>
            </Paper>

            <ul className="grid gap-3 sm:grid-cols-2">
              {daily.map((l, i) => {
                const from = l.values[0] ?? 0;
                const to = last > 0 ? (l.values[last] ?? from) : from;
                return (
                  <li key={l.id} className="mn-shape grid gap-1 px-5 py-4" style={{ "--mn-shape": "var(--mn-panel)", transform: `rotate(${i % 2 ? 0.6 : -0.6}deg)` } as CSSProperties}>
                    <span className="text-xs font-bold uppercase tracking-wider text-[var(--mn-muted)]">
                      {l.emoji} {l.name}
                      {l.type === "courant" && " · pro"}
                    </span>
                    <span className="mn-punch text-3xl text-[var(--mn-yellow)]">{formatMoney(to)}</span>
                    <span className="text-sm text-[var(--mn-muted)]">
                      <b className={to >= from ? "text-emerald-400" : "text-[var(--mn-red)]"}>{formatSigned(to - from)}</b> ce mois
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>

          <Panel className="mt-10">
            <PanelTitle aside={<Tag>jour par jour · survole un jour</Tag>}>Le mois</PanelTitle>
            <AccountLevelsChart
              points={days.map((d) => ({ label: String(Number(d.slice(8))), title: formatDay(d) }))}
              levels={daily}
              storageKey="monnaie:savings-hidden"
              since="le 1er"
            />
          </Panel>

          <Panel className="mt-6">
            <PanelTitle aside={<Tag>{moves.length} mouvement{moves.length > 1 ? "s" : ""}</Tag>}>Les mouvements</PanelTitle>
            {moves.length ? (
              <ul className="divide-y divide-white/10">
                {moves.map((m, i) => (
                  <li key={`${m.entry.id}-${m.id}-${i}`} className="flex items-center gap-4 py-2.5">
                    <span className="w-24 shrink-0 text-sm font-bold text-[var(--mn-muted)]">
                      {Number(m.entry.date.slice(8))} {monthShortName(month)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold">{m.entry.label}</span>
                      <span className="block truncate text-sm text-[var(--mn-muted)]">
                        {m.account.emoji} {m.account.name} · {MOVE_LABELS[m.kind]}
                      </span>
                    </span>
                    <span className={`mn-punch text-xl ${m.amount < 0 ? "text-[var(--mn-red)]" : "text-[var(--mn-yellow)]"}`}>{formatSigned(m.amount)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[var(--mn-muted)]">Rien n&apos;a bougé ce mois-ci.</p>
            )}
          </Panel>

          <Panel className="mt-6">
            <PanelTitle aside={<Tag>fin de chaque mois</Tag>}>L&apos;année {year}</PanelTitle>
            <AccountLevelsChart
              points={yearMonths.slice(1).map((m) => ({ label: monthShortName(m).replace(".", ""), title: `Fin ${monthName(m)}` }))}
              levels={monthly}
              storageKey="monnaie:savings-hidden"
              since="janvier"
            />
          </Panel>
        </>
      )}
    </Screen>
  );
}

type MoveKind = "transfer" | "interest" | "business";
const MOVE_LABELS: Record<MoveKind, string> = { transfer: "virement", interest: "intérêts", business: "compte pro" };

/** What a line did to the savings accounts in `ids`: on a livret (transfer or interest), or on a business account. */
function movesOf(e: Entry, ids: Set<string>): { id: string; kind: MoveKind; amount: Cents }[] {
  if (e.kind === "savings") {
    const id = e.livret ?? "";
    if (!ids.has(id)) return [];
    const moved = transferDelta(e);
    return [{ id, kind: moved ? "transfer" : "interest", amount: moved || savingsDelta(e) }];
  }
  return [...ids].flatMap((id) => {
    const amount = accountFlow(e, id);
    return amount ? [{ id, kind: "business" as const, amount }] : [];
  });
}

function Figure({ label, value, red = false }: { label: string; value: string; red?: boolean }) {
  return (
    <div>
      <div className="text-xs font-bold uppercase tracking-wider text-zinc-500">{label}</div>
      <div className={`mn-punch text-2xl ${red ? "text-[var(--mn-red)]" : ""}`}>{value}</div>
    </div>
  );
}
