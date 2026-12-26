import { ESI_SCOPE, hasGrantedScope } from '../../config/scopePacks';
import { logger } from '../../utils/logger';
import type { IEsiService } from '../../services/esi/IEsiService';
import { calculateStructureStatus } from '../../utils/thresholds/structures';
import { OAuthExpiredError } from '../../errors/AuthErrors';

import { getAdjustedNow, type EsiResponse } from '../../services/esi/esiClient';
import type { EsiCorporationStructure } from '../../schemas/esi/corporation';

type StructureCachePromise = Promise<EsiResponse<EsiCorporationStructure[]> | null>;

const cachedPromiseOwners = new WeakMap<StructureCachePromise, string>();

async function startTrackedStructureFetch(
  corpId: number,
  charId: string,
  accessToken: string,
  esiService: IEsiService,
  structuresCache: Map<number, StructureCachePromise>
): Promise<EsiResponse<EsiCorporationStructure[]> | null> {
  const rawPromise = esiService.universe.getCorporationStructures(corpId, charId, accessToken);
  let trackedPromise: StructureCachePromise | null = null;
  const runFetch = async (): Promise<EsiResponse<EsiCorporationStructure[]> | null> => {
    try {
      return await rawPromise;
    } catch (err) {
      if (trackedPromise !== null && structuresCache.get(corpId) === trackedPromise) {
        structuresCache.delete(corpId);
      }
      throw err;
    }
  };
  trackedPromise = runFetch();
  cachedPromiseOwners.set(trackedPromise, charId);
  structuresCache.set(corpId, trackedPromise);
  return await trackedPromise;
}

async function fetchStructuresWithCache(
  corpId: number,
  charId: string,
  accessToken: string,
  esiService: IEsiService,
  structuresCache: Map<number, StructureCachePromise>
): Promise<EsiResponse<EsiCorporationStructure[]> | null> {
  const seenForeignPromises = new Set<StructureCachePromise>();

  for (;;) {
    const existing = structuresCache.get(corpId);
    if (!existing) {
      return await startTrackedStructureFetch(corpId, charId, accessToken, esiService, structuresCache);
    }

    if (cachedPromiseOwners.get(existing) === charId || seenForeignPromises.has(existing)) {
      return await existing;
    }
    seenForeignPromises.add(existing);

    try {
      return await existing;
    } catch (err) {
      if (structuresCache.get(corpId) === existing) {
        structuresCache.delete(corpId);
      }
      if (err instanceof OAuthExpiredError && err.characterId === charId) {
        throw err;
      }
    }
  }
}

export async function processStructures(
  charId: string,
  esiService: IEsiService,
  accessToken: string,
  structuresCache: Map<number, Promise<EsiResponse<EsiCorporationStructure[]> | null>>,
  postMessage: (msg: unknown) => void,
  grantedScopes?: ReadonlySet<string>
) {
  if (
    !hasGrantedScope(grantedScopes, ESI_SCOPE.READ_CORP_ROLES) ||
    !hasGrantedScope(grantedScopes, ESI_SCOPE.READ_CORP_STRUCTURES)
  ) {
    postMessage({ type: 'ESI_DATA_UPDATE', payload: { characterId: charId, dataType: 'structures', status: 'Offline', data: [] } });
    return;
  }
  try {
    const rolesRes = await esiService.character.getCharacterRoles(charId, accessToken);
    if (!rolesRes || !rolesRes.data) {
      postMessage({ type: 'ESI_DATA_UPDATE', payload: { characterId: charId, dataType: 'structures', status: 'Offline', data: [] } });
      return;
    }

    const roles = rolesRes.data;
    const hasRoles = 
      (roles.roles_at_hq && (roles.roles_at_hq.includes('Station_Manager') || roles.roles_at_hq.includes('Director'))) ||
      (roles.roles_at_base && (roles.roles_at_base.includes('Station_Manager') || roles.roles_at_base.includes('Director'))) ||
      (roles.roles_at_other && (roles.roles_at_other.includes('Station_Manager') || roles.roles_at_other.includes('Director')));

    if (!hasRoles) {
      postMessage({ type: 'ESI_DATA_UPDATE', payload: { characterId: charId, dataType: 'structures', status: 'Green', data: [] } });
      return;
    }

    const publicInfoRes = await esiService.character.getPublicCharacterInfo(charId);
    if (!publicInfoRes || !publicInfoRes.data || !publicInfoRes.data.corporation_id) {
      postMessage({ type: 'ESI_DATA_UPDATE', payload: { characterId: charId, dataType: 'structures', status: 'Offline', data: [] } });
      return;
    }

    const corpId = publicInfoRes.data.corporation_id;

    const structuresRes = await fetchStructuresWithCache(corpId, charId, accessToken, esiService, structuresCache);
    if (!structuresRes || !structuresRes.data) {
      postMessage({ type: 'ESI_DATA_UPDATE', payload: { characterId: charId, dataType: 'structures', status: 'Offline', data: [] } });
      return;
    }

    const structures = structuresRes.data;
    
    const now = getAdjustedNow();
    let worstStatus: 'Green' | 'Yellow' | 'Red' = 'Green';
    for (const struct of structures) {
      const status = calculateStructureStatus(struct, now);
      if (status === 'Red') worstStatus = 'Red';
      else if (status === 'Yellow' && worstStatus !== 'Red') worstStatus = 'Yellow';
    }

    postMessage({ type: 'ESI_DATA_UPDATE', payload: { characterId: charId, dataType: 'structures', status: worstStatus, data: structures } });
  } catch (err) {
    logger.error(`ESI Worker: Error processing structures for ${charId}`, err);
    postMessage({ type: 'ESI_DATA_UPDATE', payload: { characterId: charId, dataType: 'structures', status: 'Red', data: null } });
    throw err;
  }
}
