import type {
  CharacterConfig,
  CharacterStatus,
  CharacterVisibility,
  StatusLight,
} from '../../schemas/storage';
import type { PilotSeverity, PilotSummary } from '../fleetSummary';
import { formatActivityName, MS_PER_DAY, MS_PER_HOUR } from '../formatters';
import { YELLOW_THRESHOLD_HOURS } from '../thresholds/core';
import type {
  IdleSlotAlertRow,
  IndustryJobRow,
  IndustrySkillBoard,
  PiColonyBoard,
  PiColonyRow,
  PiUrgencyBucket,
  SkillQueueRow,
} from '../fleetWorkbenchTypes';

const DEFAULT_VISIBILITY: CharacterVisibility = {
  trackSkills: true,
  trackPi: true,
  trackIndy: true,
  trackMail: true,
  trackWar: true,
};

const SEVERITY_RANK: Readonly<Record<PilotSeverity, number>> = {
  red: 0,
  yellow: 1,
  green: 2,
  offline: 3,
};

function getVisibility(config: CharacterConfig | undefined): CharacterVisibility {
  return config?.visibility ?? DEFAULT_VISIBILITY;
}

function lightToSeverity(light: StatusLight): PilotSeverity {
  if (light === 'Red') return 'red';
  if (light === 'Yellow') return 'yellow';
  if (light === 'Green') return 'green';
  return 'offline';
}

const URGENT_WINDOW_HOURS = 4;
const FOUR_HOURS_MS = URGENT_WINDOW_HOURS * MS_PER_HOUR;
const TWENTY_FOUR_HOURS_MS = MS_PER_DAY;
const YELLOW_THRESHOLD_MS = YELLOW_THRESHOLD_HOURS * MS_PER_HOUR;
const PERCENT_MAX = 100;

/* eslint-disable no-magic-numbers */
const PI_ROW_SORT_RANK = {
  redNull: 0,
  redTimed: 1,
  yellowNull: 2,
  yellowTimed: 3,
  greenTimed: 4,
  greenNull: 5,
  offline: 6,
} as const;
/* eslint-enable no-magic-numbers */

function getPiRowSortRank(row: PiColonyRow): number {
  if (row.status === 'Red') {
    return row.remainingMs === null ? PI_ROW_SORT_RANK.redNull : PI_ROW_SORT_RANK.redTimed;
  }
  if (row.status === 'Yellow') {
    return row.remainingMs === null ? PI_ROW_SORT_RANK.yellowNull : PI_ROW_SORT_RANK.yellowTimed;
  }
  if (row.status === 'Green') {
    return row.remainingMs === null ? PI_ROW_SORT_RANK.greenNull : PI_ROW_SORT_RANK.greenTimed;
  }
  return PI_ROW_SORT_RANK.offline;
}

export function buildPiColonyRows(
  pilots: readonly PilotSummary[],
  characters: Record<string, CharacterStatus>,
  configs: Record<string, CharacterConfig>,
  nowMs: number
): PiColonyBoard {
  const rows: PiColonyRow[] = [];
  let expired = 0;
  let under4h = 0;
  let under24h = 0;
  let healthy = 0;

  for (const pilot of pilots) {
    const status = characters[pilot.characterId];
    if (!status) continue;
    const config = configs[pilot.characterId];
    if (!getVisibility(config).trackPi) continue;

    const fallbackPlanetCounts = new Map<number, number>();
    for (const timer of status.piTimers ?? []) {
      const remainingMs = timer.expiresAt === null ? null : timer.expiresAt - nowMs;
      let bucket: PiUrgencyBucket = 'healthy';
      let computedStatus: StatusLight = 'Green';

      if (remainingMs === null) {
        if (timer.status === 'Green') {
          computedStatus = 'Green';
        } else if (timer.status === 'Yellow') {
          computedStatus = 'Yellow';
        } else {
          computedStatus = 'Red';
        }
      } else if (remainingMs <= 0 || timer.status === 'Red') {
        computedStatus = 'Red';
      } else if (remainingMs < YELLOW_THRESHOLD_MS || timer.status === 'Yellow') {
        computedStatus = 'Yellow';
      } else {
        computedStatus = 'Green';
      }

      if (computedStatus === 'Red') {
        bucket = 'expired';
        expired += 1;
      } else if (
        (remainingMs !== null && remainingMs <= FOUR_HOURS_MS) ||
        (remainingMs === null && computedStatus === 'Yellow')
      ) {
        bucket = 'under4h';
        under4h += 1;
      } else if (
        (remainingMs !== null && remainingMs <= TWENTY_FOUR_HOURS_MS) ||
        computedStatus === 'Yellow'
      ) {
        bucket = 'under24h';
        under24h += 1;
      } else {
        bucket = 'healthy';
        healthy += 1;
      }

      const depletionPct =
        remainingMs === null
          ? computedStatus === 'Red'
            ? 0
            : PERCENT_MAX
          : remainingMs <= 0
            ? 0
            : Math.min(PERCENT_MAX, Math.round((remainingMs / TWENTY_FOUR_HOURS_MS) * PERCENT_MAX));

      let rowId: string;
      if (timer.pinId !== undefined) {
        rowId = `${pilot.characterId}:pi:${timer.planetId}:${timer.pinId}`;
      } else {
        const count = fallbackPlanetCounts.get(timer.planetId) ?? 0;
        fallbackPlanetCounts.set(timer.planetId, count + 1);
        rowId =
          count === 0
            ? `${pilot.characterId}:pi:${timer.planetId}`
            : `${pilot.characterId}:pi:${timer.planetId}:${count}`;
      }

      rows.push({
        id: rowId,
        characterId: pilot.characterId,
        displayName: pilot.displayName,
        roleTag: config?.roleTag,
        planetId: timer.planetId,
        planetName: timer.planetName,
        systemName: timer.systemName,
        planetType: timer.planetType,
        expiresAt: timer.expiresAt,
        remainingMs,
        status: computedStatus,
        bucket,
        depletionPct,
      });
    }
  }

  rows.sort((a, b) => {
    const rankDiff = getPiRowSortRank(a) - getPiRowSortRank(b);
    if (rankDiff !== 0) return rankDiff;
    if (a.remainingMs !== null && b.remainingMs !== null && a.remainingMs !== b.remainingMs) {
      return a.remainingMs - b.remainingMs;
    }
    return a.displayName.localeCompare(b.displayName);
  });

  return {
    rows,
    totals: { total: rows.length, expired, under4h, under24h, healthy },
  };
}

