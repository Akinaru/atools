import { formatMoney, freeMoney, type Ledger } from "../money";
import { DeleteGoalButton, GoalMoneyForm, NewGoalForm } from "./forms";
import { Panel, PanelTitle } from "./kit";
import { Screen } from "./Screen";

/** Savings goals: money put aside, taken from what is left. */
export function GoalsView({ ledger }: { ledger: Ledger }) {
  const free = freeMoney(ledger);
  const saved = ledger.goals.reduce((n, g) => n + g.saved, 0);
  const targets = ledger.goals.reduce((n, g) => n + g.target, 0);

  return (
    <Screen
      section="objectifs"
      title="Objectifs"
      subtitle={
        <p>
          {formatMoney(saved)} rangés sur {formatMoney(targets)} visés ·{" "}
          <span className={free < 0 ? "text-[var(--mn-red)]" : "text-[var(--mn-accent)]"}>{formatMoney(free)} du livret pas encore attribués</span>
        </p>
      }
    >
      {ledger.goals.length === 0 && (
        <div className="mb-12 flex flex-col items-center gap-5 py-6 text-center">
          <p className="mn-display text-xl">Aucun objectif pour l&apos;instant</p>
          <p className="max-w-md text-[var(--mn-muted)]">Un voyage, une console, un matelas de sécurité… Crée un objectif et range de l&apos;argent dedans au fil des mois.</p>
        </div>
      )}

      <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-3">
        {ledger.goals.map((goal) => {
          const ratio = Math.min(goal.saved / goal.target, 1);
          const done = goal.saved >= goal.target;
          return (
            <Panel key={goal.id}>
              <div className="flex items-start justify-between gap-3">
                <span className="mn-tile">{goal.emoji}</span>
                <DeleteGoalButton id={goal.id} name={goal.name} />
              </div>
              <h2 className="mn-display mt-4 text-lg">{goal.name}</h2>
              <p className="mt-1 font-semibold text-[var(--mn-muted)]">
                {formatMoney(goal.saved)} / {formatMoney(goal.target)}
              </p>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-[var(--mn-panel-2)]">
                <div className="mn-grow h-full bg-[var(--mn-accent)]" style={{ width: `${ratio * 100}%` }} />
              </div>
              <p className="mb-4 mt-2 text-sm">{done ? "Objectif atteint" : `Encore ${formatMoney(goal.target - goal.saved)}`}</p>
              <GoalMoneyForm id={goal.id} />
            </Panel>
          );
        })}
      </div>

      <Panel className="mt-2.5">
        <PanelTitle>Nouvel objectif</PanelTitle>
        <NewGoalForm />
      </Panel>
    </Screen>
  );
}
