// Read-only MCP server (Streamable HTTP, stateless) so an assistant can read and discuss the ledger.
// Mounted at /api/mcp/<ATOOLS_MCP_TOKEN> (see src/app/api/mcp). No tool here writes anything.
// Amounts handed to the assistant are in euros, and amounts it sends (minAmount, maxAmount) too.

import {
  accountFlow,
  accountOf,
  categoriesOf,
  debtBalances,
  depositStatuses,
  getCategory,
  interestDelta,
  KIND_LABELS,
  MAIN_ACCOUNT,
  savingsAccountBalances,
  transferDelta,
  valuationsOf,
  type Entry,
  type Kind,
  type Ledger,
} from "./money";
import { readLedger } from "./server/store";

const KINDS = Object.keys(KIND_LABELS) as Kind[];
const eur = (cents: number) => Math.round(cents) / 100;

type Filters = {
  from?: string;
  to?: string;
  kinds?: string[];
  category?: string;
  account?: string;
  livret?: string;
  text?: string;
  person?: string;
  minAmount?: number;
  maxAmount?: number;
  regret?: boolean;
  includeBusiness?: boolean;
};

const FILTER_SCHEMA = {
  from: { type: "string", description: "Date de début incluse, AAAA-MM-JJ" },
  to: { type: "string", description: "Date de fin incluse, AAAA-MM-JJ" },
  kinds: {
    type: "array",
    items: { type: "string", enum: KINDS },
    description: "Types de lignes : income (revenu), expense (dépense plaisir), charge (charge nécessaire), savings (mouvement de livret), debt, transfer (virement interne), passage (argent d'autrui qui ne fait que passer : hors de tous les totaux), deposit (caution versée ou rendue : ni dépense ni revenu)",
  },
  category: { type: "string", description: "Id de catégorie (voir monnaie_overview > categories)" },
  account: { type: "string", description: "Id d'un compte courant (voir monnaie_overview)" },
  livret: { type: "string", description: "Id d'un livret (voir monnaie_overview)" },
  text: { type: "string", description: "Texte contenu dans le libellé ou la note (sans tenir compte de la casse)" },
  person: { type: "string", description: "Personne d'une dette" },
  minAmount: { type: "number", description: "Montant minimum en euros (valeur absolue de la ligne)" },
  maxAmount: { type: "number", description: "Montant maximum en euros" },
  regret: { type: "boolean", description: "true : seulement les dépenses marquées « ça valait pas le coup »" },
  includeBusiness: { type: "boolean", description: "Inclure les comptes pro (exclus par défaut, comme dans l'app)" },
} as const;

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}
function num(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function filtersOf(args: Record<string, unknown>): Filters {
  const kinds = Array.isArray(args.kinds) ? args.kinds.filter((k): k is string => typeof k === "string") : undefined;
  if (kinds?.some((k) => !KINDS.includes(k as Kind))) throw new Error(`kinds : ${KINDS.join(", ")}.`);
  const date = (value: unknown, name: string) => {
    const v = text(value);
    if (v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Error(`${name} : format AAAA-MM-JJ.`);
    return v;
  };
  return {
    from: date(args.from, "from"),
    to: date(args.to, "to"),
    kinds: kinds?.length ? kinds : undefined,
    category: text(args.category),
    account: text(args.account),
    livret: text(args.livret),
    text: text(args.text)?.toLowerCase(),
    person: text(args.person)?.toLowerCase(),
    minAmount: num(args.minAmount),
    maxAmount: num(args.maxAmount),
    regret: args.regret === true ? true : undefined,
    includeBusiness: args.includeBusiness === true,
  };
}

function select(ledger: Ledger, f: Filters): Entry[] {
  const business = new Set(ledger.accounts.filter((a) => !a.personal).map((a) => a.id));
  return ledger.entries.filter((e) => {
    if (!f.includeBusiness && !f.account && (business.has(accountOf(e)) || (e.to && business.has(e.to)))) return false;
    if (f.from && e.date < f.from) return false;
    if (f.to && e.date > f.to) return false;
    if (f.kinds && !f.kinds.includes(e.kind)) return false;
    if (f.category && e.category !== f.category) return false;
    if (f.account && accountOf(e) !== f.account && e.to !== f.account) return false;
    if (f.livret && e.livret !== f.livret) return false;
    if (f.person && e.person?.toLowerCase() !== f.person) return false;
    if (f.minAmount !== undefined && e.amount < Math.round(f.minAmount * 100)) return false;
    if (f.maxAmount !== undefined && e.amount > Math.round(f.maxAmount * 100)) return false;
    if (f.regret && !e.regret) return false;
    if (f.text && !`${e.label} ${e.note}`.toLowerCase().includes(f.text)) return false;
    return true;
  });
}

const namesOf = (ledger: Ledger) =>
  new Map<string, string>([[MAIN_ACCOUNT.id, MAIN_ACCOUNT.name], ...ledger.accounts.map((a) => [a.id, a.name] as const), ...ledger.savingsAccounts.map((a) => [a.id, a.name] as const)]);

function lineOf(e: Entry, ledger: Ledger) {
  const names = namesOf(ledger);
  return {
    date: e.date,
    type: KIND_LABELS[e.kind],
    kind: e.kind,
    category: e.category,
    categoryLabel: getCategory(e.kind, e.category, categoriesOf(ledger)).label,
    label: e.label,
    amount: eur(e.amount),
    ...(e.note ? { note: e.note } : {}),
    ...(e.regret ? { regret: true } : {}),
    ...(e.pending ? { pending: true } : {}),
    ...(e.passing ? { notMine: true } : {}),
    ...(e.person ? { person: e.person } : {}),
    account: names.get(accountOf(e)) ?? accountOf(e),
    ...(e.to ? { to: names.get(e.to) ?? e.to } : {}),
    ...(e.deposit ? { deposit: ledger.deposits.find((d) => d.id === e.deposit)?.name ?? e.deposit } : {}),
    ...(e.livret ? { livret: names.get(e.livret) ?? e.livret } : {}),
  };
}

type Tool = { name: string; description: string; inputSchema: object; run: (args: Record<string, unknown>) => Promise<unknown> };

const TOOLS: Tool[] = [
  {
    name: "monnaie_overview",
    description:
      "À appeler en premier. Vue d'ensemble des finances : comptes courants et livrets avec leur solde (calculé depuis les lignes, peut différer de la banque de quelques jours), objectifs d'épargne, dettes, cautions, budgets, abonnements récurrents, catégories disponibles (avec leurs ids pour les filtres), période couverte. Montants en euros.",
    inputSchema: { type: "object", properties: {} },
    run: async () => {
      const ledger = await readLedger();
      const names = namesOf(ledger);
      const dates = ledger.entries.map((e) => e.date).sort();
      const categories = categoriesOf(ledger);
      const livretBalance = savingsAccountBalances(ledger);
      return {
        today: new Date().toISOString().slice(0, 10),
        lines: ledger.entries.length,
        firstDate: dates[0] ?? null,
        lastDate: dates.at(-1) ?? null,
        currentAccounts: [MAIN_ACCOUNT, ...ledger.accounts].map((a) => ({
          id: a.id,
          name: a.name,
          personal: a.personal,
          balance: eur((a.start ?? 0) + ledger.entries.reduce((n, e) => n + accountFlow(e, a.id), 0)),
        })),
        livrets: ledger.savingsAccounts.map((a) => ({
          id: a.id, name: a.name, balance: eur(livretBalance.get(a.id) ?? 0),
          // Reported by hand (a trading bot): its variations are not income, and may include deposits.
          ...(a.tracked && { trackedByHand: true, valuations: valuationsOf(ledger, a.id).map((v) => ({ date: v.date, value: eur(v.value) })) }),
        })),
        goals: ledger.goals.map((g) => ({ name: g.name, target: eur(g.target), saved: eur(g.saved) })),
        debts: debtBalances(ledger.entries).filter((d) => d.iOwe || d.owesMe).map((d) => ({ person: d.person, iOwe: eur(d.iOwe), owesMe: eur(d.owesMe) })),
        // Still my money, held by someone else; what they kept is also a charge.
        deposits: depositStatuses(ledger).map((d) => ({ name: d.name, paid: eur(d.paid), returned: eur(d.returned), kept: eur(d.kept), stillHeld: eur(d.held), paidOn: d.lines[0]?.date ?? null })),
        monthlyBudgetForPlaisir: eur(ledger.settings.monthlyBudget),
        categoryBudgets: Object.fromEntries(Object.entries(ledger.categoryBudgets).map(([id, cents]) => [id, eur(cents)])),
        recurring: ledger.recurring.map((r) => ({ kind: r.kind, label: r.label, amount: eur(r.amount), dayOfMonth: r.day })),
        categories: Object.fromEntries((["income", "expense", "charge"] as const).map((k) => [k, categories[k].map((c) => ({ id: c.id, label: c.label }))])),
        accountNames: Object.fromEntries(names),
      };
    },
  },
  {
    name: "monnaie_entries",
    description:
      "Liste des lignes correspondant aux critères (tous cumulables), triées par date ou montant. Réponse : total de lignes correspondantes, somme, et la page demandée. Pour des totaux par mois ou catégorie, préférer monnaie_stats. Montants en euros.",
    inputSchema: {
      type: "object",
      properties: {
        ...FILTER_SCHEMA,
        sortBy: { type: "string", enum: ["date", "amount"], description: "Défaut date" },
        order: { type: "string", enum: ["desc", "asc"], description: "Défaut desc (plus récent ou plus gros d'abord)" },
        limit: { type: "integer", minimum: 1, maximum: 200, description: "Défaut 50" },
        offset: { type: "integer", minimum: 0, description: "Pour la page suivante" },
      },
    },
    run: async (args) => {
      const ledger = await readLedger();
      const rows = select(ledger, filtersOf(args));
      const dir = args.order === "asc" ? 1 : -1;
      rows.sort((a, b) => dir * (args.sortBy === "amount" ? a.amount - b.amount : a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)));
      const limit = Math.min(Math.max(Math.trunc(num(args.limit) ?? 50), 1), 200);
      const offset = Math.max(Math.trunc(num(args.offset) ?? 0), 0);
      return {
        matching: rows.length,
        sumOfAmounts: eur(rows.reduce((n, e) => n + e.amount, 0)),
        offset,
        entries: rows.slice(offset, offset + limit).map((e) => lineOf(e, ledger)),
      };
    },
  },
  {
    name: "monnaie_stats",
    description:
      "Totaux des lignes correspondant aux critères, par mois, par catégorie et par commerçant/libellé (top 25). Sans `kinds` : dépenses plaisir + charges. Pour savoir où part l'argent, comparer des mois, trouver les plus gros postes. Montants en euros.",
    inputSchema: { type: "object", properties: FILTER_SCHEMA },
    run: async (args) => {
      const ledger = await readLedger();
      const f = filtersOf(args);
      const rows = select(ledger, { ...f, kinds: f.kinds ?? ["expense", "charge"] });
      const categories = categoriesOf(ledger);
      const byMonth = new Map<string, { total: number; count: number }>();
      const byCategory = new Map<string, { kind: Kind; category: string; label: string; total: number; count: number; byMonth: Map<string, number> }>();
      const byLabel = new Map<string, { label: string; total: number; count: number }>();
      for (const e of rows) {
        const month = e.date.slice(0, 7);
        const m = byMonth.get(month) ?? { total: 0, count: 0 };
        m.total += e.amount;
        m.count++;
        byMonth.set(month, m);
        const key = `${e.kind}:${e.category}`;
        const c = byCategory.get(key) ?? { kind: e.kind, category: e.category, label: getCategory(e.kind, e.category, categories).label, total: 0, count: 0, byMonth: new Map() };
        c.total += e.amount;
        c.count++;
        c.byMonth.set(month, (c.byMonth.get(month) ?? 0) + e.amount);
        byCategory.set(key, c);
        const l = byLabel.get(e.label) ?? { label: e.label, total: 0, count: 0 };
        l.total += e.amount;
        l.count++;
        byLabel.set(e.label, l);
      }
      const total = rows.reduce((n, e) => n + e.amount, 0);
      return {
        count: rows.length,
        total: eur(total),
        averagePerMonth: byMonth.size ? eur(total / byMonth.size) : 0,
        byMonth: Object.fromEntries([...byMonth].sort(([a], [b]) => a.localeCompare(b)).map(([month, m]) => [month, { total: eur(m.total), count: m.count }])),
        byCategory: [...byCategory.values()].sort((a, b) => b.total - a.total).map((c) => ({
          kind: c.kind,
          category: c.category,
          label: c.label,
          total: eur(c.total),
          count: c.count,
          byMonth: Object.fromEntries([...c.byMonth].sort(([a], [b]) => a.localeCompare(b)).map(([month, cents]) => [month, eur(cents)])),
        })),
        topLabels: [...byLabel.values()].sort((a, b) => b.total - a.total).slice(0, 25).map((l) => ({ label: l.label, total: eur(l.total), count: l.count })),
      };
    },
  },
  {
    name: "monnaie_cashflow",
    description:
      "Mois par mois : revenus, dépenses plaisir, charges, net versé sur les livrets, intérêts, ce qui reste, taux d'épargne. Comptes personnels seulement (sauf includeBusiness). Filtres from, to, account. Montants en euros.",
    inputSchema: { type: "object", properties: { from: FILTER_SCHEMA.from, to: FILTER_SCHEMA.to, account: FILTER_SCHEMA.account, includeBusiness: FILTER_SCHEMA.includeBusiness } },
    run: async (args) => {
      const ledger = await readLedger();
      const months = new Map<string, { income: number; expense: number; charge: number; savedNet: number; interest: number }>();
      for (const e of select(ledger, filtersOf(args))) {
        const m = months.get(e.date.slice(0, 7)) ?? { income: 0, expense: 0, charge: 0, savedNet: 0, interest: 0 };
        if (e.kind === "income") m.income += e.amount;
        else if (e.kind === "expense") m.expense += e.amount;
        else if (e.kind === "charge") m.charge += e.amount;
        else if (e.kind === "savings") {
          m.interest += interestDelta(e);
          m.savedNet += transferDelta(e);
        }
        months.set(e.date.slice(0, 7), m);
      }
      return Object.fromEntries(
        [...months].sort(([a], [b]) => a.localeCompare(b)).map(([month, m]) => [
          month,
          {
            income: eur(m.income),
            expense: eur(m.expense),
            charges: eur(m.charge),
            savedNetToLivrets: eur(m.savedNet),
            interest: eur(m.interest),
            left: eur(m.income - m.expense - m.charge),
            savingsRate: m.income > 0 ? Math.round(((m.income - m.expense - m.charge) / m.income) * 1000) / 10 : null,
          },
        ]),
      );
    },
  },
];

// --- JSON-RPC 2.0 ---

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };
const ok = (id: Rpc["id"], result: unknown) => ({ jsonrpc: "2.0", id: id ?? null, result });
const fail = (id: Rpc["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

/** Answers one JSON-RPC message; null for a notification (nothing to send back). */
export async function handleMcp(message: Rpc): Promise<object | null> {
  const { id, method, params = {} } = message;
  if (id === undefined) return null;
  switch (method) {
    case "initialize":
      return ok(id, {
        protocolVersion: typeof params.protocolVersion === "string" ? params.protocolVersion : "2025-06-18",
        capabilities: { tools: {} },
        serverInfo: { name: "monnaie", version: "1.0.0" },
        instructions: "Lecture seule des finances de l'utilisateur (app Monnaie). Commence par monnaie_overview. Tous les montants sont en euros.",
      });
    case "ping":
      return ok(id, {});
    case "tools/list":
      return ok(id, { tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema, annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false } })) });
    case "tools/call": {
      const tool = TOOLS.find((t) => t.name === params.name);
      if (!tool) return fail(id, -32602, `Outil inconnu : ${String(params.name)}`);
      try {
        const args = typeof params.arguments === "object" && params.arguments !== null ? (params.arguments as Record<string, unknown>) : {};
        return ok(id, { content: [{ type: "text", text: JSON.stringify(await tool.run(args)) }] });
      } catch (error) {
        return ok(id, { isError: true, content: [{ type: "text", text: error instanceof Error ? error.message : "Erreur." }] });
      }
    }
    default:
      return fail(id, -32601, `Méthode inconnue : ${String(method)}`);
  }
}