export function buildIndustrySkillRows(
  pilots: readonly PilotSummary[],
  characters: Record<string, CharacterStatus>,
  configs: Record<string, CharacterConfig>,
  nowMs: number
): IndustrySkillBoard {
  const jobs: IndustryJobRow[] = [];
  const idleSlotAlerts: IdleSlotAlertRow[] = [];
  const skillQueues: SkillQueueRow[] = [];
  let readyOrDueJobs = 0;
  let pausedQueues = 0;
  let totalSpPerHour = 0;

  for (const pilot of pilots) {
    const status = characters[pilot.characterId];
    if (!status) continue;
    const config = configs[pilot.characterId];
    const visibility = getVisibility(config);

    if (visibility.trackIndy) {
      for (const job of status.indyTimers ?? []) {
        const remainingMs = job.endAt - nowMs;
        let computedStatus: StatusLight = 'Green';
        if (job.jobStatus === 'ready' || job.jobStatus === 'paused' || remainingMs <= 0) {
          computedStatus = 'Red';
          readyOrDueJobs += 1;
        } else if (remainingMs < YELLOW_THRESHOLD_MS) {
          computedStatus = 'Yellow';
        }
        jobs.push({
          id: `${pilot.characterId}:indy:${job.jobId}`,
          characterId: pilot.characterId,
          displayName: pilot.displayName,
          roleTag: config?.roleTag,
          jobId: job.jobId,
          activityId: job.activityId,
          activityName: formatActivityName(job.activityId),
          blueprintName: job.blueprintName,
          locationName: job.locationName,
          runs: job.runs,
          endAt: job.endAt,
          remainingMs,
          jobStatus: job.jobStatus,
          status: computedStatus,
        });
      }

      if (status.industry === 'Red') {
        const slotAlert = status.indyContext?.alerts.find(
          (msg) => msg.toLowerCase().includes('empty') || msg.toLowerCase().includes('slot')
        );
        if (slotAlert) {
          idleSlotAlerts.push({
            characterId: pilot.characterId,
            displayName: pilot.displayName,
            roleTag: config?.roleTag,
            message: slotAlert,
          });
        }
      }
    }

    if (visibility.trackSkills) {
      const activeFinish = status.activeSkillFinishAt ?? status.skillsContext?.activeSkillFinishAt ?? null;
      const queueFinish = status.queueFinishAt ?? status.skillsContext?.queueFinishAt ?? null;
      const ratePerHour = status.spContext?.ratePerHour ?? 0;
      totalSpPerHour += ratePerHour;
      if (status.skills === 'Red') pausedQueues += 1;

      skillQueues.push({
        characterId: pilot.characterId,
        displayName: pilot.displayName,
        roleTag: config?.roleTag,
        status: status.skills,
        activeSkill: status.skillsContext?.activeSkill || 'None',
        activeSkillFinishAt: activeFinish,
        queueFinishAt: queueFinish,
        remainingMs: activeFinish !== null ? activeFinish - nowMs : null,
        queuePreview: (status.skillsContext?.queue ?? []).filter(
          (line) => !line.startsWith('Total Queue:')
        ),
        totalSp: status.totalSp ?? 0,
        unallocatedSp: status.unallocatedSp ?? 0,
        ratePerHour,
      });
    }
  }

  jobs.sort((a, b) => a.remainingMs - b.remainingMs);
  skillQueues.sort((a, b) => {
    const aRank = SEVERITY_RANK[lightToSeverity(a.status)];
    const bRank = SEVERITY_RANK[lightToSeverity(b.status)];
    if (aRank !== bRank) return aRank - bRank;
    return a.displayName.localeCompare(b.displayName);
  });

  return {
    jobs,
    idleSlotAlerts,
    skillQueues,
    totals: {
      activeJobs: jobs.length,
      readyOrDueJobs,
      idleSlotPilots: idleSlotAlerts.length,
      pausedQueues,
      totalSpPerHour,
    },
  };
}

export function calculateFleetTotalSp(characters: Record<string, CharacterStatus>): number {
  let total = 0;
  for (const status of Object.values(characters)) {
    if (typeof status.totalSp === 'number' && Number.isFinite(status.totalSp) && status.totalSp > 0) {
      total += status.totalSp;
    }
  }
  return total;
}
