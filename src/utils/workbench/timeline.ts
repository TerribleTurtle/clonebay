import type { CharacterConfig, CharacterStatus } from '../../schemas/storage';
import type { PilotSummary } from '../fleetSummary';
import { MS_PER_HOUR } from '../formatters';
import type { TimelineEvent, TimelineView, TimelineWindowHours } from '../fleetWorkbenchTypes';
import { getVisibility, lightToSeverity, SEVERITY_RANK } from './actionQueue';

const PERCENT_MAX = 100;

export function buildTimelineEvents(
  pilots: readonly PilotSummary[],
  characters: Record<string, CharacterStatus>,
  configs: Record<string, CharacterConfig>,
  nowMs: number,
  windowHours: TimelineWindowHours
): TimelineView {
  const windowMs = windowHours * MS_PER_HOUR;
  const events: TimelineEvent[] = [];
  let overdueCount = 0;
  let beyondWindowCount = 0;

  const pushEvent = (
    pilot: PilotSummary,
    roleTag: string | undefined,
    id: string,
    domain: TimelineEvent['domain'],
    label: string,
    expiresAt: number,
    baseSeverity: 'red' | 'yellow' | 'green'
  ) => {
    const remainingMs = expiresAt - nowMs;
    if (remainingMs > windowMs) {
      beyondWindowCount += 1;
      return;
    }
    const isOverdue = remainingMs <= 0;
    if (isOverdue) overdueCount += 1;
    const positionPct = isOverdue
      ? 0
      : Math.min(PERCENT_MAX, Math.max(0, (remainingMs / windowMs) * PERCENT_MAX));
    events.push({
      id,
      characterId: pilot.characterId,
      displayName: pilot.displayName,
      roleTag,
      domain,
      label,
      expiresAt,
      remainingMs,
      isOverdue,
      positionPct,
      severity: isOverdue ? 'red' : baseSeverity,
    });
  };

  for (const pilot of pilots) {
    const status = characters[pilot.characterId];
    if (!status) continue;
    const config = configs[pilot.characterId];
    const visibility = getVisibility(config);
    const roleTag = config?.roleTag;

    if (visibility.trackPi) {
      for (const timer of status.piTimers ?? []) {
        if (timer.expiresAt === null || !Number.isFinite(timer.expiresAt)) continue;
        pushEvent(
          pilot,
          roleTag,
          `${pilot.characterId}:pi:${timer.planetId}`,
          'PI',
          `PI · ${timer.planetName}`,
          timer.expiresAt,
          lightToSeverity(timer.status)
        );
      }
    }

    if (visibility.trackIndy) {
      for (const job of status.indyTimers ?? []) {
        if (!Number.isFinite(job.endAt)) continue;
        pushEvent(
          pilot,
          roleTag,
          `${pilot.characterId}:indy:${job.jobId}`,
          'INDY',
          job.blueprintName,
          job.endAt,
          lightToSeverity(job.status)
        );
      }
    }

    if (visibility.trackSkills && status.skills !== 'Offline') {
      const skillFinish = status.activeSkillFinishAt ?? status.skillsContext?.activeSkillFinishAt;
      if (typeof skillFinish === 'number' && Number.isFinite(skillFinish)) {
        pushEvent(
          pilot,
          roleTag,
          `${pilot.characterId}:skill`,
          'SKILL',
          status.skillsContext?.activeSkill || 'Active Skill',
          skillFinish,
          lightToSeverity(status.skills)
        );
      }
    }
  }

  events.sort((a, b) => {
    if (a.expiresAt !== b.expiresAt) return a.expiresAt - b.expiresAt;
    const sevDiff = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
    if (sevDiff !== 0) return sevDiff;
    return a.displayName.localeCompare(b.displayName);
  });

  return {
    windowHours,
    events,
    overdueCount,
    visibleCount: events.length,
    beyondWindowCount,
  };
}
