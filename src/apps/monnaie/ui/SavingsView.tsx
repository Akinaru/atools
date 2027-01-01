import {
  accountFlow,
  accountNamesOf,
  categoriesOf,
  currentAccounts,
  depositDelta,
  depositStatuses,
  dayMonth,
  daysInMonth,
  formatDay,
  formatMoney,
  formatSigned,
  isSavingsAccount,
  interestDelta,
  levelsAt,
  monthName,
  monthShortName,
  passingDelta,
  shiftMonth,
  transferDelta,
  valuationSteps,
  type Cents,
  type DepositStatus,
  type Entry,
  type Ledger,
  type SavingsAccount,
} from "../money";
import { removeDeposit, removeValuation, showMonth } from "../server/actions";
import { EntryDialog } from "./EntryDialog";
import { DepositForm, DepositReturnForm, ValuationForm } from "./forms";
import { Icon } from "./icons";
import { Delta, Panel, PanelTitle, squareClass, Tag, Tile, Tiles } from "./kit";
import { ActionButton, AnimatedMoney } from "./motion";
import { ValuationChart } from "./ValuationChart";
import { ViewNav } from "./ViewNav";
import { AccountLevelsChart } from "./YearCharts";
import { Screen } from "./Screen";

const pad = (n: number) => String(n).padStart(2, "0");
const lastDay = (month: string) => `${month}-${pad(daysInMonth(month))}`;
const sum = (values: (Cents | null)[]) => values.reduce<Cents>((n, v) => n + (v ?? 0), 0);

