"use client";

import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { amountInput, CUSTOMIZABLE_KINDS, MAIN_ACCOUNT, type Categories, type Category, type CurrentAccount, type Kind, type Settings } from "../money";
import { createCategory, createCheckpoint, createCurrentAccount, createDeposit, returnDeposit, createSavingsAccount, createValuation, updateCategoryBudgets, createGoal, createRecurring, moveMoney, removeGoal, restoreBackup, updateSettings, type FormState } from "../server/actions";
import { Icon } from "./icons";
import { buttonClass, squareClass } from "./kit";
import { categoryOptions, kindOptions, Picker } from "./Picker";

const labelClass = "grid gap-1.5 mn-label";

/** Form wired to a Server Action: shows its message or error, and empties itself after a success. */
function ActionForm({
  action,
  children,
  className = "",
  reset = true,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  children: (pending: boolean) => ReactNode;
  className?: string;
  reset?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok && reset) form.current?.reset();
  }, [state.ok, reset]);
  return (
    <form ref={form} action={formAction} className={className}>
      {children(pending)}
      {(state.error || state.message) && (
        <p className={`col-span-full text-sm font-semibold ${state.error ? "text-[var(--mn-red)]" : "text-[var(--mn-good)]"}`} role="status">
          {state.error ?? state.message}
        </p>
      )}
    </form>
  );
}

export function NewGoalForm() {
  return (
    <ActionForm action={createGoal} className="grid gap-4 sm:grid-cols-[5rem_1fr_9rem_auto] sm:items-end">
      {(pending) => (
        <>
          <label className={labelClass}>
            Emoji
            <input name="emoji" maxLength={16} placeholder="🎯" className="w-full text-center" />
          </label>
          <label className={labelClass}>
            Objectif
            <input name="name" required maxLength={60} placeholder="Voyage au Japon" />
          </label>
          <label className={labelClass}>
            Cible €
            <input name="target" required inputMode="decimal" placeholder="2 000" className="w-full" />
          </label>
          <button disabled={pending} className={buttonClass()}>
            <span>Créer</span>
          </button>
        </>
      )}
    </ActionForm>
  );
}

/** Put money in or take it out of a goal. */
export function GoalMoneyForm({ id }: { id: string }) {
  return (
    <ActionForm action={moveMoney.bind(null, id)} className="grid grid-cols-[1fr_auto_auto] gap-2">
      {(pending) => (
        <>
          <input name="amount" required inputMode="decimal" placeholder="50" aria-label="Montant" className="min-w-0" />
          <button name="direction" value="in" disabled={pending} className={`${buttonClass("accent", "sm")} !min-w-0 !px-4`} title="Mettre de côté">
            <span>+ Ranger</span>
          </button>
          <button name="direction" value="out" disabled={pending} className={`${buttonClass("dark", "sm")} !min-w-0 !px-4`} title="Reprendre">
            <span>− Piocher</span>
          </button>
        </>
      )}
    </ActionForm>
  );
}

export function DeleteGoalButton({ id, name }: { id: string; name: string }) {
  return (
    <button
      onClick={async () => {
        if (confirm(`Supprimer l'objectif « ${name} » ?`)) await removeGoal(id);
      }}
      className={squareClass()}
      aria-label={`Supprimer ${name}`}
    >
      <Icon name="close" />
    </button>
  );
}

export function SettingsForm({ settings }: { settings: Settings }) {
  return (
    <ActionForm action={updateSettings} reset={false} className="grid gap-5">
      {(pending) => (
        <>
          <label className={labelClass}>
            Budget plaisir / mois (€)
            <input name="monthlyBudget" inputMode="decimal" defaultValue={amountInput(settings.monthlyBudget)} placeholder="300" />
            <span className="text-xs font-semibold text-[var(--mn-muted)]">Le max que tu t&apos;autorises en dépenses pas nécessaires. Vide = pas de budget.</span>
          </label>
          <label className={labelClass}>
            Solde du livret au départ (€)
            <input name="savingsStart" inputMode="decimal" defaultValue={amountInput(settings.savingsStart)} placeholder="2 500" />
            <span className="text-xs font-semibold text-[var(--mn-muted)]">
              Ce qu&apos;il y avait sur ton livret avant ta première ligne « Épargne » ici. Les virements font évoluer le solde.
            </span>
          </label>
          <p className="text-sm text-[var(--mn-muted)]">
            Les charges (loyer, électricité, eau, gaz, assurances…) ne comptent pas dans ce budget : ajoute-les en lignes « Charge », ou en récurrents juste à côté.
          </p>
          <div>
            <button disabled={pending} className={buttonClass()}>
              <span>Enregistrer</span>
            </button>
          </div>
        </>
      )}
    </ActionForm>
  );
}

