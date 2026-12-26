import {
  calculateIndustryStatus,
  MS_IN_HOUR,
  YELLOW_THRESHOLD_HOURS,
  type IndustryAlert,
} from '../../utils/thresholds';
import type { EsiIndustryJob, EsiCharacterSkillsResponse } from '../../schemas/esi';
import type { IndyTimerEntry, StatusLight } from '../../schemas/storage';
import { getAdjustedNow, type EsiResponse } from '../../services/esi/esiClient';
import { logger } from '../../utils/logger';

const SKILL_ID_MASS_PRODUCTION = 3387;
const SKILL_ID_ADVANCED_MASS_PRODUCTION = 24625;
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

function evaluateNonManufacturingJobs(
  nonMfgJobs: EsiIndustryJob[],
  initialStatus: StatusLight,
  now: number
): { status: StatusLight; alerts: IndustryAlert[] } {
  const yellowThresholdMs = YELLOW_THRESHOLD_HOURS * MS_IN_HOUR;
  const alerts: IndustryAlert[] = [];
  let status: StatusLight = initialStatus;

  for (const job of nonMfgJobs) {
    const alertBase = {
      type: 'job' as const,
      facilityId: job.facility_id,
      stationId: job.station_id,
      blueprintId: job.blueprint_type_id,
    };

    if (job.status === 'ready') {
      alerts.push({ ...alertBase, message: 'Job Finished' });
      status = 'Red';
    } else if (job.status === 'paused') {
      alerts.push({ ...alertBase, message: 'Job Paused' });
      status = 'Red';
    } else {
      const endTime = new Date(job.end_date).getTime();
      if (!Number.isFinite(endTime) || endTime <= now) {
        alerts.push({ ...alertBase, message: 'Job Finished' });
        status = 'Red';
      } else if (endTime - now < yellowThresholdMs) {
        alerts.push({ ...alertBase, message: 'Job Completing Soon' });
        if (status === 'Green') status = 'Yellow';
      }
    }
  }

  return { status, alerts };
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
      const now = getAdjustedNow();
      const skills = charSkillsResult.data.skills;
      const { massProd, advMassProd } = skills.reduce((acc, s) => {
        if (s.skill_id === SKILL_ID_MASS_PRODUCTION) acc.massProd = s.active_skill_level;
        if (s.skill_id === SKILL_ID_ADVANCED_MASS_PRODUCTION) acc.advMassProd = s.active_skill_level;
        return acc;
      }, { massProd: 0, advMassProd: 0 });
      const maxJobs = 1 + massProd + advMassProd;

      const manufacturingJobs = industryResult.data.filter(job => job.activity_id === 1);
      const trackedJobs = industryResult.data.filter(job => TRACKED_JOB_STATUSES.has(job.status));
      const activeManufacturingJobs = manufacturingJobs.filter(job => TRACKED_JOB_STATUSES.has(job.status));
      const nonManufacturingTrackedJobs = trackedJobs.filter(job => job.activity_id !== 1);

      const mfgEval = calculateIndustryStatus(manufacturingJobs, maxJobs, now);
      const nonMfgEval = evaluateNonManufacturingJobs(nonManufacturingTrackedJobs, mfgEval.status, now);
      const status = nonMfgEval.status;
      const alerts: IndustryAlert[] = [...mfgEval.alerts, ...nonMfgEval.alerts];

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
        indyContext.alerts.push(`${activeManufacturingJobs.length} / ${maxJobs} Manufacturing Jobs Active`);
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
