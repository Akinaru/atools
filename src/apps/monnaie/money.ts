// Domain of the app: data types, categories, amounts and the stats computed from the ledger.
// Pure functions only (no I/O), shared by the UI, the Server Actions and the API.

/** Amounts are integers in cents, never floats. */
export type Cents = number;

/**
 * income: money in · expense: unnecessary spending (the budget) · charge: necessary bills (rent, energy…)
 * savings: a savings account (livret) moving: transfer with the current account ("depot" / "retrait") or
 * interest it earned ("interets", the current account does not move)
 * debt: money owed between me and a `person` (categories below).
 * transfer: money moved between two of my current accounts (`account` to `to`): neither spent nor earned.
 * passage: money that is not mine and only goes through (paid in advance by someone, spent for them later): the
 * account moves, no total counts it. A payment made partly with it is two lines: the "paye" part, and my own part.
 * deposit: a caution (`deposit`) paid, or given back: still my money, held by someone else, so neither spent nor earned.
 * What they keep of it is an expense or a charge with the same `deposit`: spent, without the account moving again.
 * Every line but a transfer happens on one current account, `account` (absent = the main one, MAIN_ACCOUNT).
 */
export type Kind = "income" | "expense" | "charge" | "savings" | "debt" | "transfer" | "passage" | "deposit";

export const KIND_LABELS: Record<Kind, string> = {
  income: "Revenu",
  expense: "Dépense plaisir",
  charge: "Charge",
  savings: "Épargne",
  debt: "Dette",
  transfer: "Virement interne",
  passage: "De passage",
  deposit: "Caution",
};

export type Entry = {
  id: string;
  kind: Kind;
  amount: Cents;
  label: string;
  category: string;
  /** YYYY-MM-DD */
  date: string;
  note: string;
  /** Expense only: "ça valait pas le coup". */
  regret: boolean;
  /** Set when the entry was added from a recurring template. */
  recurringId?: string;
  /** Debt only: who I owe, or who owes me. */
  person?: string;
  /** The current account the money moved on (CurrentAccount id); absent = the main one. Transfer: where it left. */
  account?: string;
  /** Transfer only: the current account it went to. */
  to?: string;
  /** Savings only: the livret (SavingsAccount id); absent = not attributed yet. */
  livret?: string;
  /** Savings transfer only: the money moved is not mine (see "passage"): the livret's balance moves, no total counts it. */
  passing?: boolean;
  /** Deposit: the caution (Deposit id) paid or given back. Expense or charge: it was taken out of this caution. */
  deposit?: string;
  /** Set when imported from the current-account export: identifies the bank operation, so it is never imported twice. */
  importId?: string;
  /** Set when matched with (or imported from) the other account's own export (livret, Revolut…): its operation id. */
  pocketImportId?: string;
  /** Imported only: the normalized label of the bank operation (see normalizeBankLabel), what the next imports match. */
  bankLabel?: string;
  /** Imported only: the day the bank booked it (YYYY-MM-DD), often 1 to 4 days after `date`. The balance follows it. */
  bookedDate?: string;
  /** Seen at the bank but not booked yet ("en cours"): counted already, replaced by the real operation at the next import. */
  pending?: boolean;
  createdAt: string;
};

/** Template added in one click each month (salary, rent, subscriptions…). */
export type Recurring = {
  id: string;
  kind: Kind;
  amount: Cents;
  label: string;
  category: string;
  /** Day of the month, 1 to 28 so it exists in every month. */
  day: number;
};

export type Goal = {
  id: string;
  name: string;
  emoji: string;
  target: Cents;
  saved: Cents;
  createdAt: string;
};

export type Settings = {
  /** Monthly budget for unnecessary spending. 0 = no budget. */
  monthlyBudget: Cents;
  /** Savings account balance before the first transfer tracked here. */
  savingsStart: Cents;
};

/** A livret (Livret A, Livret Jeune…): its balance is the sum of its savings lines. */
export type SavingsAccount = {
  id: string;
  name: string;
  emoji: string;
  /** Balance before its first line. */
  start?: Cents;
  /** An account I can't read (a trading bot run by someone else): its value comes from the valuations typed by hand. */
  tracked?: boolean;
};

/** A caution (a flat, a rental…): what is still held is the sum of its lines (see depositStatuses). */
export type Deposit = { id: string; name: string; emoji: string; createdAt: string };

/** Value of a tracked livret at the end of a day, as reported to me. One per livret and per day. */
export type Valuation = { id: string; livret: string; date: string; value: Cents; createdAt: string };

/**
 * A current account besides the main one (Revolut, Crédit Mutuel…). Its balance is the sum of its lines (its
 * history is imported from the start). Not `personal` (a business account): left out of the personal stats.
 */
export type CurrentAccount = { id: string; name: string; emoji: string; personal: boolean; /** Balance before its first line. */ start?: Cents };