export function RecurringForm({ categories }: { categories: Categories }) {
  // Debts and cautions are one-off, transfers stay between my accounts: not offered as recurring.
  const [kind, setKind] = useState<Exclude<Kind, "debt" | "transfer" | "passage" | "deposit">>("income");
  const [category, setCategory] = useState(categories.income[0].id);
  return (
    <ActionForm action={createRecurring} className="grid gap-4 sm:grid-cols-2">
      {(pending) => (
        <>
          <div className={labelClass}>
            Type
            <Picker
              ariaLabel="Type"
              name="kind"
              value={kind}
              onChange={(v) => {
                setKind(v as Exclude<Kind, "debt" | "transfer" | "passage" | "deposit">);
                setCategory(categories[v as Kind][0].id);
              }}
              options={kindOptions(["income", "charge", "savings", "expense"])}
            />
          </div>
          <div className={labelClass}>
            Catégorie
            <Picker ariaLabel="Catégorie" name="category" value={category} onChange={setCategory} options={categoryOptions(categories[kind])} />
          </div>
          <label className={labelClass}>
            Nom
            <input name="label" required maxLength={80} placeholder={{ income: "Salaire", charge: "Loyer", savings: "Virement livret A", expense: "Netflix" }[kind]} className="uppercase" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className={labelClass}>
              Montant €
              <input name="amount" required inputMode="decimal" placeholder="2 100" className="min-w-0" />
            </label>
            <label className={labelClass}>
              Le
              <input name="day" type="number" required min={1} max={28} defaultValue={1} className="min-w-0" />
            </label>
          </div>
          <div className="col-span-full">
            <button disabled={pending} className={buttonClass()}>
              <span>Ajouter</span>
            </button>
          </div>
        </>
      )}
    </ActionForm>
  );
}

/** Replaces all the data with a backup file, after an explicit confirmation. */
export function RestoreForm() {
  return (
    <ActionForm action={restoreBackup} className="grid gap-4">
      {(pending) => (
        <>
          <input
            type="file"
            name="file"
            accept=".json,application/json"
            required
            className="text-sm font-semibold text-[var(--mn-body)] file:mr-3 file:h-10 file:rounded-full file:border file:border-solid file:border-[var(--mn-line-strong)] file:bg-[var(--mn-panel-2)] file:px-4 file:font-semibold file:text-[var(--mn-text)]"
          />
          <label className="flex items-center gap-3 text-sm font-semibold text-[var(--mn-red)]">
            <input type="checkbox" name="confirm" className="h-5 w-5" />
            Je remplace toutes les données actuelles par cette sauvegarde
          </label>
          <div>
            <button disabled={pending} className={buttonClass("dark", "sm")}>
              <span>Restaurer</span>
            </button>
          </div>
        </>
      )}
    </ActionForm>
  );
}

/** Records the real balance read in the bank app. `today` is YYYY-MM-DD. */
export function CheckpointForm({ today }: { today: string }) {
  return (
    <ActionForm action={createCheckpoint} className="grid gap-4 sm:grid-cols-[1fr_auto_auto] sm:items-end">
      {(pending) => (
        <>
          <label className={labelClass}>
            Solde lu dans l&apos;appli bancaire (€)
            <input name="balance" required inputMode="decimal" placeholder="1 250,40 (ou -80)" />
          </label>
          <label className={labelClass}>
            Au soir du
            <input type="date" name="date" required defaultValue={today} />
          </label>
          <button disabled={pending} className={buttonClass()}>
            <span>Pointer</span>
          </button>
        </>
      )}
    </ActionForm>
  );
}

