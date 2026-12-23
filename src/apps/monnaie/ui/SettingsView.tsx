import Link from "next/link";
import type { ReactNode } from "react";
import { accountBalanceAt, accountFlow, accountNamesOf, categoriesOf, checkpointChecks, formatDay, formatMoney, formatSigned, getCategory, KIND_LABELS, savingsAccountBalances, type Ledger } from "../money";
import { removeCategory, removeCheckpoint, removeCurrentAccount, removeRecurring, removeRule, removeSavingsAccount } from "../server/actions";
import { CategoryBudgetsForm, CategoryForm, CheckpointForm, CurrentAccountForm, RecurringForm, RestoreForm, SavingsAccountForm, SettingsForm } from "./forms";
import { Icon } from "./icons";
import { ImportClient } from "./ImportClient";
import { LinkPending, PendingButton } from "./motion";
import { BASE, buttonClass, Panel, PanelTitle, squareClass, Tag } from "./kit";
import { Screen } from "./Screen";

/** Tabs of the settings, each at /reglages/<key> (the first one at /reglages). */
export const SETTINGS_TABS = [
  { key: "", label: "Budget", hint: "Plafond plaisir, par catégorie" },
  { key: "comptes", label: "Comptes", hint: "Tes comptes, tes livrets et leur solde" },
  { key: "import", label: "Import", hint: "Relevés bancaires, règles" },
  { key: "categories", label: "Catégories", hint: "Les tiennes" },
  { key: "recurrents", label: "Récurrents", hint: "Ce qui revient chaque mois" },
  { key: "pointages", label: "Pointages", hint: "Le vrai solde du compte" },
  { key: "donnees", label: "Données", hint: "Export, sauvegarde" },
] as const;

export type SettingsTab = (typeof SETTINGS_TABS)[number]["key"];

export function SettingsView({ ledger, today, tab }: { ledger: Ledger; today: string; tab: SettingsTab }) {
  const current = SETTINGS_TABS.find((t) => t.key === tab)!;
  return (
    <Screen section="reglages" title="Réglages" subtitle={`${current.label} · ${current.hint}`}>
      <div className="grid items-start gap-8 grid-cols-1 lg:grid-cols-[12rem_minmax(0,1fr)]">
        <nav className="flex gap-2 overflow-x-auto pb-2 lg:sticky lg:top-4 lg:grid lg:overflow-visible lg:pb-0" aria-label="Réglages">
          {SETTINGS_TABS.map((t) =>
            t.key === tab ? (
              <span
                key={t.key}
                aria-current="page"
                className="mn-nav shrink-0"
              >
                {t.label}
              </span>
            ) : (
              <Link
                key={t.key}
                href={t.key ? `${BASE}/reglages/${t.key}` : `${BASE}/reglages`}
                className="mn-nav shrink-0"
              >
                {t.label}
                <LinkPending />
              </Link>
            ),
          )}
        </nav>
        <div className="grid min-w-0 grid-cols-1 gap-2.5">{TABS[tab](ledger, today)}</div>
      </div>
    </Screen>
  );
}