/** The main current account, where lines without `account` happen; its balance comes from the checkpoints. */
export const MAIN_ACCOUNT: CurrentAccount = { id: "courant", name: "Compte courant", emoji: "💳", personal: true };

/** The main account then the others. */
export const currentAccounts = (ledger: Pick<Ledger, "accounts">): CurrentAccount[] => [MAIN_ACCOUNT, ...ledger.accounts];

/** The account a line happens on (where a transfer leaves). */
export const accountOf = (entry: Pick<Entry, "account">) => entry.account ?? MAIN_ACCOUNT.id;

/** Real current-account balance read in the bank app at the end of a day; may be negative. */
export type Checkpoint = { id: string; date: string; balance: Cents; createdAt: string };

/** What a bank operation becomes on import, learned from the user's corrections. */
export type ImportRule = {
  /** Normalized bank label (see normalizeBankLabel), or a word it contains when `contains` is set. */
  match: string;
  contains?: boolean;
  /** Ignore the operation instead of importing it. */
  ignore?: boolean;
  kind?: Kind;
  category?: string;
  /** Label to use instead of the bank one. */
  label?: string;
  person?: string;
  /** Transfer rule: my other account the money goes to or comes from. */
  account?: string;
  /** Income or spending of this other account that goes through the imported one (pro income received on the personal account). */
  via?: string;
};

export type Ledger = {
  entries: Entry[];
  recurring: Recurring[];
  goals: Goal[];
  rules: ImportRule[];
  checkpoints: Checkpoint[];
  accounts: CurrentAccount[];
  savingsAccounts: SavingsAccount[];
  valuations: Valuation[];
  deposits: Deposit[];
  /** Categories created by the user, next to the built-in ones. */
  customCategories: CustomCategory[];
  /** Monthly budget per plaisir category id (cents); absent = no budget. */
  categoryBudgets: Record<string, Cents>;
  settings: Settings;
  /** Current accounts and livrets the month page counts, chosen there; null = all of them (see countedAccounts). */
  counted: string[] | null;
};

export const EMPTY_LEDGER: Ledger = {
  entries: [],
  recurring: [],
  goals: [],
  rules: [],
  checkpoints: [],
  accounts: [],
  savingsAccounts: [],
  valuations: [],
  deposits: [],
  customCategories: [],
  categoryBudgets: {},
  settings: { monthlyBudget: 0, savingsStart: 0 },
  counted: null,
};

export type Category = { id: string; label: string; emoji: string };
export type CustomCategory = Category & { kind: Kind };
export type Categories = Record<Kind, Category[]>;

/** Kinds the user can add categories to (pockets and debts have fixed meanings). */
export const CUSTOMIZABLE_KINDS = ["expense", "charge", "income"] as const satisfies Kind[];

/** Built-in categories; use categoriesOf(ledger) to include the user's own. */
export const CATEGORIES: Categories = {
  expense: [
    { id: "resto", label: "Restau & fast-food", emoji: "🍔" },
    { id: "sorties", label: "Sorties", emoji: "🍻" },
    { id: "shopping", label: "Shopping", emoji: "🛍️" },
    { id: "jeux", label: "Jeux & loisirs", emoji: "🎮" },
    { id: "tech", label: "Tech", emoji: "💻" },
    { id: "abonnements", label: "Abonnements", emoji: "📺" },
    { id: "voyages", label: "Voyages", emoji: "✈️" },
    { id: "cadeaux", label: "Cadeaux", emoji: "🎁" },
    { id: "autre", label: "Autre", emoji: "🌀" },
  ],
  income: [
    { id: "salaire", label: "Salaire", emoji: "💼" },
    { id: "aides", label: "Aides & allocations", emoji: "🏛️" },
    { id: "freelance", label: "Freelance", emoji: "🧑‍💻" },
    { id: "revente", label: "Revente", emoji: "🏷️" },
    { id: "cadeau", label: "Cadeau", emoji: "🎁" },
    { id: "remboursement", label: "Remboursement (sécu, achat…)", emoji: "↩️" },
    { id: "autre", label: "Autre", emoji: "✨" },
  ],
  charge: [
    { id: "loyer", label: "Loyer", emoji: "🏠" },
    { id: "electricite", label: "Électricité", emoji: "⚡" },
    { id: "gaz", label: "Gaz", emoji: "🔥" },
    { id: "eau", label: "Eau", emoji: "💧" },
    { id: "assurances", label: "Assurances", emoji: "🛡️" },
    { id: "internet", label: "Internet & mobile", emoji: "📶" },
    { id: "transport", label: "Transport", emoji: "🚇" },
    { id: "essence", label: "Essence", emoji: "⛽" },
    { id: "courses", label: "Courses (supermarché)", emoji: "🛒" },
    { id: "sante", label: "Santé", emoji: "💊" },
    { id: "impots", label: "Impôts", emoji: "🧾" },
    { id: "sport", label: "Salle de sport", emoji: "🏋️" },
    { id: "maison", label: "Maison & entretien", emoji: "🔧" },
    { id: "banque", label: "Banque", emoji: "🏦" },
    { id: "autre", label: "Autre", emoji: "📎" },
  ],
  savings: [
    { id: "depot", label: "Vers le livret", emoji: "🐷" },
    { id: "retrait", label: "Depuis le livret", emoji: "🔓" },
    { id: "interets", label: "Intérêts", emoji: "✨" },
  ],
  // dette: someone paid or lent for me (no money on my account yet) · rembourse: I pay them back.
  // pret: I paid or lent for someone · recu: they pay me back.
  debt: [
    { id: "dette", label: "Je dois", emoji: "🫠" },
    { id: "rembourse", label: "Je rembourse", emoji: "🤝" },
    { id: "pret", label: "J'avance pour quelqu'un", emoji: "🫴" },
    { id: "recu", label: "On me rembourse", emoji: "📥" },
  ],
  transfer: [{ id: "virement", label: "Entre mes comptes", emoji: "🔁" }],
  passage: [
    { id: "recu", label: "Reçu d'avance", emoji: "📨" },
    { id: "paye", label: "Payé avec", emoji: "📤" },
  ],
  deposit: [
    { id: "versee", label: "Caution versée", emoji: "🔑" },
    { id: "rendue", label: "Caution rendue", emoji: "🔓" },
  ],
};

