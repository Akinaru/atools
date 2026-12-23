import { accountNamesOf, byDateDesc, categoriesOf, type Ledger } from "../money";
import { LinesBrowser } from "./LinesBrowser";
import { Screen } from "./Screen";

export function LinesView({ ledger }: { ledger: Ledger }) {
  const entries = [...ledger.entries].sort(byDateDesc);
  return (
    <Screen section="lignes" title="Lignes" subtitle="Toutes tes lignes : cherche, sélectionne, renomme ou reclasse d'un coup.">
      <LinesBrowser entries={entries} categories={categoriesOf(ledger)} names={accountNamesOf(ledger)} />
    </Screen>
  );
}
