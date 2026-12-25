import { ESI_SCOPE, hasGrantedScope } from "../../config/scopePacks";
import { logger } from "../../utils/logger";
import { saveCharacterWalletJournal } from "../../repositories/WalletJournalRepository";
import type { EsiRequestCache } from "./EsiRequestCache";

export async function fetchAndProcessWalletJournal(
  charId: string,
  cache: EsiRequestCache,
  grantedScopes?: ReadonlySet<string>
) {
  if (!hasGrantedScope(grantedScopes, ESI_SCOPE.READ_WALLET)) {
    return;
  }
  try {
    const journalResponse = await cache.getWalletJournal();
    if (journalResponse && journalResponse.data) {
      await saveCharacterWalletJournal(charId, journalResponse.data);
    }
  } catch (err) {
    logger.error(`ESI Worker: Error fetching/saving wallet journal for ${charId}`, err);
    throw err;
  }
}