type Movement = Pick<Entry, "kind" | "amount" | "category" | "deposit">;

/**
 * Effect on the line's current account: money in is positive, money out negative, an IOU ("Je dois") or what is
 * kept of a caution 0. A transfer stays between my accounts: 0 (see accountFlow for
 * each side).
 */
export function signedAmount(entry: Movement): Cents {
  if (entry.kind === "income") return entry.amount;
  if (entry.kind === "transfer") return 0;
  if (entry.kind === "passage") return entry.category === "recu" ? entry.amount : -entry.amount;
  if (entry.kind === "savings") return entry.category === "retrait" ? entry.amount : entry.category === "depot" ? -entry.amount : 0;
  if (entry.kind === "debt") return entry.category === "dette" ? 0 : entry.category === "recu" ? entry.amount : -entry.amount;
  if (entry.kind === "deposit") return entry.category === "rendue" ? entry.amount : -entry.amount;
  return entry.deposit ? 0 : -entry.amount;
}

/** Effect on the cautions held by others: paid is positive; given back, or kept by them, negative. */
export function depositDelta(entry: Movement): Cents {
  if (entry.kind === "deposit") return entry.category === "versee" ? entry.amount : -entry.amount;
  return entry.deposit && (entry.kind === "expense" || entry.kind === "charge") ? -entry.amount : 0;
}

/** A caution with its lines (oldest first) and where its money is: paid = returned + kept + held (still to get back). */
export type DepositStatus = Deposit & { paid: Cents; returned: Cents; kept: Cents; held: Cents; lines: Entry[] };

/** Every caution, the ones with money still to get back first, then the most recent. */
export function depositStatuses(ledger: Pick<Ledger, "entries" | "deposits">): DepositStatus[] {
  return ledger.deposits
    .map((deposit) => {
      const lines = ledger.entries.filter((e) => e.deposit === deposit.id && depositDelta(e)).sort((a, b) => byDateDesc(b, a));
      const total = (test: (e: Entry) => boolean) => lines.reduce((n, e) => (test(e) ? n + e.amount : n), 0);
      return {
        ...deposit,
        lines,
        paid: total((e) => e.category === "versee" && e.kind === "deposit"),
        returned: total((e) => e.category === "rendue" && e.kind === "deposit"),
        kept: total((e) => e.kind !== "deposit"),
        held: lines.reduce((n, e) => n + depositDelta(e), 0),
      };
    })
    .sort((a, b) => Number(b.held !== 0) - Number(a.held !== 0) || (b.lines[0]?.date ?? b.createdAt).localeCompare(a.lines[0]?.date ?? a.createdAt));
}

/** What is still owed, per person: `iOwe` (I owe them) and `owesMe` (they owe me), never below 0. */
export type DebtBalance = { person: string; iOwe: Cents; owesMe: Cents };

export function debtBalances(entries: Entry[]): DebtBalance[] {
  const map = new Map<string, DebtBalance>();
  for (const e of entries) {
    if (e.kind !== "debt" || !e.person) continue;
    const key = e.person.toLowerCase();
    const b = map.get(key) ?? { person: e.person, iOwe: 0, owesMe: 0 };
    if (e.category === "dette") b.iOwe += e.amount;
    if (e.category === "rembourse") b.iOwe -= e.amount;
    if (e.category === "pret") b.owesMe += e.amount;
    if (e.category === "recu") b.owesMe -= e.amount;
    map.set(key, b);
  }
  return [...map.values()]
    .map((b) => ({ ...b, iOwe: Math.max(b.iOwe, 0), owesMe: Math.max(b.owesMe, 0) }))
    .sort((a, b) => b.iOwe + b.owesMe - (a.iOwe + a.owesMe));
}

