import { describe, it, expect } from 'vitest';
import { PI_SDE_DATA } from '../../src/utils/piSdeData';

describe('PI_SDE_DATA', () => {
  it('should contain authentic EVE SDE mappings for all PI structures and P0 resources', () => {
    // 8 Command Centers (group 1043, 500 m3)
    const commandCenters = [2254, 2524, 2525, 2533, 2534, 2549, 2550, 2551];
    for (const id of commandCenters) {
      expect(PI_SDE_DATA[id]).toStrictEqual({ group_id: 1043, capacity: 500 });
    }

    // 8 Launchpads (group 1048, 10000 m3), including Temperate Launchpad 2256
    const launchpads = [2256, 2542, 2543, 2544, 2552, 2555, 2556, 2557];
    for (const id of launchpads) {
      expect(PI_SDE_DATA[id]).toStrictEqual({ group_id: 1048, capacity: 10000 });
    }

    // 8 Storage Facilities (group 1064, 12000 m3)
    const storages = [2257, 2535, 2536, 2541, 2558, 2560, 2561, 2562];
    for (const id of storages) {
      expect(PI_SDE_DATA[id]).toStrictEqual({ group_id: 1064, capacity: 12000 });
    }

    // 8 Extractor Control Units (group 1063)
    const ecus = [2848, 3060, 3061, 3062, 3063, 3064, 3067, 3068];
    for (const id of ecus) {
      expect(PI_SDE_DATA[id]).toMatchObject({ group_id: 1063 });
    }

    // 15 P0 Raw Resources (volume 0.005 m3)
    const p0Ids = [2073, 2267, 2268, 2270, 2272, 2286, 2287, 2288, 2305, 2306, 2307, 2308, 2309, 2310, 2311];
    for (const id of p0Ids) {
      expect(PI_SDE_DATA[id]?.volume).toBe(0.005);
    }

    // Must NOT contain raw group_ids or POS Starbase Blueprints
    for (const badId of [1043, 1048, 1063, 1064, 2742, 2800, 3963, 33150, 33868]) {
      expect(PI_SDE_DATA[badId]).toBeUndefined();
    }
  });

  it('should have proper structure for entries', () => {
    for (const [idStr, entry] of Object.entries(PI_SDE_DATA)) {
      const id = parseInt(idStr, 10);
      expect(id).toBeGreaterThan(0);
      expect(entry).toHaveProperty('group_id');
      expect(typeof entry.group_id).toStrictEqual('number');
      if (entry.volume !== undefined) {
        expect(typeof entry.volume).toStrictEqual('number');
      }
      if (entry.capacity !== undefined) {
        expect(typeof entry.capacity).toStrictEqual('number');
      }
    }
  });
});
