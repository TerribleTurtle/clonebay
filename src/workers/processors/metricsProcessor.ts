import { fetchSdeSystem } from "../../services/esi/sdeClient";
import { ESI_SCOPE, hasGrantedScope } from "../../config/scopePacks";
import { logger } from "../../utils/logger";
import { mockFleet } from "../../utils/mockFleet";
import type {
  EsiSkillQueue,
  EsiCharacterSkillsResponse,
  EsiWallet,
  EsiLocation,
  EsiShip,
  EsiClones,
  EsiFatigue,
  EsiTransaction,
  EsiMailLabels,
  EsiContract,
  EsiMarketOrder,
} from "../../schemas/esi";
import type { EsiResponse } from "../../services/esi/esiClient";
import {
  calculateWalletStatus,
  calculateMailStatus,
  calculateCloneStatus,
  calculateLocationStatus,
  DEFAULT_WALLET_MIN_THRESHOLD,
  DEFAULT_WALLET_YELLOW_THRESHOLD,
} from "../../utils/thresholds";
import { NameCacheService } from "../../services/NameCacheService";
import type { IEsiService } from "../../services/esi/IEsiService";

import { calculateTotalSp } from "../../utils/spMath";
import { calculateMaxClones } from "../../utils/cloneMath";
import { buildClonesContext } from "../../utils/metrics/buildClonesContext";
import { buildMailContext } from "../../utils/metrics/buildMailContext";
import { buildSpContext } from "../../utils/metrics/buildSpContext";

const JITA_SOLAR_SYSTEM_ID = 30000142;
const AMARR_SOLAR_SYSTEM_ID = 30002187;
const THERA_SOLAR_SYSTEM_ID = 31000005;
const PERIMETER_SOLAR_SYSTEM_ID = 30000144;
const DODIXIE_SOLAR_SYSTEM_ID = 30002659;
const HEK_SOLAR_SYSTEM_ID = 30002053;
const MOCK_SYSTEM_NAMES: Readonly<Record<number, string>> = {
  [JITA_SOLAR_SYSTEM_ID]: "Jita",
  [AMARR_SOLAR_SYSTEM_ID]: "Amarr",
  [THERA_SOLAR_SYSTEM_ID]: "Thera",
  [PERIMETER_SOLAR_SYSTEM_ID]: "Perimeter",
  [DODIXIE_SOLAR_SYSTEM_ID]: "Dodixie",
  [HEK_SOLAR_SYSTEM_ID]: "Hek",
};

export interface EsiMetricsContext {
  charId: string;
  charName: string | undefined;
  charSkillsResult: EsiResponse<EsiCharacterSkillsResponse> | null | undefined;
  walletResult: EsiResponse<EsiWallet> | null | undefined;
  locationResult: EsiResponse<EsiLocation> | null | undefined;
  shipResult: EsiResponse<EsiShip> | null | undefined;
  skillsResult: EsiResponse<EsiSkillQueue[]> | null | undefined;
  clonesResult: EsiResponse<EsiClones> | null | undefined;
  fatigueResult: EsiResponse<EsiFatigue> | null | undefined;
  transactionsResult: EsiResponse<EsiTransaction[]> | null | undefined;
  mailLabelsResult: EsiResponse<EsiMailLabels> | null | undefined;
  contractsResult: EsiResponse<EsiContract[]> | null | undefined;
  marketOrdersResult: EsiResponse<EsiMarketOrder[]> | null | undefined;
  isMockMode: boolean;
  postMessage: (msg: unknown) => void;
  esiService: IEsiService;
  accessToken: string;
  nameCache?: NameCacheService;
  grantedScopes?: ReadonlySet<string>;
}