/** Effect on the livret's balance, whoever the money belongs to: transfers and interest. */
export const savingsDelta = (entry: Movement): Cents => (entry.kind !== "savings" ? 0 : entry.category === "retrait" ? -entry.amount : entry.amount);

/** Interest earned by a livret. */
export const interestDelta = (entry: Movement): Cents => (entry.category === "interets" ? savingsDelta(entry) : 0);

/** My own money moved to the livrets, what the totals count: a deposit is positive, a withdrawal negative, anything else 0. */
export const transferDelta = (entry: Movement & Pick<Entry, "passing">): Cents => (entry.passing || entry.category === "interets" ? 0 : savingsDelta(entry));

/** Money that is not mine moved to the livrets (positive) or back from them (negative). */
export const passingDelta = (entry: Movement & Pick<Entry, "passing">): Cents => (entry.passing ? savingsDelta(entry) : 0);

/** Money that is not mine still held, on every account and livret together (negative: spent before it was received). */
export const heldForOthers = (entries: Entry[]): Cents => entries.reduce((n, e) => (e.kind === "passage" ? n + signedAmount(e) : n), 0);

/** Effect of a line on one current account: a transfer takes from `account` and gives to `to`. */
export function accountFlow(entry: Movement & Pick<Entry, "account" | "to">, accountId: string): Cents {
  if (entry.kind === "transfer") return (entry.to === accountId ? entry.amount : 0) - (accountOf(entry) === accountId ? entry.amount : 0);
  return accountOf(entry) === accountId ? signedAmount(entry) : 0;
}

/** Names of the accounts, livrets and cautions, to label and edit the lines; `held`: see heldForOthers. */
export type AccountNames = { accounts: CurrentAccount[]; livrets: SavingsAccount[]; deposits: Deposit[]; held: Cents };

export const accountNamesOf = (ledger: Pick<Ledger, "accounts" | "savingsAccounts" | "deposits" | "entries">): AccountNames => ({
  accounts: currentAccounts(ledger),
  livrets: ledger.savingsAccounts,
  deposits: ledger.deposits,
  held: heldForOthers(ledger.entries),
});

/**
 * "Vers le livret · Livret A", "Revolut → Compte courant", "Courses · Revolut": the category of a line, with its
 * livret or its caution, the two accounts of a transfer, or its account when it is not the main one.
 */
export const lineCategoryLabel = (entry: Pick<Entry, "kind" | "category" | "account" | "to" | "livret" | "passing" | "deposit">, categories: Categories, names: AccountNames) => {
  const name = (id: string | undefined) => names.accounts.find((a) => a.id === (id ?? MAIN_ACCOUNT.id))?.name ?? "?";
  if (entry.kind === "transfer") return `${name(entry.account)} → ${name(entry.to)}`;
  const label = getCategory(entry.kind, entry.category, categories).label;
  const parts = [label];
  const livret = entry.kind === "savings" && names.livrets.find((a) => a.id === entry.livret);
  if (livret) parts.push(livret.name);
  const deposit = entry.deposit && names.deposits.find((d) => d.id === entry.deposit);
  if (deposit) parts.push(entry.kind === "deposit" ? deposit.name : `retenu sur ${deposit.name}`);
  if (entry.passing) parts.push("de passage");
  if (accountOf(entry) !== MAIN_ACCOUNT.id) parts.push(name(entry.account));
  return parts.join(" · ");
};

type SavingsData = Pick<Ledger, "entries" | "savingsAccounts" | "valuations">;

/** The valuations of a livret, oldest first. */
export const valuationsOf = (ledger: Pick<Ledger, "valuations">, livret: string): Valuation[] =>
  ledger.valuations.filter((v) => v.livret === livret).sort((a, b) => a.date.localeCompare(b.date));

/**
 * Balance of a livret at the end of `date` ("" = the savings lines without a livret): its last valuation on or before
 * that day plus the lines since, or its start plus all its lines when it has none.
 */
export function livretBalanceAt(ledger: SavingsData, livret: string, date: string): Cents {
  const anchor = valuationsOf(ledger, livret).findLast((v) => v.date <= date);
  const from = anchor ? anchor.value : (ledger.savingsAccounts.find((a) => a.id === livret)?.start ?? 0);
  return ledger.entries.reduce(
    (n, e) => (e.kind === "savings" && (e.livret ?? "") === livret && e.date <= date && (!anchor || e.date > anchor.date) ? n + savingsDelta(e) : n),
    from,
  );
}

