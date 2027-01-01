"use client";

import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { isTyping, playSound } from "@/components/console/sound";
import { amountInput, formatMoney, MAIN_ACCOUNT, type AccountNames, type Categories, type Entry, type Kind } from "../money";

const TITLES: Record<Kind, string> = { expense: "Nouvelle dépense", charge: "Nouvelle charge", income: "Nouveau revenu", savings: "Mouvement d'épargne", debt: "Nouvelle dette", transfer: "Virement interne", passage: "Argent de passage", deposit: "Caution" };
const TABS: Record<Kind, string> = { expense: "Plaisir", charge: "Charge", savings: "Épargne", debt: "Dette", income: "Revenu", transfer: "Virement", passage: "De passage", deposit: "Caution" };
const PLACEHOLDERS: Record<Kind, string> = {
  expense: "Burger du vendredi",
  charge: "Loyer d'octobre",
  income: "Salaire d'octobre",
  savings: "Virement livret A",
  debt: "Place de concert",
  transfer: "Vers Revolut",
  passage: "Chèque pour le spa",
  deposit: "Caution de l'appart",
};
import { saveEntry } from "../server/actions";
import { Icon } from "./icons";
import { buttonClass, squareClass } from "./kit";

const labelClass = "grid gap-1.5 mn-label";

/**
 * Add (or edit, with `entry`) a line of any kind. The add button also opens with the X key.
 * `trigger` replaces the default button; `people` feeds the name suggestions of debts.
 */
