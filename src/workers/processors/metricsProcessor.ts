import { fetchSdeSystem } from "../../services/esi/sdeClient";
import { ESI_SCOPE, hasGrantedScope } from "../../config/scopePacks";
import { OAuthExpiredError } from "../../errors/AuthErrors";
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
import type { StatusLight } from "../../schemas/storage";
import { getAdjustedNow, type EsiResponse } from "../../services/esi/esiClient";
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

function resolveEndpointStatus<T>(
  canRead: boolean,
  result: EsiResponse<T> | null | undefined,
  compute: (data: T) => StatusLight
): StatusLight {
  if (!canRead) return 'Offline';
  if (result?.status === 'Red') return 'Red';
  if (result?.status === 'Offline') return 'Offline';
  if (result?.data !== null && result?.data !== undefined) {
    return compute(result.data);
  }
  return 'Offline';
}

function extractSettledOrLog<T>(
  settled: PromiseSettledResult<T>,
  charId: string,
  label: string
): T | undefined {
  if (settled.status === 'fulfilled') {
    return settled.value;
  }
  logger.error(`ESI Worker: Isolated hover failure (${label}) for ${charId}`, settled.reason);
  return undefined;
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

    const now = getAdjustedNow();
    const charSkillsData = charSkillsResult?.data ?? undefined;
    const totalSp = calculateTotalSp(
      charSkillsData?.total_sp,
      skillsResult?.data ?? undefined,
      now,
      charSkillsData?.skills
    );
    const unallocatedSp = charSkillsData !== undefined ? (charSkillsData.unallocated_sp || 0) : undefined;
    const currentClonesCount = clonesResult?.data?.jump_clones?.length || 0;
    const maxClones = charSkillsData !== undefined
      ? calculateMaxClones(charSkillsData.skills, currentClonesCount)
      : undefined;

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

    const walletStatus = resolveEndpointStatus(canReadWallet, walletResult, (balance) =>
      calculateWalletStatus(balance, DEFAULT_WALLET_MIN_THRESHOLD, DEFAULT_WALLET_YELLOW_THRESHOLD)
    );
    const locationStatus = resolveEndpointStatus(canReadLocation, locationResult, (loc) =>
      calculateLocationStatus(loc.station_id, loc.structure_id)
    );
    const mailStatus = resolveEndpointStatus(canReadMail, mailLabelsResult, (labels) =>
      calculateMailStatus(labels.total_unread_count)
    );
    const cloneStatus = resolveEndpointStatus(canReadClones, clonesResult, (cloneData) =>
      calculateCloneStatus(cloneData.last_clone_jump_date, now)
    );

    const hoverResults = await Promise.allSettled([
      locationId
        ? isMockMode
          ? Promise.resolve(MOCK_SYSTEM_NAMES[locationId] ?? `System ${locationId}`)
          : fetchSdeSystem(locationId)
        : Promise.resolve(undefined),
      idsToResolve.length > 0
        ? nameCache.resolveIdsToNames(idsToResolve)
        : Promise.resolve<Record<number, string>>({}),
      canReadClones && clones !== undefined
        ? buildClonesContext(clones, nameCache)
        : Promise.resolve(undefined),
      canReadMail && mailLabelsResult?.status !== 'Offline'
        ? buildMailContext(charId, esiService, accessToken, nameCache)
        : Promise.resolve(undefined),
      canReadSkills && charSkillsResult?.status !== 'Offline'
        ? buildSpContext(charId, totalSp, unallocatedSp ?? 0, esiService, accessToken, skillsResult?.data ?? undefined, now)
        : Promise.resolve(undefined),
    ]);

    for (const settled of hoverResults) {
      if (
        settled.status === 'rejected' &&
        settled.reason instanceof OAuthExpiredError &&
        settled.reason.characterId === charId
      ) {
        throw settled.reason;
      }
    }

    const [
      locationNameSettled,
      resolvedStationAndShipSettled,
      clonesContextSettled,
      mailContextSettled,
      spContextSettled,
    ] = hoverResults;

    const locationName = extractSettledOrLog(locationNameSettled, charId, 'system name');
    const resolvedStationAndShip = extractSettledOrLog(resolvedStationAndShipSettled, charId, 'station/ship names') ?? {};
    const clonesContext = extractSettledOrLog(clonesContextSettled, charId, 'clones context');
    const mailContext = extractSettledOrLog(mailContextSettled, charId, 'mail context');
    const spContext = extractSettledOrLog(spContextSettled, charId, 'SP context');

    const stationName = stationId ? resolvedStationAndShip[stationId] : undefined;
    const shipTypeName = ship?.ship_type_id ? resolvedStationAndShip[ship.ship_type_id] : undefined;

    const resolvedName = charName || mockChar?.characterName;
    const payload: Record<string, unknown> = {
      characterId: charId,
      ...(resolvedName !== undefined ? { name: resolvedName } : {}),
      walletStatus,
      locationStatus,
      mailStatus,
      cloneStatus,
    };

    if (walletResult?.status === 'Red') {
      payload['isk'] = undefined;
    } else if (isk !== undefined) {
      payload['isk'] = isk;
    }
    if (totalSp !== undefined) payload['totalSp'] = totalSp;
    if (unallocatedSp !== undefined) payload['unallocatedSp'] = unallocatedSp;
    if (maxClones !== undefined) payload['maxClones'] = maxClones;
    if (locationId !== undefined) payload['locationId'] = locationId;
    if (locationName !== undefined) payload['locationName'] = locationName;
    if (stationId !== undefined) payload['stationId'] = stationId;
    if (stationName !== undefined) payload['stationName'] = stationName;
    if (structureId !== undefined) payload['structureId'] = structureId;
    if (location !== undefined) payload['location'] = location;
    if (ship !== undefined) payload['ship'] = ship;
    if (shipTypeName !== undefined) payload['shipTypeName'] = shipTypeName;
    if (clones !== undefined) payload['clones'] = clones;
    if (fatigue !== undefined) payload['fatigue'] = fatigue;
    if (transactions !== undefined) payload['transactions'] = transactions;
    if (mail !== undefined) payload['mail'] = mail;
    if (contracts !== undefined) payload['contracts'] = contracts;
    if (marketOrders !== undefined) payload['marketOrders'] = marketOrders;
    if (clonesContext !== undefined) payload['clonesContext'] = clonesContext;
    else if (!canReadClones) payload['clonesContext'] = undefined;
    if (mailContext !== undefined) payload['mailContext'] = mailContext;
    else if (!canReadMail) payload['mailContext'] = undefined;
    if (spContext !== undefined) payload['spContext'] = spContext;
    else if (!canReadSkills) payload['spContext'] = undefined;

    postMessage({
      type: "ESI_METRICS_UPDATE",
      payload,
    });
  } catch (err) {
    logger.error(`ESI Worker: Error processing metrics for ${charId}`, err);
    throw err;
  }
}