/** What each valuation changed: the value reported minus the balance known just before it. Oldest first. */
export function valuationSteps(ledger: SavingsData, livret: string): { valuation: Valuation; change: Cents }[] {
  return valuationsOf(ledger, livret).map((valuation) => {
    const before = { ...ledger, valuations: ledger.valuations.filter((v) => v.id !== valuation.id) };
    return { valuation, change: valuation.value - livretBalanceAt(before, livret, valuation.date) };
  });
}

/** After every line and valuation. */
const END_OF_TIME = "9999-12-31";

/** Balance of each livret at the end of `date` (default: after everything); lines without a livret are under "". */
export function savingsAccountBalances(ledger: SavingsData, date = END_OF_TIME): Map<string, Cents> {
  return new Map(["", ...ledger.savingsAccounts.map((a) => a.id)].map((id) => [id, livretBalanceAt(ledger, id, date)]));
}

/** Everything in the livrets at the end of `date`, what they held before their first lines included. */
export const savingsBalance = (ledger: SavingsData & Pick<Ledger, "settings">, date = END_OF_TIME): Cents =>
  [...savingsAccountBalances(ledger, date).values()].reduce((n, b) => n + b, ledger.settings.savingsStart);

/** What the month page can count: my own current accounts, and the livrets that follow their lines. */
export const countableAccounts = (ledger: Pick<Ledger, "accounts" | "savingsAccounts">): string[] => [
  ...currentAccounts(ledger).filter((a) => a.personal).map((a) => a.id),
  ...ledger.savingsAccounts.filter((a) => !a.tracked).map((a) => a.id),
];

/** What it does count: the accounts chosen that still exist, or all of them. */
export function countedAccounts(ledger: Pick<Ledger, "accounts" | "savingsAccounts" | "counted">): string[] {
  const all = countableAccounts(ledger);
  const chosen = all.filter((id) => ledger.counted?.includes(id));
  return chosen.length ? chosen : all;
}

/**
 * What an account's balance at the end of `date` misses because the bank books later than I pay: a card payment of the
 * 30th debited on the 2nd is negative here on the 30th. Money that is not mine is left out.
 */
export const notBookedYet = (entries: Entry[], accountId: string, date: string): Cents =>
  entries.reduce((n, e) => (e.kind === "passage" || e.passing ? n : n + (Number(e.date <= date) - Number(balanceDate(e) <= date)) * accountFlow(e, accountId)), 0);

/** The lines of the personal accounts only (a business account is left out of the stats). */
export function personalLedger<T extends Pick<Ledger, "entries" | "accounts">>(ledger: T): T {
  const business = new Set(ledger.accounts.filter((a) => !a.personal).map((a) => a.id));
  if (!business.size) return ledger;
  return { ...ledger, entries: ledger.entries.filter((e) => !business.has(accountOf(e))) };
}


/** Built-in categories plus the user's, inserted before "Autre" (always last). */
export function categoriesOf(ledger: Pick<Ledger, "customCategories">): Categories {
  const result = structuredClone(CATEGORIES);
  for (const custom of ledger.customCategories) {
    const list = result[custom.kind];
    list.splice(list.length - 1, 0, { id: custom.id, label: custom.label, emoji: custom.emoji });
  }
  return result;
}

export function getCategory(kind: Kind, id: string, categories: Categories = CATEGORIES): Category {
  const list = categories[kind];
  return list.find((c) => c.id === id) ?? list[list.length - 1];
}

// --- Amounts ---

const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

/** 123456 -> "1 234,56 €". Always with the cents: amounts are never rounded. */
export const formatMoney = (cents: Cents) => euros.format(cents / 100);

/** Same with an explicit sign: "+12,00 €" / "−12,00 €". */
export const formatSigned = (cents: Cents) => `${cents > 0 ? "+" : cents < 0 ? "−" : ""}${formatMoney(Math.abs(cents))}`;

/** Max amount of one entry or goal: 10 M€. */
export const MAX_AMOUNT: Cents = 1_000_000_000;

/** "12", "12,5", "1 234.56 €" -> cents. Undefined when not a positive amount. */
export function parseAmount(input: string): Cents | undefined {
  const cleaned = input.replace(/[\s €]/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return undefined;
  const cents = Math.round(Number(cleaned) * 100);
  return cents > 0 && cents <= MAX_AMOUNT ? cents : undefined;
}

/** Same as parseAmount, but 0 and empty are allowed (settings). */
export function parseOptionalAmount(input: string): Cents | undefined {
  return input.trim() === "" || /^0+([.,]0*)?$/.test(input.trim()) ? 0 : parseAmount(input);
}

/** Cents -> value for an <input> ("12,50"), empty for 0. */
export const amountInput = (cents: Cents) => (cents ? (cents / 100).toFixed(2).replace(".", ",").replace(/,00$/, "") : "");

// --- Dates ---

export const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;
export const DATE_PATTERN = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/** Local date as YYYY-MM-DD. */
export const toDateString = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

export const monthOf = (date: string) => date.slice(0, 7);

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const date = new Date(y, m - 1 + delta, 1);
  return toDateString(date).slice(0, 7);
}

