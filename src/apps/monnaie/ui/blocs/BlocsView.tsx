import { accountNamesOf, categoriesOf, checkpointChecks, daysInMonth, debtBalances, levelsAt, monthOf, pendingRecurring, personalLedger, shiftMonth, valuationSteps, type Ledger } from "../../money";
import { Blocs } from "./Blocs";
import { Frame } from "../Screen";

const monthIndex = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5)) - 1;

/**
 * The dashboard. 12 months are sent at once, so moving between them is instant: the last 12, or for an older month
 * the block of 12 it belongs to.
 */
export function BlocsView({ ledger, month, today }: { ledger: Ledger; month: string; today: string }) {
  const current = today.slice(0, 7);
  const mine = personalLedger(ledger).entries;
  const oldest = mine.reduce((first, e) => (e.date < first ? e.date : first), today).slice(0, 7);
  const shown = month > current ? current : month < oldest ? oldest : month;
  const last = shiftMonth(current, -12 * Math.floor((monthIndex(current) - monthIndex(shown)) / 12));
  // 3 more months than shown: the usual of the first ones.
  const first = shiftMonth(last, -14);
  const entries = mine.filter((e) => monthOf(e.date) >= first && monthOf(e.date) <= last);
  const months = Array.from({ length: 12 }, (_, i) => shiftMonth(last, i - 11)).filter((m) => m >= oldest);
  const lastDay = (m: string) => `${m}-${String(daysInMonth(m)).padStart(2, "0")}`;
  const accounts = levelsAt(ledger, [shiftMonth(months[0], -1), ...months].map((m) => (m === current ? today : lastDay(m))), today)
    .filter((l) => !l.closed)
    .map(({ id, name, emoji, tracked, values, passing }) => ({ id, name, emoji, tracked, values, passing }));
  const tracked = ledger.savingsAccounts
    .filter((a) => a.tracked)
    .map((a) => ({ id: a.id, name: a.name, emoji: a.emoji, points: valuationSteps(ledger, a.id).map(({ valuation, change }) => ({ date: valuation.date, value: valuation.value, change })) }));

  return (
    <Frame section="mois">
    <Blocs
      key={last}
      startMonth={shown}
      oldest={oldest}
      months={months}
      today={today}
      entries={entries}
      categories={categoriesOf(ledger)}
      names={accountNamesOf(ledger)}
      accounts={accounts}
      tracked={tracked}
      checkpoint={checkpointChecks(ledger).at(-1)?.checkpoint.date ?? null}
      budget={ledger.settings.monthlyBudget}
      budgets={ledger.categoryBudgets}
      pending={Object.fromEntries(months.map((m) => [m, pendingRecurring(ledger, m).map((r) => r.label)]))}
      debts={debtBalances(ledger.entries).filter((d) => d.iOwe || d.owesMe)}
    />
    </Frame>
  );
}
