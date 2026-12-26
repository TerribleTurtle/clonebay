import type {
  CharacterConfig,
  CharacterStatus,
  CharacterVisibility,
  StatusLight,
} from '../../schemas/storage';
import type { PilotSummary } from '../fleetSummary';
import { formatActivityName, formatCompactIsk, MS_PER_DAY, MS_PER_HOUR } from '../formatters';
import type { ActionQueueBucket, ActionQueueGroups, ActionQueueItem } from '../fleetWorkbenchTypes';

const URGENT_WINDOW_HOURS = 4;
const FOUR_HOURS_MS = URGENT_WINDOW_HOURS * MS_PER_HOUR;
const TWENTY_FOUR_HOURS_MS = MS_PER_DAY;

export const DEFAULT_VISIBILITY: CharacterVisibility = {
  trackSkills: true,
  trackPi: true,
  trackIndy: true,
  trackMail: true,
  trackWar: true,
};

export const SEVERITY_RANK: Readonly<Record<'red' | 'yellow' | 'green' | 'offline', number>> = {
  red: 0,
  yellow: 1,
  green: 2,
  offline: 3,
};

export function getVisibility(config: CharacterConfig | undefined): CharacterVisibility {
  return config?.visibility ?? DEFAULT_VISIBILITY;
}

export function lightToSeverity(light: StatusLight): 'red' | 'yellow' | 'green' {
  if (light === 'Red') return 'red';
  if (light === 'Yellow') return 'yellow';
  return 'green';
}

function classifyTimerBucket(expiresAt: number | null, nowMs: number): ActionQueueBucket {
  if (expiresAt === null || expiresAt <= nowMs) return 'dueNow';
  const remaining = expiresAt - nowMs;
  if (remaining <= FOUR_HOURS_MS) return 'under4h';
  if (remaining <= TWENTY_FOUR_HOURS_MS) return 'under24h';
  return 'later';
}

function sortActionItems(items: ActionQueueItem[]): ActionQueueItem[] {
  return items.sort((a, b) => {
    const sevDiff = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
    if (sevDiff !== 0) return sevDiff;
    if (a.expiresAt !== null && b.expiresAt !== null && a.expiresAt !== b.expiresAt) {
      return a.expiresAt - b.expiresAt;
    }
    if (a.expiresAt !== null && b.expiresAt === null) return -1;
    if (a.expiresAt === null && b.expiresAt !== null) return 1;
    return a.displayName.localeCompare(b.displayName);
  });
}