export function daysInMonth(month: string): number {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m, 0).getDate();
}

export function isValidDate(date: string): boolean {
  return DATE_PATTERN.test(date) && Number(date.slice(8)) <= daysInMonth(monthOf(date));
}

const monthNames = new Intl.DateTimeFormat("fr-FR", { month: "long" });
const monthShort = new Intl.DateTimeFormat("fr-FR", { month: "short" });

/** "2026-10" -> "octobre". */
export const monthName = (month: string) => monthNames.format(new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, 1));
/** "2026-10" -> "oct.". */
export const monthShortName = (month: string) => monthShort.format(new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, 1));

const longDay = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
/** "2026-10-27" -> "mardi 27 octobre 2026". */
export const formatDay = (date: string) => longDay.format(new Date(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8))));

const dayMonthFormat = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });
/** "2026-10-27" -> "27 oct.". */
export const dayMonth = (date: string) => dayMonthFormat.format(new Date(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8))));

const weekdayShort = new Intl.DateTimeFormat("fr-FR", { weekday: "short" });

/** "2026-10-27" -> { day: "27", weekday: "mar." }. */
export function dayParts(date: string) {
  const local = new Date(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8)));
  return { day: date.slice(8).replace(/^0/, ""), weekday: weekdayShort.format(local) };
}

// --- Stats ---

export type CategoryTotal = { category: Category; total: Cents; count: number };

export type MonthStats = {
  month: string;
  entries: Entry[];
  income: Cents;
  spent: Cents;
  regret: Cents;
  charges: Cents;
  /** Net transfers of my own money to the livrets (deposits - withdrawals), interest not included. */
  saved: Cents;
  /** Interest earned by the livrets this month. */
  interest: Cents;
  /** Savings account balance at the end of the month. */
  savingsBalance: Cents;
  /** Effect of debts on the current account (repaid, advanced, received back). */
  debtFlow: Cents;
  /** What was kept of the month's income, wherever it went: income - charges - spent + debtFlow. */
  kept: Cents;
  /** Put in cautions, net of what came back or was kept: still mine, but not on an account. */
  deposited: Cents;
  /** The part of `kept` left on the current account: kept - saved - deposited (not the account balance). */
  left: Cents;
  /** Real current-account balance at the end of the month, null without any balance checkpoint. */
  accountBalance: Cents | null;
  /** Share of the income put on the livret, null without income. */
  savingsRate: number | null;
  budget: Cents;
  byCategory: CategoryTotal[];
  incomeByCategory: CategoryTotal[];
  chargesByCategory: CategoryTotal[];
  /** Cumulative spending at the end of each day (index 0 = day 1). */
  cumulative: Cents[];
  /** Biggest single expense. */
  biggest?: Entry;
};

function totals(entries: Entry[], kind: Kind, categories: Categories): CategoryTotal[] {
  const map = new Map<string, CategoryTotal>();
  for (const entry of entries) {
    if (entry.kind !== kind) continue;
    const category = getCategory(kind, entry.category, categories);
    const current = map.get(category.id) ?? { category, total: 0, count: 0 };
    map.set(category.id, { ...current, total: current.total + entry.amount, count: current.count + 1 });
  }
  return [...map.values()].sort((a, b) => b.total - a.total);
}

const sum = (entries: Entry[], kind: Kind) => entries.reduce((n, e) => (e.kind === kind ? n + e.amount : n), 0);

/** Newest first, then most recently added first. */
export const byDateDesc = (a: Entry, b: Entry) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt);

export function monthStats(ledger: Ledger, month: string): MonthStats {
  const categories = categoriesOf(ledger);
  const all = ledger.entries.filter((e) => monthOf(e.date) === month).sort(byDateDesc);
  // The totals are about my own money: the lines of a business account are listed, not counted.
  const entries = personalLedger({ ...ledger, entries: all }).entries;
  const income = sum(entries, "income");
  const spent = sum(entries, "expense");
  const charges = sum(entries, "charge");
  const saved = entries.reduce((n, e) => n + transferDelta(e), 0);
  const interest = entries.reduce((n, e) => n + interestDelta(e), 0);
  const debtFlow = entries.reduce((n, e) => (e.kind === "debt" ? n + signedAmount(e) : n), 0);
  const kept = income - charges - spent + debtFlow;
  const deposited = entries.reduce((n, e) => n + depositDelta(e), 0);
  const left = kept - saved - deposited;
  const lastDay = `${month}-${String(daysInMonth(month)).padStart(2, "0")}`;
  const accountBalance = accountBalanceAt(ledger, lastDay);

  const perDay = Array.from({ length: daysInMonth(month) }, () => 0);
  for (const e of entries) if (e.kind === "expense") perDay[Number(e.date.slice(8)) - 1] += e.amount;
  let running = 0;
  const cumulative = perDay.map((n) => (running += n));

  const expenses = entries.filter((e) => e.kind === "expense");
  return {
    month,
    entries: all,
    income,
    spent,
    regret: expenses.reduce((n, e) => (e.regret ? n + e.amount : n), 0),
    charges,
    saved,
    interest,
    savingsBalance: savingsBalance(ledger, lastDay),
    accountBalance,
    debtFlow,
    kept,
    deposited,
    left,
    savingsRate: income > 0 ? saved / income : null,
    budget: ledger.settings.monthlyBudget,
    byCategory: totals(entries, "expense", categories),
    incomeByCategory: totals(entries, "income", categories),
    chargesByCategory: totals(entries, "charge", categories),
    cumulative,
    biggest: expenses.reduce<Entry | undefined>((best, e) => (!best || e.amount > best.amount ? e : best), undefined),
  };
}