const TABS: Record<SettingsTab, (ledger: Ledger, today: string) => ReactNode> = {
  "": (ledger) => (
    <>
      <Panel>
        <h2 className="mn-display mb-4 text-lg">Budget plaisir</h2>
        <SettingsForm settings={ledger.settings} />
      </Panel>
          <Panel>
            <PanelTitle aside={<Tag>€ / mois</Tag>}>Budgets par catégorie</PanelTitle>
            <p className="mb-5 max-w-3xl text-[var(--mn-muted)]">
              Un plafond par catégorie plaisir (ex. Restau 80 €). Sur la page du mois, la barre montre le plafond et passe au rouge s&apos;il est dépassé. Vide = pas
              de plafond.
            </p>
            <CategoryBudgetsForm categories={categoriesOf(ledger).expense} budgets={ledger.categoryBudgets} />
          </Panel>
    </>
  ),
  comptes: (ledger, today) => {
    const balances = savingsAccountBalances(ledger);
    const main = accountBalanceAt(ledger, today);
    const unassigned = (balances.get("") ?? 0) + ledger.settings.savingsStart;
    const total = [...balances.values()].reduce((n, b) => n + b, 0) + ledger.settings.savingsStart;
    return (
      <>
        <Panel>
          <PanelTitle aside={<Tag>{ledger.accounts.length + 1}</Tag>}>Tes comptes courants</PanelTitle>
          <p className="mb-5 max-w-3xl text-[var(--mn-muted)]">
            Le compte principal (Caisse d&apos;Épargne) suit tes pointages de solde. Chaque autre compte (Revolut, Crédit Mutuel…) a ses propres lignes, et les
            virements entre tes comptes sont neutres : ni dépense ni revenu. Un compte pro est affiché ici mais reste hors de tes stats perso.
          </p>
          <ul className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <AccountCard emoji="💳" name="Compte courant" hint="principal · d'après tes pointages" balance={main} />
            {ledger.accounts.map((a) => {
              const count = ledger.entries.filter((e) => e.account === a.id || e.to === a.id).length;
              return (
                <AccountCard
                  key={a.id}
                  emoji={a.emoji}
                  name={a.name}
                  hint={`${a.personal ? "" : "pro · "}${count} ligne${count > 1 ? "s" : ""}`}
                  balance={ledger.entries.reduce((n, e) => n + accountFlow(e, a.id), a.start ?? 0)}
                  remove={count ? undefined : removeCurrentAccount.bind(null, a.id)}
                />
              );
            })}
          </ul>
          <CurrentAccountForm />
        </Panel>

        <Panel>
          <PanelTitle aside={<Tag>{formatMoney(total)} en tout</Tag>}>Tes livrets</PanelTitle>
          <p className="mb-5 max-w-3xl text-[var(--mn-muted)]">
            Chaque virement vers ou depuis l&apos;épargne appartient à un livret. Importe le relevé d&apos;un livret (onglet Import) : ses virements sont
            rattachés aux lignes du compte courant, et ses intérêts ajoutés. Pour un compte sans relevé (un bot, de la crypto), coche « valeur notée à la main » :
            tu notes ses valeurs dans Épargne.
          </p>
          {ledger.savingsAccounts.length > 0 && (
            <ul className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {ledger.savingsAccounts.map((a) => {
                const count = ledger.entries.filter((e) => e.kind === "savings" && e.livret === a.id).length;
                return (
                  <li key={a.id} className="mn-inset flex items-center gap-3 px-4 py-3">
                    <span className="mn-tile" aria-hidden>
                      {a.emoji}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-[var(--mn-text)]">{a.name}</span>
                      <span className="block truncate text-sm text-[var(--mn-muted)]">
                        {a.tracked ? "valeur notée à la main" : `${count} ligne${count > 1 ? "s" : ""}`}
                      </span>
                    </span>
                    <span className="mn-display">{formatMoney(balances.get(a.id) ?? 0)}</span>
                    <form action={removeSavingsAccount.bind(null, a.id)}>
                      <PendingButton className={squareClass()} label={`Supprimer ${a.name}`} title="Supprimer (ses lignes restent, sans livret)">
                        <Icon name="close" size={18} />
                      </PendingButton>
                    </form>
                  </li>
                );
              })}
            </ul>
          )}
          {unassigned !== 0 && (
            <p className="mb-6 text-sm text-[var(--mn-muted)]">
              Pas encore rattaché à un livret : <b className="text-[var(--mn-text)]">{formatMoney(unassigned)}</b>
            </p>
          )}
          <SavingsAccountForm />
        </Panel>
      </>
    );
  },
  import: (ledger) => (
    <>
      <ImportClient names={accountNamesOf(ledger)} />
          <Panel>
            <PanelTitle aside={<Tag>{ledger.rules.length}</Tag>}>Règles d&apos;import</PanelTitle>
            {ledger.rules.length ? (
              <ul className="divide-y divide-[var(--mn-line)]">
                {[...ledger.rules]
                  .sort((a, b) => a.match.localeCompare(b.match))
                  .map((rule) => (
                    <li key={rule.match} className="flex items-center gap-4 py-2.5">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{rule.match}</span>
                        <span className="block truncate text-sm text-[var(--mn-muted)]">
                          {rule.ignore
                            ? "Ignorée à l'import"
                            : [rule.kind && KIND_LABELS[rule.kind], rule.kind && rule.category && getCategory(rule.kind, rule.category, categoriesOf(ledger)).label, rule.person, rule.label]
                                .filter(Boolean)
                                .join(" · ")}
                        </span>
                      </span>
                      <form action={removeRule.bind(null, rule.match)}>
                        <PendingButton className={squareClass()} label={`Supprimer la règle ${rule.match}`}>
                          <Icon name="close" size={18} />
                        </PendingButton>
                      </form>
                    </li>
                  ))}
              </ul>
            ) : (
              <p className="text-[var(--mn-muted)]">Aucune règle. Elles se créent quand tu corriges une ligne pendant un import.</p>
            )}
          </Panel>
    </>
  ),
  categories: (ledger) => (
        <Panel>
          <PanelTitle aside={<Tag>{ledger.customCategories.length}</Tag>}>Tes catégories</PanelTitle>
          <p className="mb-5 max-w-3xl text-[var(--mn-muted)]">
            Crée tes propres catégories pour des stats plus fines (ex. « Domaine &amp; VPS » avec les mots-clés CONTABO, OVH). Elles apparaissent partout :
            saisie, import, graphiques.
          </p>
          <CategoryForm />
          {ledger.customCategories.length > 0 && (
            <ul className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {ledger.customCategories.map((c) => {
                const count = ledger.entries.filter((e) => e.kind === c.kind && e.category === c.id).length;
                const keywords = ledger.rules.filter((r) => r.contains && r.category === c.id).map((r) => r.match);
                return (
                  <li key={c.id} className="mn-inset flex items-center gap-3 px-4 py-3">
                    <span className="mn-tile" aria-hidden>
                      {c.emoji}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-[var(--mn-text)]">{c.label}</span>
                      <span className="block truncate text-sm text-[var(--mn-muted)]">
                        {KIND_LABELS[c.kind]} · {count} ligne{count > 1 ? "s" : ""}
                        {keywords.length > 0 && ` · ${keywords.join(", ")}`}
                      </span>
                    </span>
                    <form action={removeCategory.bind(null, c.id)}>
                      <PendingButton className={squareClass()} label={`Supprimer la catégorie ${c.label}`} title="Supprimer (ses lignes passent en « Autre »)">
                        <Icon name="close" size={18} />
                      </PendingButton>
                    </form>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
  ),
  recurrents: (ledger) => (
    <>
      <Panel>
        <h2 className="mn-display mb-4 text-lg">Nouveau récurrent</h2>
        <p className="mb-6 text-[var(--mn-muted)]">Salaire, loyer, électricité, assurances, abonnements… Sur la page du mois, un bouton les ajoute tous d&apos;un coup.</p>
        <RecurringForm categories={categoriesOf(ledger)} />
      </Panel>
          <Panel>
            <PanelTitle aside={<Tag>{ledger.recurring.length}</Tag>}>Tes récurrents</PanelTitle>
            {ledger.recurring.length ? (
              <ul className="divide-y divide-[var(--mn-line)]">
                {ledger.recurring.map((r) => {
                  const category = getCategory(r.kind, r.category, categoriesOf(ledger));
                  return (
                    <li key={r.id} className="flex items-center gap-4 py-3">
                      <span className="text-2xl" aria-hidden>
                        {category.emoji}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-lg font-semibold">{r.label}</span>
                        <span className="block text-sm text-[var(--mn-muted)]">
                          {KIND_LABELS[r.kind]} · {category.label} · le {r.day}
                        </span>
                      </span>
                      <span className={`mn-display text-xl ${r.kind === "expense" ? "text-[var(--mn-accent)]" : ""}`}>{formatMoney(r.amount)}</span>
                      <form action={removeRecurring.bind(null, r.id)}>
                        <PendingButton className={squareClass()} label={`Supprimer ${r.label}`}>
                          <Icon name="close" size={18} />
                        </PendingButton>
                      </form>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-[var(--mn-muted)]">Aucun récurrent pour l&apos;instant.</p>
            )}
          </Panel>
    </>
  ),
  pointages: (ledger, today) => (
        <Panel>
          <PanelTitle aside={<Tag>{ledger.checkpoints.length}</Tag>}>Pointages du solde</PanelTitle>
          <p className="mb-5 max-w-3xl text-[var(--mn-muted)]">
            Note de temps en temps le solde de ton compte courant (le soir, opérations du jour passées). L&apos;app s&apos;en sert pour afficher ton vrai solde
            chaque mois, et compare chaque pointage au précédent : un écart veut dire qu&apos;une opération manque ou est en double entre les deux dates.
          </p>
          <CheckpointForm today={today} />
          {checkpointChecks(ledger).length > 0 && (
            <ul className="mt-6 divide-y divide-[var(--mn-line)]">
              {checkpointChecks(ledger).reverse().map(({ checkpoint, expected, gap }) => (
                <li key={checkpoint.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold capitalize">{formatDay(checkpoint.date)}</span>
                    <span className="block text-sm text-[var(--mn-muted)]">
                      {expected === null
                        ? "Premier pointage : la référence."
                        : gap === 0
                          ? "Pile ce que prévoyaient tes opérations."
                          : `Attendu ${formatMoney(expected)} d'après tes opérations depuis le pointage précédent.`}
                    </span>
                  </span>
                  <span className="mn-display text-2xl">{formatMoney(checkpoint.balance)}</span>
                  {gap !== null && (
                    <span
                      className={`mn-badge ${gap === 0 ? "mn-badge--good" : "mn-badge--bad"}`}
                    >
                      {gap === 0 ? "✓ OK" : `Écart ${formatSigned(gap)}`}
                    </span>
                  )}
                  <form action={removeCheckpoint.bind(null, checkpoint.id)}>
                    <PendingButton className={squareClass()} label={`Supprimer le pointage du ${checkpoint.date}`}>
                      <Icon name="close" size={18} />
                    </PendingButton>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </Panel>
  ),
  donnees: () => (
        <Panel>
          <PanelTitle>Exporter & sauvegarder</PanelTitle>
          <div className="grid gap-8 lg:grid-cols-2">
            <div className="grid content-start gap-4">
              <p className="text-[var(--mn-muted)]">Toutes tes lignes en CSV (Excel, Numbers, Google Sheets), ou une sauvegarde complète à restaurer ailleurs (ex. passer du local à la prod).</p>
              <div className="flex flex-wrap gap-4">
                <a href="/api/monnaie/export.csv" className={buttonClass("dark", "sm")}>
                  <span>CSV</span>
                </a>
                <a href="/api/monnaie/backup.json" className={buttonClass("accent", "sm")}>
                  <span>Sauvegarde</span>
                </a>
              </div>
            </div>
            <div className="grid content-start gap-4">
              <p className="text-[var(--mn-muted)]">Restaurer une sauvegarde remplace tout. Les données actuelles sont gardées dans un fichier à part, au cas où.</p>
              <RestoreForm />
            </div>
          </div>
        </Panel>
  ),
};

function AccountCard({ emoji, name, hint, balance, remove }: { emoji: string; name: string; hint: string; balance: number | null; remove?: () => Promise<void> }) {
  return (
    <li className="mn-inset flex items-center gap-3 px-4 py-3">
      <span className="mn-tile" aria-hidden>
        {emoji}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium text-[var(--mn-text)]">{name}</span>
        <span className="block truncate text-sm text-[var(--mn-muted)]">{hint}</span>
      </span>
      <span className={`mn-display ${balance !== null && balance < 0 ? "text-[var(--mn-red)]" : ""}`}>{balance === null ? "—" : formatMoney(balance)}</span>
      {remove && (
        <form action={remove}>
          <PendingButton className={squareClass()} label={`Supprimer ${name}`}>
            <Icon name="close" size={18} />
          </PendingButton>
        </form>
      )}
    </li>
  );
}
