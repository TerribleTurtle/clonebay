import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { processPi } from '../../src/workers/processors/piProcessor';
import { EsiPlanetSchema, EsiPlanetLayoutSchema, type EsiPlanetLayout } from '../../src/schemas/esi';
import mockPlanetsRaw from '../fixtures/mockPlanets.json';
import piLayoutRaw from '../fixtures/pi_layout.json';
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
            { type_id: 2867, amount: 20 } // 20 * 50 m3 (Broadcast Node) = 1000 m3 used (10%)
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
            { type_id: 2867, amount: 200 } // 200 * 50 m3 (Broadcast Node) = 10000 m3 used (100%)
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
            pinId: 1000000017023,
            planetName: 'Jita II',
            systemName: 'Jita',
            planetType: 'temperate',
            expiresAt: null,
            status: 'Red',
          },
          {
            planetId: 40000001,
            pinId: 1000000017023,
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

  it('detects unrouted extractor materials from routes, surfaces partial layout failures, emits dual-extractor pinIds, keeps factory colonies visible, and resolves 40M planet names', async () => {
    const now = new Date('2026-06-03T10:00:00Z').getTime();
    vi.setSystemTime(now);

    const basePlanet = EsiPlanetSchema.parse(mockPlanetsRaw[0]);
    const planets = [
      { ...basePlanet, planet_id: 40009082, solar_system_id: 30000142, planet_type: 'temperate' as const },
      { ...basePlanet, planet_id: 40009083, solar_system_id: 30000142, planet_type: 'barren' as const },
      { ...basePlanet, planet_id: 40009084, solar_system_id: 30000142, planet_type: 'lava' as const },
    ];
    const baseLayout = EsiPlanetLayoutSchema.parse(piLayoutRaw);
    const futureExpiry = new Date(now + 24 * 60 * 60 * 1000).toISOString();

    mockEsiService.universe = {
      getPlanet: vi.fn().mockImplementation(async (planetId: number) => ({
        status: 'Green',
        cached: false,
        data: {
          name: `Jita ${planetId === 40009082 ? 'I' : planetId === 40009083 ? 'II' : 'III'}`,
          planet_id: planetId,
          position: { x: 0, y: 0, z: 0 },
          system_id: 30000142,
          type_id: 11,
        },
      })),
    };
    mockNameCache.resolveIdsToNames.mockResolvedValue({ 30000142: 'Jita' });

    // Planet 1: dual extractors, one routed and one unrouted
    // Planet 2: factory-only colony with non-empty launchpad storage (Green)
    // Planet 3: partial layout fetch failure (Red)
    mockEsiService.industry.getPlanetLayout
      .mockResolvedValueOnce({
        status: 'Green',
        cached: false,
        data: {
          ...baseLayout,
          pins: [
            { ...baseLayout.pins[0]!, pin_id: 5001, expiry_time: futureExpiry },
            { ...baseLayout.pins[0]!, pin_id: 5002, expiry_time: futureExpiry },
            { ...baseLayout.pins[1]!, pin_id: 5003, contents: [{ type_id: 2867, amount: 10 }] },
          ],
          routes: [
            {
              route_id: 1,
              source_pin_id: 5001,
              destination_pin_id: 5003,
              content_type_id: 2268,
              quantity: 1000,
            },
          ],
        },
      })
      .mockResolvedValueOnce({
        status: 'Green',
        cached: false,
        data: {
          links: [],
          pins: [
            { ...baseLayout.pins[1]!, pin_id: 6001, contents: [{ type_id: 2867, amount: 10 }] },
          ],
          routes: [],
        },
      })
      .mockRejectedValueOnce(new Error('HTTP 502'));

    await processPi('char-1', { status: 'Green', cached: false, data: planets }, mockEsiService, 'token', mockNameCache, mockPostMessage);

    const payload = mockPostMessage.mock.calls[0]?.[0]?.payload;
    expect(payload.status).toBe('Red');
    expect(payload.piContext.alerts).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Jita I (temperate): Unrouted Materials'),
        expect.stringContaining('Jita III (lava): Layout Fetch Failed'),
      ])
    );
    expect(payload.piTimers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ planetId: 40009082, pinId: 5001, planetName: 'Jita I', status: 'Red' }),
        expect.objectContaining({ planetId: 40009082, pinId: 5002, planetName: 'Jita I', status: 'Red' }),
        expect.objectContaining({ planetId: 40009083, pinId: 6001, planetName: 'Jita II', expiresAt: null, status: 'Green' }),
        expect.objectContaining({ planetId: 40009084, planetName: 'Jita III', expiresAt: null, status: 'Red' }),
      ])
    );
    // Healthy factory colony (Jita II, expiresAt: null, status: Green) must sort LAST behind Red rows
    expect(payload.piTimers.at(-1)).toMatchObject({ planetId: 40009083, status: 'Green', expiresAt: null });
  });

  it('attaches the matching extractor pin remaining duration to multi-extractor planet alerts via pinId', async () => {
    const now = new Date('2026-06-03T10:00:00Z').getTime();
    vi.setSystemTime(now);

    const basePlanet = EsiPlanetSchema.parse(mockPlanetsRaw[0]);
    const planets = [{ ...basePlanet, planet_id: 40009082, solar_system_id: 30000142, planet_type: 'temperate' as const }];
    const baseLayout = EsiPlanetLayoutSchema.parse(piLayoutRaw);
    const ecu1Expiry = new Date(now + 36 * 60 * 60 * 1000).toISOString(); // healthy > 24h
    const ecu2Expiry = new Date(now + 2 * 60 * 60 * 1000).toISOString(); // ending soon (2h)

    mockEsiService.industry.getPlanetLayout.mockResolvedValueOnce({
      status: 'Green',
      cached: false,
      data: {
        ...baseLayout,
        pins: [
          { ...baseLayout.pins[0]!, pin_id: 7001, expiry_time: ecu1Expiry },
          { ...baseLayout.pins[0]!, pin_id: 7002, expiry_time: ecu2Expiry },
          { ...baseLayout.pins[1]!, pin_id: 7003, contents: [{ type_id: 2867, amount: 10 }] },
        ],
        routes: [
          { route_id: 1, source_pin_id: 7001, destination_pin_id: 7003, content_type_id: 2268, quantity: 100 },
          { route_id: 2, source_pin_id: 7002, destination_pin_id: 7003, content_type_id: 2268, quantity: 100 },
        ],
      },
    });
    mockNameCache.resolveIdsToNames.mockResolvedValue({ 30000142: 'Jita', 40009082: 'Jita I' });

    await processPi('char-1', { status: 'Green', cached: false, data: planets }, mockEsiService, 'token', mockNameCache, mockPostMessage);

    const payload = mockPostMessage.mock.calls[0]?.[0]?.payload;
    expect(payload.status).toBe('Yellow');
    expect(payload.piContext.alerts).toContain('Jita - Jita I (temperate): Extraction Program Ending Soon (2h)');
  });
});