export type YearStats = {
  year: number;
  months: MonthStats[];
  income: Cents;
  spent: Cents;
  charges: Cents;
  saved: Cents;
  regret: Cents;
  kept: Cents;
  deposited: Cents;
  left: Cents;
  byCategory: CategoryTotal[];
  chargesByCategory: CategoryTotal[];
};

export function yearStats(ledger: Ledger, year: number): YearStats {
  const mine = personalLedger(ledger).entries.filter((e) => e.date.startsWith(`${year}-`));
  const months = Array.from({ length: 12 }, (_, i) => monthStats(ledger, `${year}-${String(i + 1).padStart(2, "0")}`));
  return {
    year,
    months,
    income: months.reduce((n, m) => n + m.income, 0),
    spent: months.reduce((n, m) => n + m.spent, 0),
    charges: months.reduce((n, m) => n + m.charges, 0),
    saved: months.reduce((n, m) => n + m.saved, 0),
    regret: months.reduce((n, m) => n + m.regret, 0),
    kept: months.reduce((n, m) => n + m.kept, 0),
    deposited: months.reduce((n, m) => n + m.deposited, 0),
    left: months.reduce((n, m) => n + m.left, 0),
    byCategory: totals(mine, "expense", categoriesOf(ledger)),
    chargesByCategory: totals(mine, "charge", categoriesOf(ledger)),
  };
}

/** Recurring templates not added yet to the month. */
export const pendingRecurring = (ledger: Ledger, month: string) =>
  ledger.recurring.filter((r) => !ledger.entries.some((e) => e.recurringId === r.id && monthOf(e.date) === month));

/** The day an entry hits the account balance: the bank's booking day when known, else the payment day. */
const balanceDate = (e: Entry) => e.bookedDate ?? e.date;

/** Sum of the effects on the main current account of the entries booked in (from, to]; nothing pending is booked. */
const flowBetween = (entries: Entry[], from: string, to: string) =>
  entries.reduce((n, e) => (!e.pending && balanceDate(e) > from && balanceDate(e) <= to ? n + accountFlow(e, MAIN_ACCOUNT.id) : n), 0);

/**
 * Main current-account balance at the end of `date`, from the closest checkpoint (the last one on or before `date`,
 * else the first one after): operations in between are added or taken back. What is pending is taken off already.
 * Null without any checkpoint.
 */
export function accountBalanceAt(ledger: Ledger, date: string): Cents | null {
  const sorted = [...ledger.checkpoints].sort((a, b) => a.date.localeCompare(b.date));
  const anchor = sorted.findLast((c) => c.date <= date) ?? sorted[0];
  if (!anchor) return null;
  const booked = anchor.date <= date ? anchor.balance + flowBetween(ledger.entries, anchor.date, date) : anchor.balance - flowBetween(ledger.entries, date, anchor.date);
  return ledger.entries.reduce((n, e) => (e.pending && e.date <= date ? n + accountFlow(e, MAIN_ACCOUNT.id) : n), booked);
}

/**
 * Each checkpoint compared with the previous one: the balance expected from the operations in between, and the gap
 * with the real balance (a missing or duplicated operation). The first checkpoint has nothing to compare with.
 */
export function checkpointChecks(ledger: Ledger): { checkpoint: Checkpoint; expected: Cents | null; gap: Cents | null }[] {
  const sorted = [...ledger.checkpoints].sort((a, b) => a.date.localeCompare(b.date));
  return sorted.map((checkpoint, i) => {
    const previous = sorted[i - 1];
    if (!previous) return { checkpoint, expected: null, gap: null };
    const expected = previous.balance + flowBetween(ledger.entries, previous.date, checkpoint.date);
    return { checkpoint, expected, gap: checkpoint.balance - expected };
  });
}