export function buildActionQueue(
  pilots: readonly PilotSummary[],
  characters: Record<string, CharacterStatus>,
  configs: Record<string, CharacterConfig>,
  nowMs: number
): ActionQueueGroups {
  const buckets: Record<ActionQueueBucket, ActionQueueItem[]> = {
    dueNow: [],
    under4h: [],
    under24h: [],
    later: [],
  };

  for (const pilot of pilots) {
    const status = characters[pilot.characterId];
    if (!status) continue;
    const config = configs[pilot.characterId];
    const visibility = getVisibility(config);
    const roleTag = config?.roleTag;
    let addedUrgent = false;

    const addItem = (item: Omit<ActionQueueItem, 'characterId' | 'displayName' | 'roleTag'>) => {
      buckets[item.bucket].push({
        characterId: pilot.characterId,
        displayName: pilot.displayName,
        roleTag,
        ...item,
      });
      if (item.bucket !== 'later') addedUrgent = true;
    };

    if (status.authExpired) {
      addItem({
        id: `${pilot.characterId}:auth`,
        domain: 'AUTH',
        severity: 'red',
        headline: 'OAuth session expired',
        detail: 'Re-authorize pilot via EVE SSO to resume telemetry',
        expiresAt: nowMs,
        bucket: 'dueNow',
      });
    }

    if (visibility.trackPi) {
      let hasRedPi = false;
      for (const timer of status.piTimers ?? []) {
        const bucket = classifyTimerBucket(timer.expiresAt, nowMs);
        if (bucket === 'later') continue;
        const severity =
          bucket === 'dueNow' ? 'red' : bucket === 'under4h' ? 'yellow' : lightToSeverity(timer.status);
        if (severity === 'red') hasRedPi = true;
        addItem({
          id: `${pilot.characterId}:pi:${timer.planetId}`,
          domain: 'PI',
          severity,
          headline: `PI Extractor (${timer.planetName})`,
          detail: `${timer.systemName}${timer.planetType ? ` · ${timer.planetType}` : ''}`,
          expiresAt: timer.expiresAt,
          bucket,
        });
      }
      if (status.pi === 'Red' && !hasRedPi) {
        addItem({
          id: `${pilot.characterId}:pi:alert`,
          domain: 'PI',
          severity: 'red',
          headline: 'PI attention required',
          detail: status.piContext?.alerts[0] || 'Extractor stopped or storage full',
          expiresAt: null,
          bucket: 'dueNow',
        });
      } else if (status.pi === 'Yellow' && !buckets.under4h.some((i) => i.characterId === pilot.characterId && i.domain === 'PI') && !buckets.under24h.some((i) => i.characterId === pilot.characterId && i.domain === 'PI')) {
        addItem({
          id: `${pilot.characterId}:pi:warn`,
          domain: 'PI',
          severity: 'yellow',
          headline: 'PI warning active',
          detail: status.piContext?.alerts[0] || 'Storage almost full or extractor expiring soon',
          expiresAt: null,
          bucket: 'under24h',
        });
      }
    }

    if (visibility.trackIndy) {
      let hasRedIndy = false;
      for (const job of status.indyTimers ?? []) {
        const isImmediate =
          job.jobStatus === 'ready' || job.jobStatus === 'paused' || job.endAt <= nowMs;
        const bucket: ActionQueueBucket = isImmediate ? 'dueNow' : classifyTimerBucket(job.endAt, nowMs);
        if (bucket === 'later') continue;
        const severity =
          bucket === 'dueNow' ? 'red' : bucket === 'under4h' ? 'yellow' : lightToSeverity(job.status);
        if (severity === 'red') hasRedIndy = true;
        addItem({
          id: `${pilot.characterId}:indy:${job.jobId}`,
          domain: 'INDY',
          severity,
          headline: `${job.blueprintName} (${job.runs}x)`,
          detail: `${formatActivityName(job.activityId)}${job.locationName ? ` · ${job.locationName}` : ''}`,
          expiresAt: job.endAt,
          bucket,
        });
      }
      if (status.industry === 'Red' && !hasRedIndy) {
        addItem({
          id: `${pilot.characterId}:indy:slots`,
          domain: 'INDY',
          severity: 'red',
          headline: 'Industry slots idle',
          detail: status.indyContext?.alerts[0] || 'Manufacturing slots available',
          expiresAt: null,
          bucket: 'dueNow',
        });
      }
    }

    if (visibility.trackSkills) {
      const skillFinish = status.activeSkillFinishAt ?? status.skillsContext?.activeSkillFinishAt ?? null;
      if (status.skills === 'Red') {
        addItem({
          id: `${pilot.characterId}:skill:red`,
          domain: 'SKILL',
          severity: 'red',
          headline: status.skillsContext?.activeSkill === 'None' ? 'Skill queue empty' : 'Skill queue under 24h',
          detail: status.skillsContext?.queue[0] || 'Queue needs training items',
          expiresAt: skillFinish,
          bucket: 'dueNow',
        });
      } else if (skillFinish !== null) {
        const bucket = classifyTimerBucket(skillFinish, nowMs);
        if (bucket !== 'later') {
          addItem({
            id: `${pilot.characterId}:skill:active`,
            domain: 'SKILL',
            severity: bucket === 'dueNow' ? 'red' : lightToSeverity(status.skills),
            headline: status.skillsContext?.activeSkill || 'Active skill completing',
            detail: 'Active training timer',
            expiresAt: skillFinish,
            bucket,
          });
        } else if (status.skills === 'Yellow') {
          addItem({
            id: `${pilot.characterId}:skill:warn`,
            domain: 'SKILL',
            severity: 'yellow',
            headline: 'Skill queue under 3 days',
            detail: status.skillsContext?.activeSkill || 'Top up skill queue soon',
            expiresAt: status.queueFinishAt ?? status.skillsContext?.queueFinishAt ?? null,
            bucket: 'under24h',
          });
        }
      } else if (status.skills === 'Yellow') {
        addItem({
          id: `${pilot.characterId}:skill:warn`,
          domain: 'SKILL',
          severity: 'yellow',
          headline: 'Skill queue under 3 days',
          detail: status.skillsContext?.activeSkill || 'Top up skill queue soon',
          expiresAt: status.queueFinishAt ?? status.skillsContext?.queueFinishAt ?? null,
          bucket: 'under24h',
        });
      }
    }

    if (pilot.walletStatus === 'Red' || pilot.walletStatus === 'Yellow') {
      const isRed = pilot.walletStatus === 'Red';
      addItem({
        id: `${pilot.characterId}:wallet`,
        domain: 'WALLET',
        severity: isRed ? 'red' : 'yellow',
        headline: isRed ? 'Wallet below red floor' : 'Wallet below yellow threshold',
        detail: `${formatCompactIsk(pilot.isk)} ISK available`,
        expiresAt: null,
        bucket: isRed ? 'dueNow' : 'under24h',
      });
    }

    if (visibility.trackWar !== false && (status.warStatus === 'Red' || status.warStatus === 'Yellow')) {
      const isRed = status.warStatus === 'Red';
      addItem({
        id: `${pilot.characterId}:war`,
        domain: 'WAR',
        severity: isRed ? 'red' : 'yellow',
        headline: 'Active war notice',
        detail: status.warContext?.alerts[0] || 'Corporation hostility alert',
        expiresAt: null,
        bucket: isRed ? 'dueNow' : 'under24h',
      });
    }

    if (visibility.trackMail && status.mailStatus === 'Red') {
      addItem({
        id: `${pilot.characterId}:mail`,
        domain: 'MAIL',
        severity: 'red',
        headline: 'Unread EVE mail',
        detail: status.mailContext?.unreadSubjects[0] || 'Unread corporate or pilot mail',
        expiresAt: null,
        bucket: 'dueNow',
      });
    }

    if (!addedUrgent) {
      const shipLoc = [status.shipTypeName, status.locationName].filter(Boolean).join(' · ');
      addItem({
        id: `${pilot.characterId}:nominal`,
        domain: 'NOMINAL',
        severity: pilot.severity,
        headline: shipLoc || 'All monitored systems nominal',
        detail: pilot.nextTimer ? `Next: ${pilot.nextTimer.label}` : 'No timers expiring within 24h',
        expiresAt: pilot.nextTimerMs,
        bucket: 'later',
      });
    }
  }

  return {
    dueNow: sortActionItems(buckets.dueNow),
    under4h: sortActionItems(buckets.under4h),
    under24h: sortActionItems(buckets.under24h),
    later: sortActionItems(buckets.later),
  };
}