export function EntryDialog({
  defaultDate,
  entry,
  trigger,
  hotkey = false,
  startOpen = false,
  onClose,
  people = [],
  categories,
  names = { accounts: [MAIN_ACCOUNT], livrets: [], deposits: [], held: 0 },
  sameLabel = 0,
}: {
  /** Lines with the same label (this one included): offers to reclassify them all. */
  sameLabel?: number;
  /** Built-in and user categories (categoriesOf(ledger)). */
  categories: Categories;
  /** The accounts and livrets, to pick where the money moved. */
  names?: AccountNames;
  defaultDate: string;
  entry?: Entry;
  trigger?: ReactNode;
  hotkey?: boolean;
  people?: string[];
  /** Opened by someone else (no button of its own): open at once, `onClose` when closed. */
  startOpen?: boolean;
  onClose?: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState(saveEntry, {});
  const [kind, setKind] = useState<Kind>(entry?.kind ?? "expense");
  // Set after a new entry is saved: the next opening starts again from an expense.
  const saved = useRef(false);

  const open = () => {
    if (saved.current) {
      saved.current = false;
      setKind("expense");
    }
    playSound("select");
    dialog.current?.showModal();
  };

  useEffect(() => {
    if (startOpen) open();
    // Once, when mounted.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!hotkey) return;
    const onKey = (event: KeyboardEvent) => {
      if (!isTyping(event) && (event.key === "x" || event.key === "X")) open();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Close after a successful save; a new entry form starts empty again.
  useEffect(() => {
    if (!state.ok) return;
    dialog.current?.close();
    if (!entry) {
      form.current?.reset();
      saved.current = true;
    }
  }, [state.ok, entry]);

  return (
    <>
      {!startOpen && (
        <button type="button" onClick={open} className={trigger ? "min-w-0 flex-1 text-left" : buttonClass()}>
          {trigger ?? (
            <>
              <Icon name="plus" size={18} />
              Ajouter
            </>
          )}
        </button>
      )}
      <dialog ref={dialog} onClose={onClose} className="m-auto w-[min(36rem,94vw)] bg-transparent p-0">
        <div className="mn-popover p-6 sm:p-7">
          <form ref={form} action={action} className="grid gap-5">
            {entry && <input type="hidden" name="id" value={entry.id} />}
            <div className="flex items-start justify-between">
              <h2 className="mn-display text-2xl">{entry ? "Modifier la ligne" : TITLES[kind]}</h2>
              <button type="button" onClick={() => dialog.current?.close()} className={squareClass()} aria-label="Fermer">
                <Icon name="close" />
              </button>
            </div>

            <fieldset className="mn-seg !grid grid-cols-4">
              <legend className="sr-only">Type</legend>
              {(Object.keys(TABS) as Kind[]).map((k) => (
                <label key={k}>
                  <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="sr-only" />
                  {TABS[k]}
                </label>
              ))}
            </fieldset>

            <div className="grid grid-cols-[1fr_auto] gap-3">
              <label className={labelClass}>
                Quoi
                <input name="label" required maxLength={80} defaultValue={entry?.label} placeholder={PLACEHOLDERS[kind]} className="uppercase" />
              </label>
              <label className={labelClass}>
                Montant €
                <input name="amount" required inputMode="decimal" defaultValue={entry ? amountInput(entry.amount) : ""} placeholder="12,50" className="w-32" />
              </label>
            </div>

            {kind === "debt" && (
              <label className={labelClass}>
                Avec qui
                <input name="person" required maxLength={60} defaultValue={entry?.person} placeholder="Julien" list="mn-people" autoComplete="off" />
                <datalist id="mn-people">
                  {people.map((p) => (
                    <option key={p} value={p} />
                  ))}
                </datalist>
              </label>
            )}

            {kind === "passage" && (
              <p className="mn-inset px-4 py-3 text-sm">
                De l&apos;argent qui n&apos;est pas à toi : le solde du compte bouge, ton bilan non. Note « Reçu d&apos;avance » quand il arrive, puis « Payé avec » quand il repart.
              </p>
            )}

            {kind === "deposit" && (
              <p className="mn-inset px-4 py-3 text-sm">
                {names.deposits.length
                  ? "Toujours ton argent, chez quelqu'un d'autre : ni une dépense quand tu la verses, ni un revenu quand on te la rend."
                  : "Crée d'abord la caution dans la page Épargne, tu pourras ensuite y rattacher cette ligne."}
              </p>
            )}

            {(kind === "expense" || kind === "charge") && entry?.deposit && (
              <p className="mn-inset px-4 py-3 text-sm">
                <input type="hidden" name="deposit" value={entry.deposit} />
                Retenu sur la caution « {names.deposits.find((d) => d.id === entry.deposit)?.name ?? "?"} » : compté comme dépensé, sans toucher ton compte.
              </p>
            )}

            {kind === "charge" && !entry?.deposit && names.deposits.length > 0 && (
              <div className="grid gap-3">
                <label className={labelClass}>
                  Dont caution €
                  <input name="depositPart" inputMode="decimal" placeholder="0" className="w-32" />
                  <span className="text-sm font-normal text-[var(--mn-muted)]">Loyer et caution payés ensemble : cette part passe dans sa propre ligne, le reste est ta charge.</span>
                </label>
                <Chips legend="Pour la caution" name="depositFor" options={names.deposits} defaultValue={names.deposits[0].id} />
              </div>
            )}

            {(kind === "expense" || kind === "charge") && !entry?.deposit && names.held > 0 && (
              <label className={labelClass}>
                Dont payé avec de l&apos;argent de passage €
                <input name="passagePart" inputMode="decimal" placeholder="0" className="w-32" />
                <span className="text-sm font-normal text-[var(--mn-muted)]">
                  Il te reste {formatMoney(names.held)} qui ne sont pas à toi. Cette part passe dans sa propre ligne : seul le reste compte comme ta dépense.
                </span>
              </label>
            )}

            {kind === "transfer" && <input type="hidden" name="category" value="virement" />}
            <fieldset className={`grid gap-2 ${kind === "transfer" ? "hidden" : ""}`} disabled={kind === "transfer"}>
              <legend className={`${labelClass} mb-1.5`}>Catégorie</legend>
              <div className="flex flex-wrap gap-2">
                {categories[kind].map((c, i) => (
                  <label key={`${kind}-${c.id}`} className="cursor-pointer">
                    <input
                      type="radio"
                      name="category"
                      value={c.id}
                      required
                      defaultChecked={entry?.kind === kind ? entry.category === c.id : i === 0}
                      className="peer sr-only"
                    />
                    <span className="mn-chip">
                      {c.emoji} {c.label}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            {kind === "savings" && names.livrets.length > 0 && (
              <Chips legend="Livret" name="livret" options={names.livrets} defaultValue={entry?.livret ?? names.livrets[0].id} />
            )}
            {kind === "deposit" && names.deposits.length > 0 && (
              <Chips legend="Quelle caution" name="deposit" options={names.deposits} defaultValue={entry?.deposit ?? names.deposits[0].id} />
            )}
            {kind === "savings" && (
              <label className="flex cursor-pointer items-center gap-3 text-sm">
                <input type="checkbox" name="passing" defaultChecked={entry?.passing} className="h-5 w-5" />
                <span>
                  Argent de passage, pas à moi <span className="text-[var(--mn-muted)]">(le solde du livret bouge, tes stats non)</span>
                </span>
              </label>
            )}
            {kind === "transfer" ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <Chips legend="De" name="account" options={names.accounts} defaultValue={entry?.account ?? MAIN_ACCOUNT.id} />
                <Chips legend="Vers" name="to" options={names.accounts} defaultValue={entry?.to ?? names.accounts[1]?.id ?? MAIN_ACCOUNT.id} />
              </div>
            ) : (
              names.accounts.length > 1 && (
                <Chips legend="Compte" name="account" options={names.accounts} defaultValue={entry?.account ?? MAIN_ACCOUNT.id} />
              )
            )}

            <div className="grid grid-cols-[auto_1fr] gap-3">
              <label className={labelClass}>
                Date
                <input type="date" name="date" required defaultValue={entry?.date ?? defaultDate} />
              </label>
              <label className={labelClass}>
                Note (optionnel)
                <input name="note" maxLength={500} defaultValue={entry?.note} placeholder="Avec qui, pourquoi…" />
              </label>
            </div>

            <label className="flex cursor-pointer items-center gap-3 text-sm">
              <input type="checkbox" name="pending" defaultChecked={entry?.pending} className="h-5 w-5" />
              <span>
                Encore en cours à la banque <span className="text-[var(--mn-muted)]">(remplacée au prochain import)</span>
              </span>
            </label>
            {kind === "expense" && (
              <label className="flex cursor-pointer items-center gap-3 text-sm font-semibold">
                <input type="checkbox" name="regret" defaultChecked={entry?.regret} className="h-5 w-5" />
                Je regrette déjà 😬
              </label>
            )}
            {entry && sameLabel > 1 && (kind === "expense" || kind === "charge" || kind === "income") && (
              <label className="flex cursor-pointer items-start gap-3 mn-inset p-3 text-sm font-semibold">
                <input type="checkbox" name="applyAll" className="mt-0.5 h-5 w-5 shrink-0" />
                <span>
                  Appliquer ce type et cette catégorie aux {sameLabel} lignes « {entry.label} »
                  <span className="block font-semibold text-[var(--mn-muted)]">et aux prochains imports</span>
                </span>
              </label>
            )}

            {state.error && <p className="text-sm font-semibold text-[var(--mn-red)]">{state.error}</p>}
            <div className="flex justify-end">
              <button disabled={pending} className={buttonClass()}>
                <span>{pending ? "…" : entry ? "Enregistrer" : "Ajouter"}</span>
              </button>
            </div>
          </form>
        </div>
      </dialog>
    </>
  );
}

/** One-choice chips (account, livret, caution) sent as `name` with the form. */
function Chips({ legend, name, options, defaultValue }: { legend: string; name: string; options: { id: string; name: string; emoji: string }[]; defaultValue: string }) {
  return (
    <fieldset className="grid gap-2">
      <legend className={`${labelClass} mb-1.5`}>{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label key={o.id} className="cursor-pointer">
            <input type="radio" name={name} value={o.id} defaultChecked={o.id === defaultValue} className="peer sr-only" />
            <span
              className="mn-chip"
            >
              {o.emoji} {o.name}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
