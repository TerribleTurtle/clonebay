import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { processPi } from '../../src/workers/processors/piProcessor';
import { EsiPlanetSchema, EsiPlanetLayoutSchema, type EsiPlanetLayout } from '../../src/schemas/esi';
import mockPlanetsRaw from '../fixtures/mockPlanets.json';
import piLayoutRaw from '../fixtures/pi_layout.json';
import { PI_SDE_DATA } from '../../src/utils/piSdeData';
import { OAuthExpiredError } from '../../src/errors/AuthErrors';

describe('piProcessor', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let mockPostMessage: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let mockEsiService: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let mockNameCache: any;

  beforeEach(() => {
    mockPostMessage = vi.fn();
    vi.useFakeTimers();

    mockEsiService = {
      industry: { getPlanetLayout: vi.fn() }
    };
    mockNameCache = { resolveIdsToNames: vi.fn().mockResolvedValue({}) };
    
    // Inject mock volume data to simulate items filling storage
    PI_SDE_DATA[9999] = { group_id: 0, volume: 100 };
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllTimers();
  });

  it('should post Green status when extractors are active > 12 hours and storage is nominal', async () => {
    const now = new Date('2026-06-03T10:00:00Z').getTime();
    vi.setSystemTime(now);

    const mockPlanet = EsiPlanetSchema.parse(mockPlanetsRaw[0]);
    const mockPlanets = [mockPlanet];

    const baseLayout = EsiPlanetLayoutSchema.parse(piLayoutRaw);
    const validLayout: EsiPlanetLayout = {
      ...baseLayout,
      pins: [
        {
          ...baseLayout.pins![0],
          expiry_time: new Date(now + 24 * 60 * 60 * 1000).toISOString(), // 24 hours
        },
        {
          ...baseLayout.pins![1],
          contents: [
            { type_id: 9999, amount: 10 } // 10 * 100 = 1000 used (10%)
          ]
        }
      ] as EsiPlanetLayout['pins']
    };

    mockEsiService.industry.getPlanetLayout.mockResolvedValue({ status: 'Green', cached: false, data: validLayout });

    await processPi('char-1', { status: 'Green', cached: false, data: mockPlanets }, mockEsiService, 'token', mockNameCache, mockPostMessage);

    expect(mockPostMessage).toHaveBeenCalledWith({
      type: 'ESI_DATA_UPDATE',
      payload: expect.objectContaining({ characterId: 'char-1', dataType: 'pi', status: 'Green' })
    });
  });

  it('should post Yellow status when extraction program ends < 12 hours', async () => {
    const now = new Date('2026-06-03T10:00:00Z').getTime();
    vi.setSystemTime(now);

    const mockPlanets = [EsiPlanetSchema.parse(mockPlanetsRaw[0])];

    const baseLayout = EsiPlanetLayoutSchema.parse(piLayoutRaw);
    const validLayout: EsiPlanetLayout = {
      ...baseLayout,
      pins: [
        {
          ...baseLayout.pins![0],
          expiry_time: new Date(now + 10 * 60 * 60 * 1000).toISOString(), // 10 hours
        },
        baseLayout.pins![1]
      ] as EsiPlanetLayout['pins']
    };
    mockEsiService.industry.getPlanetLayout.mockResolvedValue({ status: 'Green', cached: false, data: validLayout });

    await processPi('char-1', { status: 'Green', cached: false, data: mockPlanets }, mockEsiService, 'token', mockNameCache, mockPostMessage);

    expect(mockPostMessage).toHaveBeenCalledWith({
      type: 'ESI_DATA_UPDATE',
      payload: expect.objectContaining({ characterId: 'char-1', dataType: 'pi', status: 'Yellow' })
    });
  });

  it('should post Red status when an extractor is stopped (Exact Zero Boundary)', async () => {
    const now = new Date('2026-06-03T10:00:00Z').getTime();
    vi.setSystemTime(now);

    const mockPlanets = [EsiPlanetSchema.parse(mockPlanetsRaw[0])];

    const baseLayout = EsiPlanetLayoutSchema.parse(piLayoutRaw);
    const validLayout: EsiPlanetLayout = {
      ...baseLayout,
      pins: [
        {
          ...baseLayout.pins![0],
          expiry_time: new Date(now).toISOString(), // Exact Zero Boundary
        },
        baseLayout.pins![1]
      ] as EsiPlanetLayout['pins']
    };
    mockEsiService.industry.getPlanetLayout.mockResolvedValue({ status: 'Green', cached: false, data: validLayout });

    await processPi('char-1', { status: 'Green', cached: false, data: mockPlanets }, mockEsiService, 'token', mockNameCache, mockPostMessage);

    expect(mockPostMessage).toHaveBeenCalledWith({
      type: 'ESI_DATA_UPDATE',
      payload: expect.objectContaining({ characterId: 'char-1', dataType: 'pi', status: 'Red' })
    });
  });

  it('should post Red status when storage is 100% full', async () => {
    const now = new Date('2026-06-03T10:00:00Z').getTime();
    vi.setSystemTime(now);

    const mockPlanets = [EsiPlanetSchema.parse(mockPlanetsRaw[0])];

    const baseLayout = EsiPlanetLayoutSchema.parse(piLayoutRaw);
    const validLayout: EsiPlanetLayout = {
      ...baseLayout,
      pins: [
        baseLayout.pins![0],
        {
          ...baseLayout.pins![1],
          contents: [
            { type_id: 9999, amount: 100 } // 100 * 100 = 10000 used (100%)
          ]
        }
      ] as EsiPlanetLayout['pins']
    };
    mockEsiService.industry.getPlanetLayout.mockResolvedValue({ status: 'Green', cached: false, data: validLayout });

    await processPi('char-1', { status: 'Green', cached: false, data: mockPlanets }, mockEsiService, 'token', mockNameCache, mockPostMessage);

    expect(mockPostMessage).toHaveBeenCalledWith({
      type: 'ESI_DATA_UPDATE',
      payload: expect.objectContaining({ characterId: 'char-1', dataType: 'pi', status: 'Red' })
    });
  });

  it('should post Offline status when ESI is offline', async () => {
    await processPi('char-1', { status: 'Offline', cached: false, data: null }, mockEsiService, 'token', mockNameCache, mockPostMessage);

    expect(mockPostMessage).toHaveBeenCalledWith({
      type: 'ESI_DATA_UPDATE',
      payload: expect.objectContaining({ characterId: 'char-1', dataType: 'pi', status: 'Offline' })
    });
  });

  it('should post Red status when an error is thrown', async () => {
    const now = new Date('2026-06-03T10:00:00Z').getTime();
    vi.setSystemTime(now);

    const mockPlanets = [EsiPlanetSchema.parse(mockPlanetsRaw[0])];
    
    // Explicitly reject to hit the catch block
    mockEsiService.industry.getPlanetLayout.mockRejectedValue(new Error('Test error'));

    await expect(processPi('char-1', { status: 'Green', cached: false, data: mockPlanets }, mockEsiService, 'token', mockNameCache, mockPostMessage)).rejects.toThrow();

    expect(mockPostMessage).toHaveBeenCalledWith({
      type: 'ESI_DATA_UPDATE',
      payload: expect.objectContaining({ characterId: 'char-1', dataType: 'pi', status: 'Red' })
    });
  });

  it('re-throws OAuthExpiredError for matching charId even when another planet layout was cached', async () => {
    const now = new Date('2026-06-03T10:00:00Z').getTime();
    vi.setSystemTime(now);

    const basePlanet = EsiPlanetSchema.parse(mockPlanetsRaw[0]);
    const twoPlanets = [
      { ...basePlanet, planet_id: 40000001 },
      { ...basePlanet, planet_id: 40000002 },
    ];
    const validLayout = EsiPlanetLayoutSchema.parse(piLayoutRaw);
    const expiredErr = new OAuthExpiredError('char-1', 'OAuth expired', 400);

    mockEsiService.industry.getPlanetLayout
      .mockResolvedValueOnce({ status: 'Green', cached: true, data: validLayout })
      .mockRejectedValueOnce(expiredErr);

    await expect(
      processPi('char-1', { status: 'Green', cached: true, data: twoPlanets }, mockEsiService, 'token', mockNameCache, mockPostMessage)
    ).rejects.toBe(expiredErr);
  });

  it('emits sorted epoch-ms piTimers including stopped extractors with null expiresAt', async () => {
    const now = new Date('2026-06-03T10:00:00Z').getTime();
    vi.setSystemTime(now);

    const basePlanet = EsiPlanetSchema.parse(mockPlanetsRaw[0]);
    const twoPlanets = [
      { ...basePlanet, planet_id: 40000001, solar_system_id: 30000142, planet_type: 'barren' as const },
      { ...basePlanet, planet_id: 40000002, solar_system_id: 30000142, planet_type: 'temperate' as const },
    ];
    const baseLayout = EsiPlanetLayoutSchema.parse(piLayoutRaw);
    const soonExpiry = now + 6 * 60 * 60 * 1000;
    const stoppedPin = { ...baseLayout.pins![0] };
    delete stoppedPin.expiry_time;

    mockNameCache.resolveIdsToNames.mockResolvedValue({
      30000142: 'Jita',
      40000001: 'Jita I',
      40000002: 'Jita II',
    });
    mockEsiService.industry.getPlanetLayout
      .mockResolvedValueOnce({
        status: 'Green',
        cached: false,
        data: { ...baseLayout, pins: [{ ...baseLayout.pins![0], expiry_time: new Date(soonExpiry).toISOString() }] },
      })
      .mockResolvedValueOnce({
        status: 'Green',
        cached: false,
        data: { ...baseLayout, pins: [stoppedPin] },
      });

    await processPi('char-1', { status: 'Green', cached: false, data: twoPlanets }, mockEsiService, 'token', mockNameCache, mockPostMessage);

    expect(mockPostMessage).toHaveBeenCalledWith({
      type: 'ESI_DATA_UPDATE',
      payload: expect.objectContaining({
        characterId: 'char-1',
        dataType: 'pi',
        status: 'Red',
        piTimers: [
          {
            planetId: 40000002,
            planetName: 'Jita II',
            systemName: 'Jita',
            planetType: 'temperate',
            expiresAt: null,
            status: 'Red',
          },
          {
            planetId: 40000001,
            planetName: 'Jita I',
            systemName: 'Jita',
            planetType: 'barren',
            expiresAt: soonExpiry,
            status: 'Yellow',
          },
        ],
      }),
    });
  });
});


