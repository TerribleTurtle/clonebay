import {
  calculateIndustryStatus,
  MS_IN_HOUR,
  YELLOW_THRESHOLD_HOURS,
} from '../../utils/thresholds';
import type { EsiIndustryJob, EsiCharacterSkillsResponse } from '../../schemas/esi';
import type { IndyTimerEntry, StatusLight } from '../../schemas/storage';
import type { EsiResponse } from '../../services/esi/esiClient';
import { logger } from '../../utils/logger';

const SKILL_ID_MASS_PRODUCTION = 3388;
const SKILL_ID_ADVANCED_MASS_PRODUCTION = 24630;
const TRACKED_JOB_STATUSES = new Set(['active', 'paused', 'ready']);

function buildIndyTimers(
  jobs: EsiIndustryJob[],
  resolvedNames: Record<number, string>,
  now: number
): IndyTimerEntry[] {
  const yellowThresholdMs = YELLOW_THRESHOLD_HOURS * MS_IN_HOUR;
  const timers: IndyTimerEntry[] = [];

  for (const job of jobs) {
    if (!TRACKED_JOB_STATUSES.has(job.status)) continue;
    const endAt = new Date(job.end_date).getTime();
    if (!Number.isFinite(endAt)) continue;

    let timerStatus: StatusLight = 'Green';
    if (job.status === 'ready' || job.status === 'paused' || endAt <= now) {
      timerStatus = 'Red';
    } else if (endAt - now < yellowThresholdMs) {
      timerStatus = 'Yellow';
    }

    const locationId = job.facility_id || job.station_id;
    const locationName = locationId
      ? resolvedNames[locationId] || `Location ${locationId}`
      : undefined;

    timers.push({
      jobId: job.job_id,
      activityId: job.activity_id,
      blueprintName: resolvedNames[job.blueprint_type_id] || `Blueprint ${job.blueprint_type_id}`,
      ...(locationName !== undefined ? { locationName } : {}),
      runs: job.runs,
      endAt,
      jobStatus: job.status,
      status: timerStatus,
    });
  }

  return timers.sort((a, b) => a.endAt - b.endAt);
}

export async function processIndustry(
  charId: string, 
  industryResult: EsiResponse<EsiIndustryJob[]> | null, 
  charSkillsResult: EsiResponse<EsiCharacterSkillsResponse> | null,
  nameCache: import('../../services/NameCacheService').NameCacheService,
  postMessage: (msg: unknown) => void
) {
  try {
    if (industryResult && industryResult.data && charSkillsResult && charSkillsResult.data) {
      const now = Date.now();
      const skills = charSkillsResult.data.skills;
      const { massProd, advMassProd } = skills.reduce((acc, s) => {
        if (s.skill_id === SKILL_ID_MASS_PRODUCTION) acc.massProd = s.active_skill_level;
        if (s.skill_id === SKILL_ID_ADVANCED_MASS_PRODUCTION) acc.advMassProd = s.active_skill_level;
        return acc;
      }, { massProd: 0, advMassProd: 0 });
      const maxJobs = 1 + massProd + advMassProd;

      const manufacturingJobs = industryResult.data.filter(job => job.activity_id === 1);
      const { status, alerts } = calculateIndustryStatus(manufacturingJobs, maxJobs, now);
      const trackedJobs = industryResult.data.filter(job => TRACKED_JOB_STATUSES.has(job.status));

      const idsToResolve = Array.from(
        new Set([
          ...alerts.flatMap((a) =>
            a.type === 'job' ? [a.blueprintId, a.facilityId, a.stationId] : []
          ),
          ...trackedJobs.flatMap((job) => [job.blueprint_type_id, job.facility_id, job.station_id]),
        ].filter((id): id is number => id !== undefined && id > 0))
      );
      const resolvedNames =
        idsToResolve.length > 0 ? await nameCache.resolveIdsToNames(idsToResolve) : {};

      const indyTimers = buildIndyTimers(trackedJobs, resolvedNames, now);
      const indyContext: { alerts: string[] } = { alerts: [] };
      if (alerts.length > 0) {
        indyContext.alerts = alerts.map(a => {
          if (a.type === 'slot') return a.message; 
          const bpName = resolvedNames[a.blueprintId] || `Blueprint ${a.blueprintId}`;
          const locationId = a.facilityId || a.stationId;
          const locName = locationId ? (resolvedNames[locationId] || `Location ${locationId}`) : '';
          return locName ? `${locName} - ${bpName}: ${a.message}` : `${bpName}: ${a.message}`;
        });
      } else {
        indyContext.alerts.push(`${manufacturingJobs.length} / ${maxJobs} Manufacturing Jobs Active`);
      }

      postMessage({
        type: 'ESI_DATA_UPDATE',
        payload: {
          characterId: charId,
          dataType: 'industry',
          status,
          data: industryResult.data,
          indyContext,
          indyTimers,
        }
      });
    } else if (industryResult?.status === 'Offline') {
      postMessage({
        type: 'ESI_DATA_UPDATE',
        payload: { characterId: charId, dataType: 'industry', status: 'Offline', data: null }
      });
    } else {
      postMessage({
        type: 'ESI_DATA_UPDATE',
        payload: { characterId: charId, dataType: 'industry', status: 'Red', data: null }
      });
    }
   
  } catch (error) {
    logger.error(`ESI Worker: Error calculating industry status for ${charId}`, error);
    postMessage({ type: 'ESI_DATA_UPDATE', payload: { characterId: charId, dataType: 'industry', status: 'Red', data: null } });
    throw error;
  }
}
