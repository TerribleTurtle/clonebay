import { EsiMockFetcher } from './EsiMockFetcher';
import type { EsiResponse } from '../esiClient';
import { z } from 'zod';
import { type EsiCorporationStructure } from '../../../schemas/esi/corporation';
import { EsiResolvedNameSchema, EsiResolvedName, EsiSdePlanetSchema, type EsiSdePlanet, EsiWarSchema, type EsiWar } from '../../../schemas/esi';
import type { IUniverseEsiService } from '../IEsiService';
import {
  MS_IN_HOUR,
  MOCK_CORP_ID_GOONSWARM,
  MOCK_SYSTEM_ID_JITA,
  MOCK_SYSTEM_ID_AMARR,
  MOCK_SYSTEM_ID_THERA,
  MOCK_SYSTEM_ID_PERIMETER,
  MOCK_SYSTEM_ID_DODIXIE,
  MOCK_SYSTEM_ID_HEK,
  MOCK_SYSTEM_ID_PLANET,
  MOCK_PLANET_ID_PRIMARY,
  MOCK_STATION_ID_JITA_4_4,
  MOCK_TYPE_ID_RIFTER_BP,
  MOCK_TYPE_ID_EPITHAL,
  MOCK_TYPE_ID_ASTERO,
  MOCK_TYPE_ID_BUSTARD,
  MOCK_TYPE_ID_TENGU,
  MOCK_TYPE_ID_HULK,
  MOCK_TYPE_ID_PROWLER,
  MOCK_SKILL_ID_DRONES,
  MOCK_WAR_ID,
  MOCK_WAR_STARTED_DELAY_HOURS,
  MOCK_WAR_DECLARED_DELAY_HOURS,
} from '../mockConstants';

const MOCK_RESOLVED_NAMES: Readonly<Record<number, EsiResolvedName>> = {
  [MOCK_CORP_ID_GOONSWARM]: {
    category: 'corporation',
    id: MOCK_CORP_ID_GOONSWARM,
    name: 'Goonswarm Federation',
  },
  [MOCK_SYSTEM_ID_JITA]: { category: 'solar_system', id: MOCK_SYSTEM_ID_JITA, name: 'Jita' },
  [MOCK_SYSTEM_ID_AMARR]: { category: 'solar_system', id: MOCK_SYSTEM_ID_AMARR, name: 'Amarr' },
  [MOCK_SYSTEM_ID_THERA]: { category: 'solar_system', id: MOCK_SYSTEM_ID_THERA, name: 'Thera' },
  [MOCK_SYSTEM_ID_PERIMETER]: {
    category: 'solar_system',
    id: MOCK_SYSTEM_ID_PERIMETER,
    name: 'Perimeter',
  },
  [MOCK_SYSTEM_ID_DODIXIE]: {
    category: 'solar_system',
    id: MOCK_SYSTEM_ID_DODIXIE,
    name: 'Dodixie',
  },
  [MOCK_SYSTEM_ID_HEK]: { category: 'solar_system', id: MOCK_SYSTEM_ID_HEK, name: 'Hek' },
  [MOCK_SYSTEM_ID_PLANET]: {
    category: 'solar_system',
    id: MOCK_SYSTEM_ID_PLANET,
    name: 'Sasta',
  },
  [MOCK_PLANET_ID_PRIMARY]: {
    category: 'inventory_type',
    id: MOCK_PLANET_ID_PRIMARY,
    name: 'Sasta III',
  },
  [MOCK_STATION_ID_JITA_4_4]: {
    category: 'station',
    id: MOCK_STATION_ID_JITA_4_4,
    name: 'Jita IV - Moon 4',
  },
  [MOCK_TYPE_ID_RIFTER_BP]: {
    category: 'inventory_type',
    id: MOCK_TYPE_ID_RIFTER_BP,
    name: 'Rifter Blueprint',
  },
  [MOCK_TYPE_ID_EPITHAL]: {
    category: 'inventory_type',
    id: MOCK_TYPE_ID_EPITHAL,
    name: 'Epithal',
  },
  [MOCK_TYPE_ID_ASTERO]: {
    category: 'inventory_type',
    id: MOCK_TYPE_ID_ASTERO,
    name: 'Astero',
  },
  [MOCK_TYPE_ID_BUSTARD]: {
    category: 'inventory_type',
    id: MOCK_TYPE_ID_BUSTARD,
    name: 'Bustard',
  },
  [MOCK_TYPE_ID_TENGU]: {
    category: 'inventory_type',
    id: MOCK_TYPE_ID_TENGU,
    name: 'Tengu',
  },
  [MOCK_TYPE_ID_HULK]: {
    category: 'inventory_type',
    id: MOCK_TYPE_ID_HULK,
    name: 'Hulk',
  },
  [MOCK_TYPE_ID_PROWLER]: {
    category: 'inventory_type',
    id: MOCK_TYPE_ID_PROWLER,
    name: 'Prowler',
  },
  [MOCK_SKILL_ID_DRONES]: {
    category: 'inventory_type',
    id: MOCK_SKILL_ID_DRONES,
    name: 'Drones',
  },
};

export class MockUniverseEsiService implements IUniverseEsiService {
  constructor(private fetcher: EsiMockFetcher) {}

  getCorporationStructures(
    _corpId: number,
    _charId: string,
    _accessToken: string
  ): Promise<EsiResponse<EsiCorporationStructure[]> | null> {
    return Promise.resolve(null);
  }

  resolveNames(ids: number[]): Promise<EsiResponse<EsiResolvedName[]> | null> {
    const resolved: EsiResolvedName[] = [];
    const seen = new Set<number>();
    for (const id of ids) {
      if (seen.has(id)) continue;
      seen.add(id);
      const known = MOCK_RESOLVED_NAMES[id];
      if (known) {
        resolved.push(known);
      }
    }
    return this.fetcher.mockResponse(resolved, z.array(EsiResolvedNameSchema));
  }

  getWar(warId: number): Promise<EsiResponse<EsiWar> | null> {
    if (warId === MOCK_WAR_ID) {
      const mockWar: EsiWar = {
        id: MOCK_WAR_ID,
        declared: new Date(Date.now() - MOCK_WAR_DECLARED_DELAY_HOURS * MS_IN_HOUR).toISOString(),
        started: new Date(Date.now() - MOCK_WAR_STARTED_DELAY_HOURS * MS_IN_HOUR).toISOString(),
        mutual: false,
        open_for_allies: false,
        aggressor: { corporation_id: MOCK_CORP_ID_GOONSWARM, isk_destroyed: 0, ships_killed: 0 },
        defender: { corporation_id: 1000123, isk_destroyed: 0, ships_killed: 0 },
      };
      return this.fetcher.mockResponse(mockWar, EsiWarSchema);
    }

    return Promise.resolve(null);
  }

  getPlanet(planetId: number): Promise<EsiResponse<EsiSdePlanet> | null> {
    const known = MOCK_RESOLVED_NAMES[planetId];
    if (!known) {
      return Promise.resolve(null);
    }
    const mockPlanet: EsiSdePlanet = {
      name: known.name,
      planet_id: planetId,
      position: { x: 0, y: 0, z: 0 },
      system_id: MOCK_SYSTEM_ID_PLANET,
      type_id: 11,
    };
    return this.fetcher.mockResponse(mockPlanet, EsiSdePlanetSchema);
  }
}