/** Level of one account at the end of each month asked; null when unknown (no balance checkpoint, future). */
export type AccountLevels = {
  id: string;
  name: string;
  emoji: string;
  /** caution: all the cautions together, a single level. */
  type: "courant" | "livret" | "caution";
  personal: boolean;
  /** Empty and without any line for 6 months: an account that was closed. */
  closed: boolean;
  /** Its value is reported by hand (a bot): always listed last. */
  tracked?: boolean;
  values: (Cents | null)[];
  /** The part of each value that is not mine ("passage"): real, but not a gain. */
  passing: Cents[];
};

/**
 * The level of every account at the end of each month of `months` ("YYYY-MM", in order): the main current account
 * (from the balance checkpoints), the other current accounts (sum of their lines), each livret, the savings
 * not attributed to a livret when there are some, and the cautions still held by others. Months after `today` are null.
 */
export function accountLevels(ledger: Ledger, months: string[], today: string): AccountLevels[] {
  // The current month stops at today; later months are unknown.
  const dates = months.map((m) => {
    const end = `${m}-${String(daysInMonth(m)).padStart(2, "0")}`;
    return m > monthOf(today) ? null : end > today ? today : end;
  });
  return levelsAt(ledger, dates, today);
}

/** The level of every account at the end of each of `dates` (YYYY-MM-DD, or null for unknown), as in accountLevels. */
export function levelsAt(ledger: Ledger, dates: (string | null)[], today: string): AccountLevels[] {
  const flowAt = (end: string, account: string) => ledger.entries.reduce((n, e) => (balanceDate(e) <= end ? n + accountFlow(e, account) : n), 0);
  // Closed: nothing on it now, and no line for 6 months (a livret emptied then closed, an old bank).
  const sixMonthsAgo = `${shiftMonth(monthOf(today), -6)}-01`;
  const closed = (id: string, livret: boolean, balance: Cents) =>
    balance === 0 &&
    !ledger.entries.some((e) => (livret ? e.livret === id : accountOf(e) === id || e.to === id) && e.date >= sixMonthsAgo) &&
    !ledger.valuations.some((v) => v.livret === id && v.date >= sixMonthsAgo);
  const at = (value: (date: string) => Cents) => dates.map((date) => (date === null ? null : value(date)));
  const passing = (id: string, livret: boolean) =>
    dates.map((date) =>
      ledger.entries.reduce((n, e) => {
        if (date === null || (e.kind !== "passage" && !e.passing)) return n;
        if (livret) return (e.livret ?? "") === id && e.date <= date ? n + passingDelta(e) : n;
        return balanceDate(e) <= date ? n + accountFlow(e, id) : n;
      }, 0),
    );
  const levels: AccountLevels[] = [
    { ...MAIN_ACCOUNT, passing: passing(MAIN_ACCOUNT.id, false), type: "courant", closed: false, values: dates.map((date) => (date === null ? null : accountBalanceAt(ledger, date))) },
    ...ledger.accounts.map((a) => ({
      ...a,
      passing: passing(a.id, false),
      type: "courant" as const,
      closed: closed(a.id, false, (a.start ?? 0) + flowAt(today, a.id)),
      values: at((date) => (a.start ?? 0) + flowAt(date, a.id)),
    })),
    ...ledger.savingsAccounts.map((a) => ({
      ...a,
      passing: passing(a.id, true),
      type: "livret" as const,
      personal: true,
      closed: closed(a.id, true, livretBalanceAt(ledger, a.id, today)),
      values: at((date) => livretBalanceAt(ledger, a.id, date)),
    })),
  ];
  const loose = at((date) => ledger.settings.savingsStart + livretBalanceAt(ledger, "", date));
  if (loose.some((v) => v)) levels.push({ id: "", name: "Épargne sans livret", emoji: "🪙", type: "livret", personal: true, closed: false, values: loose, passing: passing("", true) });
  if (ledger.deposits.length) {
    const held = (date: string) => ledger.entries.reduce((n, e) => (e.date <= date ? n + depositDelta(e) : n), 0);
    const recent = ledger.entries.some((e) => depositDelta(e) && e.date >= sixMonthsAgo);
    levels.push({ id: "cautions", name: "Cautions", emoji: "🔑", type: "caution", personal: true, closed: held(today) === 0 && !recent, values: at(held), passing: dates.map(() => 0) });
  }
  return levels.sort((a, b) => Number(!!a.tracked) - Number(!!b.tracked));
}

/** Where money is kept rather than spent: the livrets still open and the business accounts. */
export const isSavingsAccount = (level: Pick<AccountLevels, "type" | "personal" | "closed">) => !level.closed && (level.type === "livret" || !level.personal);

/** My own savings not assigned to a goal yet (negative when the goals ask for more than the livret holds). */
export const freeMoney = (ledger: Ledger): Cents =>
  savingsBalance(ledger) - ledger.entries.reduce((n, e) => n + passingDelta(e), 0) - ledger.goals.reduce((n, g) => n + g.saved, 0);
