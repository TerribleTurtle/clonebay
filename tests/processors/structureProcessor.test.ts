/* eslint-disable max-lines */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { processStructures } from '../../src/workers/processors/structureProcessor';
import { OAuthExpiredError } from '../../src/errors/AuthErrors';
import { EsiCorporationStructureSchema } from '../../src/schemas/esi/corporation';
import {
  EsiCharacterRolesSchema,
  EsiPublicCharacterSchema,
  type EsiCharacterRoles,
  type EsiPublicCharacter,
} from '../../src/schemas/esi/character';
import mockCorporationStructuresRaw from '../fixtures/mockCorporationStructures.json';
import characterPublicRaw from '../fixtures/character_public.json';
import characterRolesRaw from '../fixtures/character_roles.json';

const cloneRoles = (overrides: Partial<EsiCharacterRoles> = {}): EsiCharacterRoles => ({
  ...EsiCharacterRolesSchema.parse(characterRolesRaw),
  ...overrides,
});

const clonePublicCharacter = (
  overrides: Partial<EsiPublicCharacter> = {}
): EsiPublicCharacter => ({
  ...EsiPublicCharacterSchema.parse(characterPublicRaw),
  ...overrides,
});

describe('structureProcessor', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let mockPostMessage: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let mockEsiService: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let mockCache: any;

  beforeEach(() => {
    mockPostMessage = vi.fn();
    mockEsiService = {
      character: { getCharacterRoles: vi.fn(), getPublicCharacterInfo: vi.fn() },
      corporation: { getCorporationStructures: vi.fn() },
      universe: { getCorporationStructures: vi.fn() }
    };
    mockCache = new Map();
  });

  it('should post Green status and empty data when character has no roles', async () => {
    mockEsiService.character.getCharacterRoles.mockResolvedValue({
      data: cloneRoles({ roles: [], roles_at_hq: [], roles_at_base: [], roles_at_other: [] })
    });

    await processStructures('char-1', mockEsiService, 'token', mockCache, mockPostMessage);

    expect(mockPostMessage).toHaveBeenCalledWith({
      type: 'ESI_DATA_UPDATE',
      payload: { characterId: 'char-1', dataType: 'structures', status: 'Green', data: [] }
    });
  });

  it('should intercept errors cleanly and post Red status', async () => {
    mockEsiService.character.getCharacterRoles.mockRejectedValue(new Error('ESI Error'));

    await expect(processStructures('char-1', mockEsiService, 'token', mockCache, mockPostMessage)).rejects.toThrow();

    expect(mockPostMessage).toHaveBeenCalledWith({
      type: 'ESI_DATA_UPDATE',
      payload: { characterId: 'char-1', dataType: 'structures', status: 'Red', data: null }
    });
  });

  const buildValidStructure = () => {
    const baseStructure = EsiCorporationStructureSchema.parse(mockCorporationStructuresRaw[0]);
    return {
      ...baseStructure,
      fuel_expires: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
    };
  };

  it('should use cache for corporation structures to avoid 429 limits', async () => {
    mockEsiService.character.getCharacterRoles.mockResolvedValue({
      data: cloneRoles({ roles: [], roles_at_hq: ['Station_Manager'] })
    });
    mockEsiService.character.getPublicCharacterInfo.mockResolvedValue({
      data: clonePublicCharacter({ corporation_id: 12345 })
    });

    const mockStructures = [{ ...buildValidStructure(), state: 'anchoring', name: 'Citadel' }];
    const structuresPromise = Promise.resolve({ data: mockStructures, status: 'Green' as const, cached: false });
    mockCache.set(12345, structuresPromise);

    await processStructures('char-1', mockEsiService, 'token', mockCache, mockPostMessage);

    // It shouldn't have called getCorporationStructures since cache is hit
    expect(mockEsiService.corporation.getCorporationStructures).not.toHaveBeenCalled();

    expect(mockPostMessage).toHaveBeenCalledWith({
      type: 'ESI_DATA_UPDATE',
      payload: { characterId: 'char-1', dataType: 'structures', status: 'Green', data: mockStructures }
    });
  });

  it('passes charId to getCorporationStructures and evicts rejected promises from structuresCache', async () => {
    mockEsiService.character.getCharacterRoles.mockResolvedValue({
      data: cloneRoles({ roles: [], roles_at_hq: ['Director'] })
    });
    mockEsiService.character.getPublicCharacterInfo.mockResolvedValue({
      data: clonePublicCharacter({ corporation_id: 98000001 })
    });

    const expiredError = new OAuthExpiredError('char-expired', 'Token revoked', 400);
    mockEsiService.universe.getCorporationStructures.mockRejectedValueOnce(expiredError);

    await expect(
      processStructures('char-expired', mockEsiService, 'expired-token', mockCache, mockPostMessage)
    ).rejects.toBe(expiredError);

    expect(mockEsiService.universe.getCorporationStructures).toHaveBeenCalledWith(
      98000001,
      'char-expired',
      'expired-token'
    );
    expect(mockCache.has(98000001)).toBe(false);
  });

  const stubDirectorCorp = (corpId = 98000001) => {
    mockEsiService.character.getCharacterRoles.mockResolvedValue({
      data: cloneRoles({ roles: [], roles_at_hq: ['Director'] }),
      status: 'Green',
      cached: false,
    });
    mockEsiService.character.getPublicCharacterInfo.mockResolvedValue({
      data: clonePublicCharacter({ corporation_id: corpId, name: 'Director Pilot' }),
      status: 'Green',
      cached: false,
    });
  };

  const createDeferredRejection = () => {
    let rejectFn!: (reason: unknown) => void;
    const promise = new Promise((_, reject) => {
      rejectFn = reject;
    });
    return { promise, reject: rejectFn };
  };

  it('recovers concurrent corp-mates when a shared in-flight structure fetch rejects with another pilot OAuthExpiredError', async () => {
    stubDirectorCorp();
    const validStructure = buildValidStructure();
    const firstAttempt = createDeferredRejection();

    mockEsiService.universe.getCorporationStructures
      .mockReturnValueOnce(firstAttempt.promise)
      .mockResolvedValueOnce({ data: [validStructure], status: 'Green', cached: false });

    const expiredPilotPromise = processStructures('char-expired', mockEsiService, 'bad-token', mockCache, mockPostMessage);
    const healthyPostMessage = vi.fn();
    const healthyPilotPromise = processStructures('char-healthy', mockEsiService, 'good-token', mockCache, healthyPostMessage);

    await Promise.resolve();
    await Promise.resolve();
    firstAttempt.reject(new OAuthExpiredError('char-expired', 'Expired refresh token', 400));

    await expect(expiredPilotPromise).rejects.toThrow(OAuthExpiredError);
    await expect(healthyPilotPromise).resolves.toBeUndefined();

    expect(mockEsiService.universe.getCorporationStructures).toHaveBeenNthCalledWith(1, 98000001, 'char-expired', 'bad-token');
    expect(mockEsiService.universe.getCorporationStructures).toHaveBeenNthCalledWith(2, 98000001, 'char-healthy', 'good-token');
    expect(healthyPostMessage).toHaveBeenCalledWith({
      type: 'ESI_DATA_UPDATE',
      payload: { characterId: 'char-healthy', dataType: 'structures', status: 'Yellow', data: [validStructure] }
    });
  });

  it('evicts non-OAuthExpiredError foreign rejections (403/transient) and lets waiting corp-mates retry once with their own token', async () => {
    stubDirectorCorp();
    const validStructure = buildValidStructure();
    const firstAttempt = createDeferredRejection();

    mockEsiService.universe.getCorporationStructures
      .mockReturnValueOnce(firstAttempt.promise)
      .mockResolvedValueOnce({ data: [validStructure], status: 'Green', cached: false });

    const forbiddenPilotPromise = processStructures('char-forbidden', mockEsiService, 'missing-scope-token', mockCache, mockPostMessage);
    const healthyPostMessage = vi.fn();
    const healthyPilotPromise = processStructures('char-healthy', mockEsiService, 'director-token', mockCache, healthyPostMessage);

    await Promise.resolve();
    await Promise.resolve();
    firstAttempt.reject(new Error('HTTP 403 Forbidden: token missing structures scope'));

    await expect(forbiddenPilotPromise).rejects.toThrow('HTTP 403 Forbidden');
    await expect(healthyPilotPromise).resolves.toBeUndefined();

    expect(mockEsiService.universe.getCorporationStructures).toHaveBeenCalledTimes(2);
    expect(mockEsiService.universe.getCorporationStructures).toHaveBeenNthCalledWith(1, 98000001, 'char-forbidden', 'missing-scope-token');
    expect(mockEsiService.universe.getCorporationStructures).toHaveBeenNthCalledWith(2, 98000001, 'char-healthy', 'director-token');
    expect(healthyPostMessage).toHaveBeenCalledWith({
      type: 'ESI_DATA_UPDATE',
      payload: { characterId: 'char-healthy', dataType: 'structures', status: 'Yellow', data: [validStructure] },
    });
  });

  it('caps waiting corp-mates at 1 retry with their own token and evicts cache if retry also rejects', async () => {
    stubDirectorCorp();
    const firstAttempt = createDeferredRejection();

    mockEsiService.universe.getCorporationStructures
      .mockReturnValueOnce(firstAttempt.promise)
      .mockRejectedValueOnce(new Error('HTTP 503 Service Unavailable'));

    const pilot1Promise = processStructures('char-1', mockEsiService, 'token-1', mockCache, mockPostMessage);
    const pilot2Promise = processStructures('char-2', mockEsiService, 'token-2', mockCache, vi.fn());

    await Promise.resolve();
    await Promise.resolve();
    firstAttempt.reject(new Error('HTTP 502 Bad Gateway'));

    await expect(pilot1Promise).rejects.toThrow('HTTP 502 Bad Gateway');
    await expect(pilot2Promise).rejects.toThrow('HTTP 503 Service Unavailable');
    expect(mockEsiService.universe.getCorporationStructures).toHaveBeenCalledTimes(2);
    expect(mockCache.has(98000001)).toBe(false);
  });

  it('shares a successful corp-mate retry across multiple waiting Directors without firing duplicate retries', async () => {
    stubDirectorCorp();
    const validStructure = buildValidStructure();
    const firstAttempt = createDeferredRejection();

    mockEsiService.universe.getCorporationStructures
      .mockReturnValueOnce(firstAttempt.promise)
      .mockResolvedValueOnce({ data: [validStructure], status: 'Green', cached: false });

    const p1 = processStructures('char-1', mockEsiService, 'bad-token-1', mockCache, mockPostMessage);
    const post2 = vi.fn();
    const post3 = vi.fn();
    const p2 = processStructures('char-2', mockEsiService, 'good-token-2', mockCache, post2);
    const p3 = processStructures('char-3', mockEsiService, 'good-token-3', mockCache, post3);

    await Promise.resolve();
    await Promise.resolve();
    firstAttempt.reject(new Error('HTTP 403 Forbidden'));

    await expect(p1).rejects.toThrow('HTTP 403 Forbidden');
    await expect(p2).resolves.toBeUndefined();
    await expect(p3).resolves.toBeUndefined();
    expect(mockEsiService.universe.getCorporationStructures).toHaveBeenCalledTimes(2);
    expect(post2).toHaveBeenCalledWith({
      type: 'ESI_DATA_UPDATE',
      payload: { characterId: 'char-2', dataType: 'structures', status: 'Yellow', data: [validStructure] },
    });
    expect(post3).toHaveBeenCalledWith({
      type: 'ESI_DATA_UPDATE',
      payload: { characterId: 'char-3', dataType: 'structures', status: 'Yellow', data: [validStructure] },
    });
  });
});