/**
 * The money put aside, one month at a time: the livrets and the business accounts (isSavingsAccount), day by day,
 * what went in and out, and the year around it. `month` is the one shown, `today` is YYYY-MM-DD.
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
  const passingOf = (l: (typeof daily)[number]) => (last > 0 ? l.passing[last] - l.passing[0] : 0);
  const passing = daily.reduce((n, l) => n + passingOf(l), 0);
  const isCurrent = today.startsWith(month);
  const tracked = ledger.savingsAccounts.filter((a) => a.tracked);

  // What moved the savings this month, from the savings' side: the lines, then the values reported.
  const names = new Map(daily.map((l) => [l.id, l]));
  const moves: Move[] = [
    ...ledger.entries.filter((e) => e.date.startsWith(month)).flatMap((e) => movesOf(e, ids)),
    ...tracked
      .filter((a) => ids.has(a.id))
      .flatMap((a) => valuationSteps(ledger, a.id))
      .filter(({ valuation }) => valuation.date.startsWith(month))
      .map(({ valuation, change }) => ({ key: valuation.id, id: valuation.livret, kind: "valuation" as const, amount: change, date: valuation.date, label: `Valeur pointée à ${formatMoney(valuation.value)}`, createdAt: valuation.createdAt })),
  ]
    .filter((m) => m.amount !== 0 && m.date <= today)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const total = (test: (m: Move) => boolean) => moves.reduce((n, m) => (test(m) ? n + m.amount : n), 0);
  const figures = [
    ["Versé", total((m) => m.kind === "transfer" && m.amount > 0)],
    ["Retiré", total((m) => m.kind === "transfer" && m.amount < 0)],
    ["Intérêts", total((m) => m.kind === "interest")],
    ["De passage", total((m) => m.kind === "passing")],
    ["Comptes pro", total((m) => m.kind === "business")],
    ...(tracked.length ? [["Valeurs pointées", total((m) => m.kind === "valuation")] as const] : []),
  ] as const;

  return (
    <Screen
      section="epargne"
      title="Épargne"
      subtitle={<span className="block first-letter:uppercase">{`${monthName(month)} ${year}`}</span>}
      nav={
        <ViewNav
          prev={showMonth.bind(null, shiftMonth(month, -1))}
          next={showMonth.bind(null, shiftMonth(month, 1))}
          today={showMonth.bind(null, null)}
          isToday={isCurrent}
          prevLabel="Mois précédent"
          nextLabel="Mois suivant"
          todayLabel="Ce mois-ci"
        />
      }
    >
      <div className="grid grid-cols-1 gap-2.5">
        {daily.length === 0 ? (
          <Panel>
            <p className="text-[var(--mn-muted)]">Aucun livret ni compte pro : ajoute-les dans Réglages, onglet Comptes.</p>
          </Panel>
        ) : (
          <Tiles>
            <Tile use="cote" lead weight={0} label={isCurrent ? "Épargne aujourd'hui" : `Épargne fin ${monthName(month)}`} value={<AnimatedMoney value={end} />}>
              {formatSigned(end - start - passing)} depuis début {monthName(month)}
              {passing !== 0 && `, et ${formatSigned(passing)} de passage`}
            </Tile>
            {daily
              .map((l) => ({ ...l, from: l.values[0] ?? 0, to: (last > 0 ? l.values[last] : l.values[0]) ?? 0 }))
              .sort((x, y) => Number(!!x.tracked) - Number(!!y.tracked) || y.to - x.to)
              .map((l) => (
                <Tile key={l.id} weight={l.to / 10000} label={`${l.emoji} ${l.name}`} aside={end > 0 && `${Math.round((l.to / end) * 100)} %`} value={<AnimatedMoney value={l.to} />}>
                  {l.to === l.from ? "inchangé ce mois" : `${formatSigned(l.to - l.from - passingOf(l))} ce mois`}
                  {passingOf(l) !== 0 && `, et ${formatSigned(passingOf(l))} de passage`}
                </Tile>
              ))}
          </Tiles>
        )}

        {daily.length > 0 && (
          <>
            <Panel>
              <PanelTitle aside={<Tag>jour par jour</Tag>}>{`${monthName(month)} ${year}`}</PanelTitle>
              <AccountLevelsChart points={days.map((d) => ({ label: String(Number(d.slice(8))), title: formatDay(d) }))} levels={daily} storageKey="monnaie:savings-hidden" since="le 1er" />
            </Panel>

            <div className="grid items-start gap-2.5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
              <Panel>
                <PanelTitle aside={<Tag>fin de chaque mois</Tag>}>Année {year}</PanelTitle>
                <AccountLevelsChart
                  points={yearMonths.slice(1).map((m) => ({ label: monthShortName(m).replace(".", ""), title: `Fin ${monthName(m)}` }))}
                  levels={monthly}
                  storageKey="monnaie:savings-hidden"
                  since="janvier"
                />
              </Panel>
              <Panel>
                <PanelTitle aside={<Tag>{moves.length}</Tag>}>Mouvements du mois</PanelTitle>
                <dl className="mb-3 grid grid-cols-2 gap-2.5">
                  {figures
                    .filter(([, value]) => value !== 0)
                    .map(([label, value]) => (
                      <div key={label} className="mn-inset px-4 py-3">
                        <dt className="mn-label">{label}</dt>
                        <dd className="mn-display text-base">{formatSigned(value)}</dd>
                      </div>
                    ))}
                </dl>
                {moves.length ? (
                  <ul className="max-h-72 divide-y divide-[var(--mn-line)] overflow-y-auto text-sm">
                    {moves.map((m) => (
                      <li key={m.key} className="flex items-center gap-3 py-2.5">
                        <span className="mn-label w-14 shrink-0">{dayMonth(m.date)}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium text-[var(--mn-text)]">{m.label}</span>
                          <span className="mn-label block truncate">
                            {names.get(m.id)!.name} · {MOVE_LABELS[m.kind]}
                          </span>
                        </span>
                        <span className={`mn-display ${m.amount > 0 ? "!text-[var(--mn-good)]" : ""}`}>{formatSigned(m.amount)}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-[var(--mn-muted)]">Rien n&apos;a bougé ce mois-ci.</p>
                )}
              </Panel>
            </div>
          </>
        )}

        <DepositsPanel ledger={ledger} today={today} />

        {tracked.map((a) => (
          <TrackedPanel key={a.id} account={a} ledger={ledger} today={today} />
        ))}
      </div>
    </Screen>
  );
}

/** The cautions, whatever the month: what is still to get back, and what each one became. */
function DepositsPanel({ ledger, today }: { ledger: Ledger; today: string }) {
  const deposits = depositStatuses(ledger);
  const accounts = currentAccounts(ledger);
  const held = deposits.reduce((n, d) => n + d.held, 0);
  return (
    <Panel id="cautions" className="scroll-mt-28">
      <PanelTitle aside={<Tag>{held > 0 ? "aujourd'hui, en plus de ton épargne" : "rien à récupérer"}</Tag>}>Cautions</PanelTitle>
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div>
          {deposits.length ? (
            <>
              <p className="mb-5 flex flex-wrap items-baseline gap-3">
                <span className="mn-display text-3xl">{formatMoney(held)}</span>
                <span className="mn-label">à récupérer</span>
              </p>
              <ul className="grid gap-2.5">
                {deposits.map((d) => (
                  <li key={d.id} className="mn-inset px-4 py-3">
                    <div className="flex items-center gap-3">
                      <span aria-hidden>{d.emoji}</span>
                      <span className="min-w-0 flex-1">
                        <b className="block truncate text-[var(--mn-text)]">{d.name}</b>
                        <span className="mn-label block">{statusOf(d)}</span>
                      </span>
                      <span className="mn-display">{formatMoney(d.held)}</span>
                      {!d.lines.length && (
                        <ActionButton action={removeDeposit.bind(null, d.id)} className={squareClass()} label={`Supprimer la caution ${d.name}`} title="Supprimer">
                          <Icon name="close" size={16} />
                        </ActionButton>
                      )}
                    </div>
                    {d.lines.length > 0 && (
                      <ul className="mt-2 divide-y divide-[var(--mn-line)] border-t border-[var(--mn-line)] text-sm">
                        {d.lines.map((e) => (
                          <li key={e.id} className="flex py-1.5">
                            <EntryDialog
                              entry={e}
                              defaultDate={e.date}
                              categories={categoriesOf(ledger)}
                              names={accountNamesOf(ledger)}
                              trigger={
                                <span className="flex cursor-pointer gap-3 hover:text-[var(--mn-text)]">
                                  <span className="flex-1">
                                    {e.kind !== "deposit" ? "Retenu" : e.category === "versee" ? "Versée" : "Rendu"} le {dayMonth(e.date)} {e.date.slice(0, 4)}
                                  </span>
                                  <span className="tabular-nums">{formatSigned(depositDelta(e))}</span>
                                </span>
                              }
                            />
                          </li>
                        ))}
                      </ul>
                    )}
                    {d.held > 0 && (
                      <details className="mt-2 border-t border-[var(--mn-line)] pt-2">
                        <summary className="cursor-pointer text-sm font-semibold text-[var(--mn-text)]">Je l&apos;ai récupérée</summary>
                        <div className="pt-3">
                          <DepositReturnForm id={d.id} held={d.held} accounts={accounts} today={today} />
                        </div>
                      </details>
                    )}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-sm text-[var(--mn-muted)]">Une caution reste ton argent, même chez un proprio : elle compte dans ton total, jamais dans tes dépenses, sauf la part qu&apos;on te retient.</p>
          )}
        </div>
        <DepositForm accounts={accounts} today={today} />
      </div>
    </Panel>
  );
}

const statusOf = (d: DepositStatus) =>
  !d.lines.length
    ? "aucune ligne rattachée"
    : d.held > 0
      ? d.returned || d.kept
        ? `reste à récupérer sur ${formatMoney(d.paid)}`
        : "à récupérer"
      : d.kept
        ? `${formatMoney(d.returned)} rendus, ${formatMoney(d.kept)} retenus`
        : "rendue en entier";

/** A livret whose value is reported to me: its curve, a form for the next value, and every value so far. */
function TrackedPanel({ account, ledger, today }: { account: SavingsAccount; ledger: Ledger; today: string }) {
  const steps = valuationSteps(ledger, account.id);
  const points = steps.map(({ valuation, change }) => ({ date: valuation.date, value: valuation.value, change }));
  const latest = points.at(-1);
  return (
    <Panel id={account.id} className="scroll-mt-28">
      <PanelTitle aside={<Tag>{latest ? `dernière valeur le ${dayMonth(latest.date)}` : "aucune valeur"}</Tag>}>
        {account.emoji} {account.name}
      </PanelTitle>
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div>
          {latest ? (
            <>
              <p className="mb-5 flex flex-wrap items-center gap-3">
                <span className="mn-display text-3xl">{formatMoney(latest.value)}</span>
                {points.length > 1 && (
                  <span className="mn-label flex items-center gap-2">
                    <Delta value={latest.value - points[0].value} goodWhen="none" /> depuis le {dayMonth(points[0].date)}
                  </span>
                )}
              </p>
              <ValuationChart points={points} today={today} />
            </>
          ) : (
            <p className="text-sm text-[var(--mn-muted)]">Note la première valeur qu&apos;on t&apos;a donnée, avec sa date : la courbe commence là.</p>
          )}
        </div>
        <div className="grid content-start gap-2.5">
          <ValuationForm livret={account.id} today={today} />
          {steps.length > 0 && (
            <ul className="divide-y divide-[var(--mn-line)] border-t border-[var(--mn-line)] text-sm">
              {[...steps].reverse().map(({ valuation, change }, i) => (
                <li key={valuation.id} className="flex items-center gap-3 py-1.5">
                  <span className="flex-1">
                    {dayMonth(valuation.date)} {valuation.date.slice(0, 4)}
                  </span>
                  {i < steps.length - 1 && <span className="tabular-nums text-[var(--mn-muted)]">{formatSigned(change)}</span>}
                  <b className="w-24 text-right tabular-nums text-[var(--mn-text)]">{formatMoney(valuation.value)}</b>
                  <ActionButton action={removeValuation.bind(null, valuation.id)} className={squareClass()} label={`Supprimer la valeur du ${dayMonth(valuation.date)}`} title="Supprimer">
                    <Icon name="close" size={16} />
                  </ActionButton>
                </li>
              ))}
            </ul>
          )}
          <p className="text-[0.8125rem] text-[var(--mn-muted)]">L&apos;écart entre deux valeurs mélange les gains et l&apos;argent ajouté. Il compte dans ton épargne, jamais dans tes revenus.</p>
        </div>
      </div>
    </Panel>
  );
}

type MoveKind = "transfer" | "passing" | "interest" | "business" | "valuation";
type Move = { key: string; id: string; kind: MoveKind; amount: Cents; date: string; label: string; createdAt: string };
const MOVE_LABELS: Record<MoveKind, string> = { transfer: "virement", passing: "de passage", interest: "intérêts", business: "compte pro", valuation: "valeur pointée" };

/** What a line did to the savings accounts in `ids`: on a livret (transfer or interest), or on a business account. */
function movesOf(e: Entry, ids: Set<string>): Move[] {
  const move = (id: string, kind: MoveKind, amount: Cents): Move => ({ key: `${e.id}-${id}`, id, kind, amount, date: e.date, label: e.label, createdAt: e.createdAt });
  if (e.kind === "savings") {
    const id = e.livret ?? "";
    if (!ids.has(id)) return [];
    return [move(id, "transfer", transferDelta(e)), move(id, "passing", passingDelta(e)), move(id, "interest", interestDelta(e))].filter((m) => m.amount);
  }
  return [...ids].flatMap((id) => {
    const amount = accountFlow(e, id);
    return amount ? [move(id, e.kind === "passage" ? "passing" : "business", amount)] : [];
  });
}