/** New category, with keywords that move the matching lines and feed the next imports. */
export function CategoryForm() {
  const [kind, setKind] = useState<Kind>("expense");
  return (
    <ActionForm action={createCategory} className="grid gap-4 sm:grid-cols-[9rem_5rem_1fr] sm:items-end">
      {(pending) => (
        <>
          <div className={labelClass}>
            Type
            <Picker ariaLabel="Type" name="kind" value={kind} onChange={(v) => setKind(v as Kind)} options={kindOptions(CUSTOMIZABLE_KINDS)} />
          </div>
          <label className={labelClass}>
            Emoji
            <input name="emoji" maxLength={16} placeholder="🖥️" className="w-full text-center" />
          </label>
          <label className={labelClass}>
            Nom
            <input name="label" required maxLength={30} placeholder="Domaine & VPS" />
          </label>
          <label className={`${labelClass} sm:col-span-3`}>
            Mots-clés (optionnel, séparés par des virgules)
            <input name="keywords" maxLength={300} placeholder="CONTABO, OVH" className="uppercase" />
            <span className="text-xs font-semibold text-[var(--mn-muted)]">
              Les lignes dont le libellé contient un de ces mots passent dans cette catégorie, et les prochains imports aussi.
            </span>
          </label>
          <div>
            <button disabled={pending} className={buttonClass()}>
              <span>Créer</span>
            </button>
          </div>
        </>
      )}
    </ActionForm>
  );
}

export function CurrentAccountForm() {
  return (
    <ActionForm action={createCurrentAccount} className="grid gap-4 sm:grid-cols-[5rem_1fr_auto_auto] sm:items-end">
      {(pending) => (
        <>
          <label className={labelClass}>
            Emoji
            <input name="emoji" maxLength={16} placeholder="💳" className="w-full text-center" />
          </label>
          <label className={labelClass}>
            Nom
            <input name="name" required maxLength={30} placeholder="Revolut" />
          </label>
          <label className="flex cursor-pointer items-center gap-2 pb-3 text-sm font-semibold" title="Ses lignes ne comptent pas dans tes stats perso">
            <input type="checkbox" name="pro" className="h-5 w-5" />
            Compte pro
          </label>
          <div>
            <button disabled={pending} className={buttonClass()}>
              <span>Ajouter</span>
            </button>
          </div>
        </>
      )}
    </ActionForm>
  );
}

export function SavingsAccountForm() {
  return (
    <ActionForm action={createSavingsAccount} className="grid gap-4 sm:grid-cols-[5rem_1fr_auto_auto] sm:items-end">
      {(pending) => (
        <>
          <label className={labelClass}>
            Emoji
            <input name="emoji" maxLength={16} placeholder="🐷" className="w-full text-center" />
          </label>
          <label className={labelClass}>
            Nom
            <input name="name" required maxLength={30} placeholder="Livret A" />
          </label>
          <label className="flex cursor-pointer items-center gap-2 pb-2.5 text-sm font-medium" title="Pour un compte que tu ne peux pas importer (bot, crypto…) : tu notes sa valeur de temps en temps">
            <input type="checkbox" name="tracked" className="h-5 w-5" />
            Valeur notée à la main
          </label>
          <div>
            <button disabled={pending} className={buttonClass()}>
              <span>Ajouter</span>
            </button>
          </div>
        </>
      )}
    </ActionForm>
  );
}

/** Records what a tracked livret was worth at a date. `today` is YYYY-MM-DD. */
export function ValuationForm({ livret, today }: { livret: string; today: string }) {
  return (
    <ActionForm action={createValuation.bind(null, livret)} className="grid grid-cols-2 items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
      {(pending) => (
        <>
          <label className={labelClass}>
            Valeur (€)
            <input name="value" required inputMode="decimal" placeholder="8 500" className="min-w-0" />
          </label>
          <label className={labelClass}>
            À la date du
            <input type="date" name="date" required defaultValue={today} max={today} className="min-w-0" />
          </label>
          <button disabled={pending} className={`${buttonClass()} col-span-2 sm:col-span-1`}>
            Pointer
          </button>
        </>
      )}
    </ActionForm>
  );
}

