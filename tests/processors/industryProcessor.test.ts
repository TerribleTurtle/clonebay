import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { z } from 'zod';
import { processIndustry } from '../../src/workers/processors/industryProcessor';
import { EsiIndustryJobSchema, type EsiIndustryJob, EsiCharacterSkillsResponseSchema } from '../../src/schemas/esi';
import mockIndustryJobsRaw from '../fixtures/mockIndustryJobs.json';
import characterSkillsRaw from '../fixtures/character_skills.json';

describe('industryProcessor', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let mockPostMessage: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let mockNameCache: any;

  beforeEach(() => {
    mockPostMessage = vi.fn();
    mockNameCache = { resolveIdsToNames: vi.fn().mockResolvedValue({}) };
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllTimers();
  });

  it('should post Green status when all jobs are running and > 12 hours remaining, and slots not empty', async () => {
    const now = new Date('2026-06-03T10:00:00Z').getTime();
    vi.setSystemTime(now);

    const baseJob = EsiIndustryJobSchema.parse(mockIndustryJobsRaw[0]);
    const charSkills = EsiCharacterSkillsResponseSchema.parse(characterSkillsRaw);
    
    // The default charSkills has no mass production, so maxJobs = 1
    const mockJobs: EsiIndustryJob[] = [
      {
        ...baseJob,
        status: 'active',
        start_date: new Date(now - 100000).toISOString(),
        end_date: new Date(now + 24 * 60 * 60 * 1000).toISOString(), // > 12 hours
      }
    ];

    const validJobs = z.array(EsiIndustryJobSchema).parse(mockJobs);

    await processIndustry('char-1', { status: 'Green', cached: false, data: validJobs }, { status: 'Green', cached: false, data: charSkills }, mockNameCache, mockPostMessage);

    expect(mockPostMessage).toHaveBeenCalledWith({
      type: 'ESI_DATA_UPDATE',
      payload: expect.objectContaining({ characterId: 'char-1', dataType: 'industry', status: 'Green', data: validJobs })
    });
  });

  it('should post Yellow status when a job is finishing < 12 hours', async () => {
    const now = new Date('2026-06-03T10:00:00Z').getTime();
    vi.setSystemTime(now);

    const baseJob = EsiIndustryJobSchema.parse(mockIndustryJobsRaw[0]);
    const charSkills = EsiCharacterSkillsResponseSchema.parse(characterSkillsRaw);

    const mockJobs: EsiIndustryJob[] = [
      {
        ...baseJob,
        status: 'active',
        start_date: new Date(now - 100000).toISOString(),
        end_date: new Date(now + 10 * 60 * 60 * 1000).toISOString(), // 10 hours
      }
    ];
    const validJobs = z.array(EsiIndustryJobSchema).parse(mockJobs);

    await processIndustry('char-1', { status: 'Green', cached: false, data: validJobs }, { status: 'Green', cached: false, data: charSkills }, mockNameCache, mockPostMessage);

    expect(mockPostMessage).toHaveBeenCalledWith({
      type: 'ESI_DATA_UPDATE',
      payload: expect.objectContaining({ characterId: 'char-1', dataType: 'industry', status: 'Yellow', data: validJobs })
    });
  });

  it('should post Red status when an available slot is Empty', async () => {
    const now = new Date('2026-06-03T10:00:00Z').getTime();
    vi.setSystemTime(now);

    const charSkills = EsiCharacterSkillsResponseSchema.parse(characterSkillsRaw);

    // 0 jobs but maxJobs is 1, so an available slot is Empty
    const mockJobs: EsiIndustryJob[] = [];
    const validJobs = z.array(EsiIndustryJobSchema).parse(mockJobs);

    await processIndustry('char-1', { status: 'Green', cached: false, data: validJobs }, { status: 'Green', cached: false, data: charSkills }, mockNameCache, mockPostMessage);

    expect(mockPostMessage).toHaveBeenCalledWith({
      type: 'ESI_DATA_UPDATE',
      payload: expect.objectContaining({ characterId: 'char-1', dataType: 'industry', status: 'Red', data: validJobs })
    });
  });

  it('should post Red status when a job is ready to deliver (Exact Zero Boundary)', async () => {
    const now = new Date('2026-06-03T10:00:00Z').getTime();
    vi.setSystemTime(now);

    const baseJob = EsiIndustryJobSchema.parse(mockIndustryJobsRaw[0]);
    const charSkills = EsiCharacterSkillsResponseSchema.parse(characterSkillsRaw);

    const mockJobs: EsiIndustryJob[] = [
      {
        ...baseJob,
        status: 'active', 
        start_date: new Date(now - 100000).toISOString(),
        end_date: new Date(now).toISOString(), // Exact Zero Boundary
      }
    ];
    const validJobs = z.array(EsiIndustryJobSchema).parse(mockJobs);

    await processIndustry('char-1', { status: 'Green', cached: false, data: validJobs }, { status: 'Green', cached: false, data: charSkills }, mockNameCache, mockPostMessage);

    expect(mockPostMessage).toHaveBeenCalledWith({
      type: 'ESI_DATA_UPDATE',
      payload: expect.objectContaining({ characterId: 'char-1', dataType: 'industry', status: 'Red', data: validJobs })
    });
  });

  it('should post Offline status when ESI is offline', async () => {
    await processIndustry('char-1', { status: 'Offline', cached: false, data: null }, null, mockNameCache, mockPostMessage);

    expect(mockPostMessage).toHaveBeenCalledWith({
      type: 'ESI_DATA_UPDATE',
      payload: expect.objectContaining({ characterId: 'char-1', dataType: 'industry', status: 'Offline', data: null })
    });
  });

  it('should post Red status when an error is thrown', async () => {
    // Explicitly throw an error to hit the outer catch block
    mockNameCache.resolveIdsToNames.mockRejectedValue(new Error('Test error'));

    const baseJob = EsiIndustryJobSchema.parse(mockIndustryJobsRaw[0]);
    const charSkills = EsiCharacterSkillsResponseSchema.parse(characterSkillsRaw);
    const mockJobs: EsiIndustryJob[] = [{ ...baseJob }];
    const validJobs = z.array(EsiIndustryJobSchema).parse(mockJobs);

    await expect(processIndustry('char-1', { status: 'Green', cached: false, data: validJobs }, { status: 'Green', cached: false, data: charSkills }, mockNameCache, mockPostMessage)).rejects.toThrow('Test error');

    expect(mockPostMessage).toHaveBeenCalledWith({
      type: 'ESI_DATA_UPDATE',
      payload: expect.objectContaining({ characterId: 'char-1', dataType: 'industry', status: 'Red', data: null })
    });
  });

  it('emits sorted epoch-ms indyTimers across all industry activities (manufacturing, research, reactions)', async () => {
    const now = new Date('2026-06-03T10:00:00Z').getTime();
    vi.setSystemTime(now);

    const baseJob = EsiIndustryJobSchema.parse(mockIndustryJobsRaw[0]);
    const charSkills = EsiCharacterSkillsResponseSchema.parse(characterSkillsRaw);
    const reactionEnd = now + 4 * 60 * 60 * 1000;
    const researchEnd = now + 18 * 60 * 60 * 1000;
    const mfgEnd = now + 24 * 60 * 60 * 1000;

    mockNameCache.resolveIdsToNames.mockResolvedValue({
      [baseJob.blueprint_type_id]: 'Rifter Blueprint',
      46166: 'Carbon Polymers Reaction Formula',
      60003760: 'Jita IV - Moon 4',
    });

    const mockJobs: EsiIndustryJob[] = [
      {
        ...baseJob,
        job_id: 201,
        activity_id: 1,
        status: 'active',
        station_id: 60003760,
        facility_id: 60003760,
        start_date: new Date(now - 100000).toISOString(),
        end_date: new Date(mfgEnd).toISOString(),
      },
      {
        ...baseJob,
        job_id: 202,
        activity_id: 9,
        blueprint_type_id: 46166,
        status: 'active',
        station_id: 60003760,
        facility_id: 60003760,
        start_date: new Date(now - 100000).toISOString(),
        end_date: new Date(reactionEnd).toISOString(),
      },
      {
        ...baseJob,
        job_id: 203,
        activity_id: 3,
        status: 'active',
        station_id: 60003760,
        facility_id: 60003760,
        start_date: new Date(now - 100000).toISOString(),
        end_date: new Date(researchEnd).toISOString(),
      },
    ];
    const validJobs = z.array(EsiIndustryJobSchema).parse(mockJobs);

    await processIndustry(
      'char-1',
      { status: 'Green', cached: false, data: validJobs },
      { status: 'Green', cached: false, data: charSkills },
      mockNameCache,
      mockPostMessage
    );

    expect(mockPostMessage).toHaveBeenCalledWith({
      type: 'ESI_DATA_UPDATE',
      payload: expect.objectContaining({
        characterId: 'char-1',
        dataType: 'industry',
        status: 'Yellow',
        indyTimers: [
          expect.objectContaining({
            jobId: 202,
            activityId: 9,
            blueprintName: 'Carbon Polymers Reaction Formula',
            locationName: 'Jita IV - Moon 4',
            endAt: reactionEnd,
            status: 'Yellow',
          }),
          expect.objectContaining({
            jobId: 203,
            activityId: 3,
            endAt: researchEnd,
            status: 'Green',
          }),
          expect.objectContaining({
            jobId: 201,
            activityId: 1,
            blueprintName: 'Rifter Blueprint',
            endAt: mfgEnd,
            status: 'Green',
          }),
        ],
      }),
    });
  });

  it('uses Mass Production (3387) and Adv. Mass Production (24625) and ignores 3388/24630', async () => {
    const now = new Date('2026-06-03T10:00:00Z').getTime();
    vi.setSystemTime(now);

    const baseJob = EsiIndustryJobSchema.parse(mockIndustryJobsRaw[0]);
    const charSkills = EsiCharacterSkillsResponseSchema.parse({
      ...characterSkillsRaw,
      skills: [
        ...characterSkillsRaw.skills,
        { skill_id: 3388, active_skill_level: 5, trained_skill_level: 5, skillpoints_in_skill: 256000 },
        { skill_id: 24630, active_skill_level: 5, trained_skill_level: 5, skillpoints_in_skill: 1280000 },
      ],
    });
    const activeJob: EsiIndustryJob = {
      ...baseJob,
      status: 'active',
      start_date: new Date(now - 100000).toISOString(),
      end_date: new Date(now + 24 * 60 * 60 * 1000).toISOString(),
    };

    // Without 3387/24625, maxJobs === 1 -> 1 active manufacturing job is Green
    await processIndustry('char-1', { status: 'Green', cached: false, data: [activeJob] }, { status: 'Green', cached: false, data: charSkills }, mockNameCache, mockPostMessage);
    expect(mockPostMessage).toHaveBeenLastCalledWith({
      type: 'ESI_DATA_UPDATE',
      payload: expect.objectContaining({
        status: 'Green',
        indyContext: { alerts: ['1 / 1 Manufacturing Jobs Active'] },
      }),
    });

    // With 3387 level 2 and 24625 level 1, maxJobs === 4 -> 1 active job leaves 3 Empty Slots (Red)
    const charSkillsWithMassProd = EsiCharacterSkillsResponseSchema.parse({
      ...characterSkillsRaw,
      skills: [
        ...characterSkillsRaw.skills,
        { skill_id: 3387, active_skill_level: 2, trained_skill_level: 2, skillpoints_in_skill: 1415 },
        { skill_id: 24625, active_skill_level: 1, trained_skill_level: 1, skillpoints_in_skill: 250 },
      ],
    });
    await processIndustry('char-1', { status: 'Green', cached: false, data: [activeJob] }, { status: 'Green', cached: false, data: charSkillsWithMassProd }, mockNameCache, mockPostMessage);
    expect(mockPostMessage).toHaveBeenLastCalledWith({
      type: 'ESI_DATA_UPDATE',
      payload: expect.objectContaining({
        status: 'Red',
        indyContext: { alerts: ['Empty Slot', 'Empty Slot', 'Empty Slot'] },
      }),
    });
  });

  it('escalates status for ready/paused Reaction/Science jobs and excludes delivered jobs from nominal summary', async () => {
    const now = new Date('2026-06-03T10:00:00Z').getTime();
    vi.setSystemTime(now);

    const baseJob = EsiIndustryJobSchema.parse(mockIndustryJobsRaw[0]);
    const charSkills = EsiCharacterSkillsResponseSchema.parse(characterSkillsRaw);
    const activeMfg: EsiIndustryJob = {
      ...baseJob,
      job_id: 301,
      activity_id: 1,
      status: 'active',
      start_date: new Date(now - 100000).toISOString(),
      end_date: new Date(now + 24 * 60 * 60 * 1000).toISOString(),
    };
    const deliveredMfg: EsiIndustryJob = {
      ...baseJob,
      job_id: 302,
      activity_id: 1,
      status: 'delivered',
      start_date: new Date(now - 500000).toISOString(),
      end_date: new Date(now - 100000).toISOString(),
    };

    // Delivered manufacturing job must not inflate nominal count ("1 / 1", not "2 / 1")
    await processIndustry('char-1', { status: 'Green', cached: false, data: [activeMfg, deliveredMfg] }, { status: 'Green', cached: false, data: charSkills }, mockNameCache, mockPostMessage);
    expect(mockPostMessage).toHaveBeenLastCalledWith({
      type: 'ESI_DATA_UPDATE',
      payload: expect.objectContaining({
        status: 'Green',
        indyContext: { alerts: ['1 / 1 Manufacturing Jobs Active'] },
      }),
    });

    // Ready reaction job (activity_id 11) must escalate top-level status to Red
    const readyReaction: EsiIndustryJob = {
      ...baseJob,
      job_id: 303,
      activity_id: 11,
      status: 'ready',
      start_date: new Date(now - 500000).toISOString(),
      end_date: new Date(now - 1000).toISOString(),
    };
    await processIndustry('char-1', { status: 'Green', cached: false, data: [activeMfg, readyReaction] }, { status: 'Green', cached: false, data: charSkills }, mockNameCache, mockPostMessage);
    expect(mockPostMessage).toHaveBeenLastCalledWith({
      type: 'ESI_DATA_UPDATE',
      payload: expect.objectContaining({
        status: 'Red',
        indyContext: { alerts: [expect.stringContaining('Job Finished')] },
      }),
    });
  });
});


