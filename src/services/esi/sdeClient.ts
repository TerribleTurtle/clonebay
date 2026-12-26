import { del, get, set } from 'idb-keyval';
import { z } from 'zod';
import { EsiSdeSystemSchema } from '../../schemas/esi';
import { logger } from '../../utils/logger';
import { esiClient } from './esiClient';

const HTTP_STATUS_OK = 200;

export async function fetchSdeSystem(systemId: number): Promise<string> {
  const cacheKey = `sde_system_${systemId}`;

  // Check IndexedDB first and self-heal corrupt non-string values
  const cachedData = await get<unknown>(cacheKey);
  if (cachedData !== undefined) {
    const parsed = z.string().min(1).safeParse(cachedData);
    if (parsed.success) {
      return parsed.data;
    }
    logger.error(`Corrupted SDE system cache for ${systemId}; evicting key`, parsed.error);
    await del(cacheKey);
  }

  // Fetch from ESI if not cached
  let response;
  try {
    response = await esiClient.request({
      url: `https://esi.evetech.net/latest/universe/systems/${systemId}/`,
      method: 'GET',
      context: {
        schema: EsiSdeSystemSchema,
      },
    });
  } catch (error) {
    logger.error(`Network error fetching SDE system ${systemId}`, error);
    throw new Error(`Network error fetching SDE system ${systemId}: ${error}`);
  }
  if (response.status !== HTTP_STATUS_OK) {
    throw new Error(`Failed to fetch SDE system ${systemId}: HTTP ${response.status}`);
  }

  const data = await EsiSdeSystemSchema.parseAsync(response.data);
  const name = data.name;

  // Permanently cache the result
  await set(cacheKey, name);

  return name;
}