export async function processMetrics(context: EsiMetricsContext) {
  const {
    charId,
    charName,
    charSkillsResult,
    walletResult,
    locationResult,
    shipResult,
    skillsResult,
    clonesResult,
    fatigueResult,
    transactionsResult,
    mailLabelsResult,
    contractsResult,
    marketOrdersResult,
    isMockMode,
    postMessage,
    esiService,
    accessToken,
    grantedScopes,
  } = context;
  try {
    const mockChar = isMockMode
      ? mockFleet.find((c) => c.characterId === charId)
      : null;

    const now = Date.now();
    const totalSp = calculateTotalSp(
      charSkillsResult?.data?.total_sp,
      skillsResult?.data ?? undefined,
      now,
      charSkillsResult?.data?.skills
    );
    const unallocatedSp = charSkillsResult?.data?.unallocated_sp || 0;
    const currentClonesCount = clonesResult?.data?.jump_clones?.length || 0;
    const maxClones = calculateMaxClones(charSkillsResult?.data?.skills, currentClonesCount);

    const isk = walletResult?.data ?? undefined;
    const locationId = locationResult?.data?.solar_system_id;
    const stationId = locationResult?.data?.station_id;
    const structureId = locationResult?.data?.structure_id;
    const location = locationResult?.data ?? undefined;
    const ship = shipResult?.data ?? undefined;

    const nameCache = context.nameCache ?? new NameCacheService(esiService.universe, !isMockMode);
    const idsToResolve: number[] = [];
    if (stationId) idsToResolve.push(stationId);
    if (ship?.ship_type_id) idsToResolve.push(ship.ship_type_id);

    const clones = clonesResult?.data ?? undefined;
    const fatigue = fatigueResult?.data ?? undefined;
    const transactions = transactionsResult?.data
      ? { count: transactionsResult.data.length }
      : undefined;
    const mail = mailLabelsResult?.data ?? undefined;
    const contracts = contractsResult?.data
      ? { count: contractsResult.data.length }
      : undefined;
    const marketOrders = marketOrdersResult?.data
      ? { count: marketOrdersResult.data.length }
      : undefined;

    const canReadWallet = hasGrantedScope(grantedScopes, ESI_SCOPE.READ_WALLET);
    const canReadLocation = hasGrantedScope(grantedScopes, ESI_SCOPE.READ_LOCATION);
    const canReadMail = hasGrantedScope(grantedScopes, ESI_SCOPE.READ_MAIL);
    const canReadClones = hasGrantedScope(grantedScopes, ESI_SCOPE.READ_CLONES);
    const canReadSkills = hasGrantedScope(grantedScopes, ESI_SCOPE.READ_SKILLS);

    const walletStatus = canReadWallet
      ? calculateWalletStatus(isk, DEFAULT_WALLET_MIN_THRESHOLD, DEFAULT_WALLET_YELLOW_THRESHOLD)
      : 'Offline';
    const locationStatus = canReadLocation ? calculateLocationStatus(stationId, structureId) : 'Offline';
    const mailStatus = canReadMail ? calculateMailStatus(mail?.total_unread_count) : 'Offline';
    const cloneStatus = canReadClones ? calculateCloneStatus(clones?.last_clone_jump_date, now) : 'Offline';

    const [locationName, resolvedStationAndShip, clonesContext, mailContext, spContext] =
      await Promise.all([
        locationId
          ? isMockMode
            ? Promise.resolve(MOCK_SYSTEM_NAMES[locationId] ?? `System ${locationId}`)
            : fetchSdeSystem(locationId).catch((err) => {
                logger.error(`Failed to fetch SDE system name for ${locationId}`, err);
                throw err;
              })
          : Promise.resolve(undefined),
        idsToResolve.length > 0
          ? nameCache.resolveIdsToNames(idsToResolve).catch((err) => {
              logger.error(`Failed to resolve station/ship ids ${idsToResolve.join(', ')}`, err);
              throw err;
            })
          : Promise.resolve<Record<number, string>>({}),
        canReadClones ? buildClonesContext(clones || { jump_clones: [] }, nameCache) : Promise.resolve(undefined),
        canReadMail ? buildMailContext(charId, esiService, accessToken, nameCache) : Promise.resolve(undefined),
        canReadSkills
          ? buildSpContext(charId, totalSp, unallocatedSp, esiService, accessToken, skillsResult?.data ?? undefined, now)
          : Promise.resolve(undefined),
      ]);

    const stationName = stationId ? resolvedStationAndShip[stationId] : undefined;
    const shipTypeName = ship?.ship_type_id ? resolvedStationAndShip[ship.ship_type_id] : undefined;

    postMessage({
      type: "ESI_METRICS_UPDATE",
      payload: {
        characterId: charId,
        name: charName || mockChar?.characterName,
        isk,
        totalSp,
        unallocatedSp,
        maxClones,
        locationId,
        locationName,
        stationId,
        stationName,
        structureId,
        location,
        ship,
        shipTypeName,
        clones,
        fatigue,
        transactions,
        mail,
        contracts,
        marketOrders,
        walletStatus,
        locationStatus,
        mailStatus,
        cloneStatus,
        clonesContext,
        mailContext,
        spContext,
      },
    });
  } catch (err) {
    logger.error(`ESI Worker: Error processing metrics for ${charId}`, err);
    postMessage({
      type: "ESI_METRICS_UPDATE",
      payload: {
        characterId: charId,
        isk: undefined,
        walletStatus: "Red",
        locationStatus: "Red",
        mailStatus: "Red",
        cloneStatus: "Red",
      },
    });
    throw err;
  }
}
