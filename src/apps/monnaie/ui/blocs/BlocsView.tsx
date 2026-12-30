import { accountNamesOf, accountOf, categoriesOf, checkpointChecks, countableAccounts, countedAccounts, daysInMonth, debtBalances, levelsAt, monthOf, notBookedYet, pendingRecurring, personalLedger, shiftMonth, valuationSteps, type Ledger } from "../../money";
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
  // A transfer from a business account is one of its lines, but it lands on mine.
  const business = new Set(ledger.accounts.filter((a) => !a.personal).map((a) => a.id));
  const touching = ledger.entries.filter((e) => !business.has(accountOf(e)) || e.kind === "savings" || (e.kind === "transfer" && !business.has(e.to ?? "")));
  const entries = touching.filter((e) => monthOf(e.date) >= first && monthOf(e.date) <= last);
  const months = Array.from({ length: 12 }, (_, i) => shiftMonth(last, i - 11)).filter((m) => m >= oldest);
  const lastDay = (m: string) => `${m}-${String(daysInMonth(m)).padStart(2, "0")}`;
  const countable = countableAccounts(ledger);
  const dates = [shiftMonth(months[0], -1), ...months].map((m) => (m === current ? today : lastDay(m)));
  const accounts = levelsAt(ledger, dates, today)
    .filter((l) => !l.closed)
    .map(({ id, name, emoji, type, tracked, values, passing }) => {
      const late = dates.map((date) => (type === "courant" ? notBookedYet(ledger.entries, id, date) : 0));
      return {
      id,
      name,
      emoji,
      type,
      countable: countable.includes(id),
      tracked,
      values,
      // The month follows the day I paid: so do the changes, not the day the bank booked it.
      mine: values.map((v, i) => (v ?? 0) - passing[i] + late[i]),
      late,
      };
    });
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
      counted={countedAccounts(ledger)}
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
