"use client";

import { useRef, type ReactNode } from "react";
import { formatMoney, formatSigned, monthName, type Cents } from "../money";
import { openMonth } from "../server/actions";
import { Icon } from "./icons";
import { squareClass, Tile } from "./kit";
import { AnimatedMoney } from "./motion";

export type KeptDetails = {
  income: Cents;
  charges: Cents;
  spent: Cents;
  debtFlow: Cents;
  kept: Cents;
  /** Where it is: put on the livrets, in cautions, left on the current accounts. */
  saved: Cents;
  deposited: Cents;
  left: Cents;
  /** Effect of each person's debts on my accounts, biggest first. */
  people: { person: string; flow: Cents }[];
  /** Money that is not mine still held at the end of the year. */
  held: Cents;
  months: { month: string; kept: Cents }[];
};

/** What was kept in the year; clicked, the sum behind it, where the money is, and each month. */
export function KeptTile({ year, details, aside, children }: { year: number; details: KeptDetails; aside: ReactNode; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { kept, months } = details;
  const label = kept < 0 ? "Sorti en trop" : "Gardé";
  const most = Math.max(...months.map((m) => Math.abs(m.kept)), 1);
  return (
    <>
      <Tile use="reste" lead weight={kept} label={label} aside={aside} value={<AnimatedMoney value={kept} />} onClick={() => dialog.current?.showModal()}>
        {children}
      </Tile>
      <dialog ref={dialog} aria-label={`${label} en ${year}`} className="m-auto w-[min(34rem,94vw)] bg-transparent p-0" onClick={(event) => event.target === dialog.current && dialog.current.close()}>
        <div className="mn-popover grid gap-6 p-6 sm:p-7">
          <div className="flex items-start justify-between gap-4">
            <h2 className="mn-display text-2xl">
              {label} en {year}
            </h2>
            <button type="button" onClick={() => dialog.current?.close()} className={squareClass()} aria-label="Fermer">
              <Icon name="close" />
            </button>
          </div>

          <Sum title="Le calcul" total={[label, kept]}>
            <Row label="Encaissé" value={details.income} />
            <Row label="Charges" value={-details.charges} />
            <Row label="Plaisir" value={-details.spent} />
            {details.people.length > 0 && <Row label="Dettes et avances" value={details.debtFlow} />}
            {details.people.map((p) => (
              <Row key={p.person} label={p.person} value={p.flow} small />
            ))}
          </Sum>

          <Sum title="Où c'est allé" total={[label, kept]}>
            <Row label="Sur tes livrets" value={details.saved} />
            {details.deposited !== 0 && <Row label="En cautions" value={details.deposited} />}
            <Row label="Sur tes comptes courants" value={details.left} />
          </Sum>

          {details.held !== 0 && (
            <p className="mn-inset px-4 py-3 text-sm">
              À part : <b className="text-[var(--mn-text)]">{formatMoney(Math.abs(details.held))} de passage</b>
              {details.held > 0 ? ", sur tes comptes mais pas à toi. Ils ne sont dans aucun de ces chiffres." : " avancés, qu'on te doit. Ils ne sont dans aucun de ces chiffres."}
            </p>
          )}

          <section>
            <h3 className="mn-label mb-1">Mois par mois</h3>
            <ul>
              {months.map((m) => (
                <li key={m.month}>
                  <button type="button" onClick={() => openMonth(m.month)} title={`Ouvrir ${monthName(m.month)}`} className="grid w-full cursor-pointer grid-cols-[5.5rem_1fr_6.5rem] items-center gap-3 rounded-lg py-1.5 text-left text-sm hover:bg-[var(--mn-hover)]">
                    <span className="first-letter:uppercase">{monthName(m.month)}</span>
                    <span className="h-2 rounded-full" style={{ width: `${(Math.abs(m.kept) / most) * 100}%`, background: m.kept < 0 ? "var(--mn-red)" : "var(--b-reste)" }} aria-hidden />
                    <Money value={m.kept} />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </dialog>
    </>
  );
}

const Money = ({ value }: { value: Cents }) => (
  <b data-tone={value < 0 ? "bad" : undefined} className={`text-right tabular-nums ${value < 0 ? "" : "text-[var(--mn-text)]"}`}>
    {formatSigned(value)}
  </b>
);

const Row = ({ label, value, small = false }: { label: string; value: Cents; small?: boolean }) => (
  <div className={`flex justify-between gap-4 py-1 ${small ? "pl-4 text-sm text-[var(--mn-muted)]" : ""}`}>
    <dt>{label}</dt>
    <dd>{small ? formatSigned(value) : <Money value={value} />}</dd>
  </div>
);

function Sum({ title, total, children }: { title: string; total: [string, Cents]; children: ReactNode }) {
  return (
    <section>
      <h3 className="mn-label mb-1">{title}</h3>
      <dl>
        {children}
        <div className="mt-1 border-t border-[var(--mn-line-strong)] pt-1">
          <Row label={total[0]} value={total[1]} />
        </div>
      </dl>
    </section>
  );
}