/** The account the money left or came back on; nothing to choose with a single one. */
function AccountField({ label, accounts }: { label: string; accounts: CurrentAccount[] }) {
  const [account, setAccount] = useState(MAIN_ACCOUNT.id);
  if (accounts.length < 2) return null;
  return (
    <div className={labelClass}>
      {label}
      <Picker ariaLabel={label} name="account" value={account} onChange={setAccount} options={accounts.map((a) => ({ value: a.id, label: a.name, emoji: a.emoji }))} />
    </div>
  );
}

/** A new caution. `today` is YYYY-MM-DD. */
export function DepositForm({ accounts, today }: { accounts: CurrentAccount[]; today: string }) {
  return (
    <ActionForm action={createDeposit} className="grid grid-cols-2 content-start items-end gap-3">
      {(pending) => (
        <>
          <label className={`${labelClass} col-span-2`}>
            Pour quoi
            <input name="name" required maxLength={40} placeholder="Appart rue des Lilas" />
          </label>
          <label className={labelClass}>
            Montant (€)
            <input name="amount" inputMode="decimal" placeholder="600" className="min-w-0" />
          </label>
          <label className={labelClass}>
            Versée le
            <input type="date" name="date" required defaultValue={today} className="min-w-0" />
          </label>
          <div className="col-span-2">
            <AccountField label="Depuis" accounts={accounts} />
          </div>
          <p className="col-span-2 text-[0.8125rem] text-[var(--mn-muted)]">
            Le paiement est déjà dans tes lignes ? Laisse le montant vide, puis ouvre sa ligne : type Caution, ou « Dont caution » s&apos;il y avait aussi un loyer.
          </p>
          <button disabled={pending} className={`${buttonClass()} col-span-2`}>
            Ajouter la caution
          </button>
        </>
      )}
    </ActionForm>
  );
}

/** What came back of a caution and what was kept, at a date. */
export function DepositReturnForm({ id, held, accounts, today }: { id: string; /** Still to get back, in cents. */ held: number; accounts: CurrentAccount[]; today: string }) {
  return (
    <ActionForm action={returnDeposit.bind(null, id)} className="grid grid-cols-2 items-end gap-3">
      {(pending) => (
        <>
          <label className={labelClass}>
            Rendu (€)
            <input name="returned" inputMode="decimal" placeholder={amountInput(held)} className="min-w-0" />
          </label>
          <label className={labelClass}>
            Retenu (€)
            <input name="kept" inputMode="decimal" placeholder="0" className="min-w-0" />
          </label>
          <label className={labelClass}>
            Le
            <input type="date" name="date" required defaultValue={today} className="min-w-0" />
          </label>
          <AccountField label="Sur" accounts={accounts} />
          <p className="col-span-2 text-[0.8125rem] text-[var(--mn-muted)]">
            Le retenu compte comme une charge, sans toucher ton compte. Le virement est déjà dans tes lignes ? Ouvre-le et choisis le type Caution, puis note ici seulement le retenu.
          </p>
          <button disabled={pending} className={`${buttonClass()} col-span-2`}>
            Enregistrer
          </button>
        </>
      )}
    </ActionForm>
  );
}

/** One budget field per plaisir category; empty = no budget. */
export function CategoryBudgetsForm({ categories, budgets }: { categories: Category[]; budgets: Record<string, number> }) {
  return (
    <ActionForm action={updateCategoryBudgets} reset={false} className="grid gap-4">
      {(pending) => (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {categories.map((c) => (
              <label key={c.id} className="grid grid-cols-[1fr_7rem] items-center gap-3 text-sm font-semibold text-[var(--mn-body)]">
                <span className="truncate">
                  {c.emoji} {c.label}
                </span>
                <input name={`budget-${c.id}`} inputMode="decimal" defaultValue={amountInput(budgets[c.id] ?? 0)} placeholder="—" className="!py-1.5 text-right" />
              </label>
            ))}
          </div>
          <div>
            <button disabled={pending} className={buttonClass("accent", "sm")}>
              <span>Enregistrer</span>
            </button>
          </div>
        </>
      )}
    </ActionForm>
  );
}
