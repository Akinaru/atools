import { categoryYear, dailySpending, detectRecurring } from "../insights";
import { accountLevels, accountNamesOf, categoriesOf, heldForOthers, personalLedger, formatMoney, monthShortName, formatSigned, signedAmount, KIND_LABELS, monthName, yearStats, type Ledger } from "../money";
import { showYear } from "../server/actions";
import { Panel, PanelTitle, Tag, Tile, Tiles } from "./kit";
import { EntryEditor } from "./EntryEditor";
import { KeptTile } from "./KeptTile";
import { AnimatedMoney } from "./motion";
import { ViewNav } from "./ViewNav";
import { AccountLevelsChart, CategoryExplorer, SpendingCalendar, YearFlowChart, type YearMonth } from "./YearCharts";
import { Screen } from "./Screen";

/** Overview of a year: what was kept, the months, the categories, the days. `today` is YYYY-MM-DD. */
export function YearView({ ledger, year, today }: { ledger: Ledger; year: number; today: string }) {
  const stats = yearStats(ledger, year);
  // Recurring lines as of the last month of the year with data (or this month for the current year).
  const refMonth = year === Number(today.slice(0, 4)) ? today.slice(0, 7) : `${year}-12`;
  // Analyses of my own money: a business account is left out.
  const mine = personalLedger(ledger);
  const recurring = detectRecurring(mine, refMonth);
  const recurringOut = recurring.filter((r) => r.kind !== "income").reduce((n, r) => n + r.amount, 0);
  const active = stats.months.filter((m) => m.entries.length > 0);
  const bestKept = active.reduce<(typeof active)[number] | undefined>((b, m) => (!b || m.kept > b.kept ? m : b), undefined);
  const worst = active.reduce<(typeof active)[number] | undefined>((w, m) => (!w || m.spent > w.spent ? m : w), undefined);
  const averageSpent = active.length ? Math.round(stats.spent / active.length) : 0;
  const averageKept = active.length ? Math.round(stats.kept / active.length) : 0;
  const overBudget = stats.months.filter((m) => m.budget && m.spent > m.budget).length;
  const savingsRate = stats.income > 0 ? Math.round((stats.saved / stats.income) * 100) : null;
  const share = (value: number) => stats.income > 0 && `${Math.round((value / stats.income) * 100)} %`;
  const round = (cents: number) => `${Math.round(cents / 100)} €`;
  const people = new Map<string, number>();
  for (const e of mine.entries) if (e.kind === "debt" && e.date.startsWith(`${year}-`)) people.set(e.person ?? "?", (people.get(e.person ?? "?") ?? 0) + signedAmount(e));
  // The December before, then the 12 months: the level at the start of the year, then at the end of each month.
  const levelMonths = [`${year - 1}-12`, ...stats.months.map((m) => m.month)];
  const months: YearMonth[] = stats.months.map((m) => ({
    month: m.month,
    income: m.income,
    charges: m.charges,
    spent: m.spent,
    saved: m.saved,
    kept: m.kept,
    savingsBalance: m.savingsBalance,
    hasData: m.entries.length > 0,
  }));

  return (
    <Screen
      section="annee"
      title={`Année ${year}`}
      subtitle={`${active.length} mois remplis sur 12`}
      nav={
        <ViewNav
          prev={showYear.bind(null, year - 1)}
          next={showYear.bind(null, year + 1)}
          today={showYear.bind(null, null)}
          isToday={year === Number(today.slice(0, 4))}
          prevLabel={`Année ${year - 1}`}
          nextLabel={`Année ${year + 1}`}
          todayLabel="Cette année"
        />
      }
    >
      <Tiles>
        <KeptTile
          year={year}
          aside={savingsRate !== null && `${savingsRate} % mis de côté`}
          details={{
            income: stats.income,
            charges: stats.charges,
            spent: stats.spent,
            debtFlow: stats.months.reduce((n, m) => n + m.debtFlow, 0),
            kept: stats.kept,
            saved: stats.saved,
            deposited: stats.deposited,
            left: stats.left,
            people: [...people].map(([person, flow]) => ({ person, flow })).filter((p) => p.flow).sort((a, b) => Math.abs(b.flow) - Math.abs(a.flow)),
            held: heldForOthers(mine.entries.filter((e) => e.date <= `${year}-12-31`)),
            months: active.map((m) => ({ month: m.month, kept: m.kept })),
          }}
        >
          {formatSigned(averageKept)} par mois{bestKept && `, record en ${monthName(bestKept.month)}`}
        </KeptTile>
        <Tile use="plaisir" weight={stats.spent} label="Plaisir" aside={share(stats.spent)} value={<AnimatedMoney value={stats.spent} />}>
          {round(averageSpent)} par mois{overBudget > 0 ? `, budget dépassé ${overBudget} fois` : worst ? `, pic en ${monthName(worst.month)}` : ""}
        </Tile>
        <Tile use="charges" weight={stats.charges} label="Charges" aside={share(stats.charges)} value={<AnimatedMoney value={stats.charges} />}>
          sur {formatMoney(stats.income)} encaissés
        </Tile>
      </Tiles>

      <Panel >
        <PanelTitle aside={<Tag>clique sur un mois pour l&apos;ouvrir</Tag>}>Mois par mois</PanelTitle>
        <YearFlowChart months={months} current={today.slice(0, 7)} />
      </Panel>

      <Panel className="mt-2.5">
        <PanelTitle aside={<Tag>niveau à la fin de chaque mois</Tag>}>Tes comptes</PanelTitle>
        <AccountLevelsChart
          points={levelMonths.slice(1).map((m) => ({ label: monthShortName(m).replace(".", ""), title: `Fin ${monthName(m)}` }))}
          levels={accountLevels(ledger, levelMonths, today)}
          storageKey="monnaie:accounts-hidden"
          views
          since="janvier"
        />
      </Panel>

      {/* The lines in the hover cards open in the edit dialog. */}
      <EntryEditor entries={mine.entries.filter((e) => e.date.startsWith(`${year}-`))} categories={categoriesOf(ledger)} names={accountNamesOf(ledger)}>
        <Panel className="mt-2.5">
          <PanelTitle aside={<Tag>clique une ligne pour la modifier</Tag>}>Les catégories</PanelTitle>
          <CategoryExplorer expense={categoryYear(mine, year, "expense")} charge={categoryYear(mine, year, "charge")} year={year} />
        </Panel>

        <Panel className="mt-2.5">
          <PanelTitle aside={<Tag>plaisir, jour par jour · clique un jour</Tag>}>Le calendrier</PanelTitle>
          <SpendingCalendar year={year} days={dailySpending(mine, year)} today={today} />
        </Panel>
      </EntryEditor>

      {recurring.length > 0 && (
        <Panel className="mt-2.5">
          <PanelTitle aside={<Tag>{formatMoney(recurringOut)} / mois · {formatMoney(recurringOut * 12)} / an</Tag>}>Ce qui revient chaque mois</PanelTitle>
          <ul className="grid gap-x-8 gap-y-2 md:grid-cols-2">
            {recurring.map((r) => (
              <li key={r.key} className="flex items-center gap-3 border-b border-[var(--mn-line)] py-2">
                <span className="text-xl" aria-hidden>
                  {r.category.emoji}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{r.label}</span>
                  <span className="block text-sm text-[var(--mn-muted)]">
                    {KIND_LABELS[r.kind]} · {r.category.label} · vers le {r.day} · {r.months} mois sur 6
                  </span>
                </span>
                <span className="text-right">
                  <span className={`mn-display block`}>{formatMoney(r.amount)}</span>
                  <span className="block text-xs text-[var(--mn-muted)]">{formatMoney(r.amount * 12)} / an</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-[var(--mn-muted)]">Repéré automatiquement : même libellé, au moins 3 mois sur les 6 derniers, montant stable.</p>
        </Panel>
      )}
    </Screen>
  );
}
